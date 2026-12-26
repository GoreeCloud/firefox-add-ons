"""Try the whole add-on in a real Firefox, against an invented Search on this computer.

Usage: firefox.py COMMAND..., for example: firefox.py flatpak run org.mozilla.firefox
Nothing leaves this computer: every name below leads to 127.0.0.1.
"""
import base64
import http.server
import itertools
import json
import os
import pathlib
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import parse_qs

HERE = pathlib.Path(__file__).resolve().parents[1]
SEARCH, SITES = "search.example.net", ("www.example.org", "chase.com", "one.example.com")
HOME = pathlib.Path.home() / ".cache/goreecloud-addon-test"
shutil.rmtree(HOME, ignore_errors=True)
HOME.mkdir(parents=True)
asked, state = [], {"signed_in": True, "on": True}


class Pages(http.server.BaseHTTPRequestHandler):
    def answer(self, status, **headers):
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name.replace("_", "-"), value)
        self.send_header("Content-Length", "2")
        self.end_headers()
        self.wfile.write(b"ok")

    def do_GET(self):
        if self.headers["Host"].startswith(SEARCH):
            self.answer(200, Content_Type="text/html",
                        Set_Cookie="session=1; Secure; HttpOnly; SameSite=Lax; Path=/")
        else:
            self.answer(200, Content_Type="text/html")

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"])).decode()
        asked.append({"path": self.path, "names": parse_qs(body, keep_blank_values=True)["names"][0],
                      "cookie": self.headers["Cookie"], "says": self.headers["X-Search-Add-On"],
                      "referrer": self.headers["Referer"]})
        if not (state["signed_in"] and self.headers["Cookie"] == "session=1"):
            self.answer(401)
        elif state["on"]:
            self.send_response(204)
            self.end_headers()
        else:
            self.answer(409)

    def log_message(self, *_):
        pass


class Marionette:
    """Just enough of the remote control that every Firefox has."""

    def __init__(self, port):
        for _ in range(240):
            try:
                self.link = socket.create_connection(("127.0.0.1", port), 60)
                break
            except OSError:
                time.sleep(0.25)
        self.numbers = itertools.count(1)
        self.link.settimeout(90)
        self.read()

    def read(self):
        size = b""
        while (byte := self.link.recv(1)) != b":":
            size += byte
        body = b""
        while len(body) < int(size):
            body += self.link.recv(int(size) - len(body))
        return json.loads(body)

    def do(self, command, **values):
        message = json.dumps([0, next(self.numbers), command, values])
        self.link.sendall(f"{len(message)}:{message}".encode())
        _, _, error, result = self.read()
        if error:
            raise RuntimeError(f"{command}: {error['error']}: {error['message']}")
        return result.get("value", result) if isinstance(result, dict) else result

    def run(self, script, *arguments):
        return self.do("WebDriver:ExecuteAsyncScript", script="""
            const done = arguments[arguments.length - 1];
            (async (...given) => { %s })(...arguments).then(
                (value) => done({ value }), (error) => done({ error: String(error) }));""" % script,
                       args=list(arguments), newSandbox=True)


def check(what, passed, seen=None):
    print("ok  " if passed else "FAIL", what, "" if passed else seen, flush=True)
    if not passed:
        raise SystemExit(1)


subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj",
                "/CN=test", "-addext", "subjectAltName=" + ",".join(
                    f"DNS:{name}" for name in (SEARCH, *SITES)),
                "-keyout", HOME / "key.pem", "-out", HOME / "cert.pem"], check=True,
               capture_output=True)
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Pages)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(HOME / "cert.pem", HOME / "key.pem")
server.socket = context.wrap_socket(server.socket, server_side=True)
threading.Thread(target=server.serve_forever, daemon=True).start()
web = server.server_address[1]
with socket.create_server(("127.0.0.1", 0)) as free:
    control = free.getsockname()[1]
profile = HOME / "profile"
profile.mkdir()
(profile / "user.js").write_text("".join(f"user_pref({json.dumps(name)}, {json.dumps(value)});\n" for name, value in {
    "marionette.port": control, "network.dns.localDomains": ",".join((SEARCH, *SITES)),
    "extensions.webextOptionalPermissionPrompts": False, "app.update.enabled": False,
    "datareporting.policy.dataSubmissionEnabled": False, "network.trr.mode": 5,
    "browser.shell.checkDefaultBrowser": False, "toolkit.telemetry.enabled": False,
    "browser.aboutwelcome.enabled": False, "browser.preonboarding.enabled": False,
    "termsofuse.bypassNotification": True, "browser.startup.page": 0,
    "datareporting.policy.dataSubmissionPolicyBypassNotification": True,
    "extensions.background.idle.timeout": 1000}.items()))
packed = HOME / "search.xpi"
subprocess.run(["zip", "-q", "-r", packed, "."], cwd=HERE / "src", check=True)
browser = subprocess.Popen([*sys.argv[1:], "--headless", "--marionette", "--no-remote", "--profile",
                            str(profile)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           env={**os.environ, "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS": "1"})
try:
    firefox = Marionette(control)
    about = firefox.do("WebDriver:NewSession", acceptInsecureCerts=True)
    about = about.get("capabilities", about)
    print("Firefox", about.get("browserVersion"), flush=True)
    firefox.do("WebDriver:SetTimeouts", script=30000)
    firefox.do("Addon:Install", path=str(packed), temporary=True)
    firefox.do("Marionette:SetContext", value="chrome")
    base = firefox.run("return WebExtensionPolicy.getByID('search@addons.goreecloud.com').getURL('');")["value"]
    private = firefox.run("return WebExtensionPolicy.getByID('search@addons.goreecloud.com').privateBrowsingAllowed;")
    check("private windows are never counted", private["value"] is False, private)
    firefox.do("Marionette:SetContext", value="content")

    def visit(host):
        firefox.do("WebDriver:Navigate", url=f"https://{host}:{web}/some/page?secret=1")
        time.sleep(0.8)

    def options():
        firefox.do("WebDriver:Navigate", url=f"{base}options.html")
        time.sleep(0.5)

    def look(script, *given):
        answer = firefox.run(script, *given)
        if "error" in answer:
            raise RuntimeError(answer["error"])
        return answer.get("value")

    def click(selector):
        element = firefox.do("WebDriver:FindElement", using="css selector", value=selector)
        firefox.do("WebDriver:ElementClick", id=next(iter(element.values())))
        time.sleep(1.5)

    visit("www.example.org")
    options()
    check("nothing is counted before it is connected",
          look("return Object.keys((await browser.storage.local.get()).days ?? {}).length") == 0)
    look("document.getElementById('server').value = arguments[0]".replace("arguments", "given"), f"{SEARCH}:{web}")
    click("#connect button")
    text = look("return document.getElementById('status').textContent")
    check("without a sign-in it says so", "sign in" in text, (text, asked))
    check("no cookie means no sign-in", asked and asked[-1]["cookie"] is None, asked)
    visit(SEARCH)
    options()
    click("#connect button")
    text = look("return document.getElementById('status').textContent")
    check("after signing in it is connected", text.startswith("Connected."), (text, asked))
    check("the cookie of the sign-in goes along", asked[-1]["cookie"] == "session=1", asked[-1])
    check("it says who it is and not where from",
          asked[-1]["says"] == "add-on" and asked[-1]["referrer"] is None
          and asked[-1]["path"] == "/automatic/visited", asked[-1])
    asked.clear()
    for host in SITES:
        visit(host)
    options()
    days = look("return (await browser.storage.local.get()).days")
    check("ordinary websites are counted, a bank is not",
          sorted(days) == ["example.org", "one.example.com"], days)
    check("nothing about pages is kept",
          "secret" not in json.dumps(look("return await browser.storage.local.get()")))
    check("one day is not enough to be sent", not asked, asked)
    earlier = [time.strftime("%Y-%m-%d", time.localtime(time.time() - back * 86400)) for back in (5, 2)]
    look("""const known = await browser.storage.local.get();
        known.days["example.org"] = given[0]; known.tried = 0;
        await browser.storage.local.set(known);""", earlier)
    visit("www.example.org")
    check("the third day sends its name alone", [each["names"] for each in asked] == ["example.org"], asked)
    visit("www.example.org")
    check("it is sent once", len(asked) == 1, asked)
    state["on"] = False
    options()
    click("#connect button")
    text = look("return document.getElementById('status').textContent")
    check("it says when Search has it turned off", "turned off" in text, text)
    state.update(on=True, signed_in=False)
    click("#connect button")
    text = look("return document.getElementById('status').textContent")
    check("an expired sign-in is noticed", asked[-1]["cookie"] == "session=1" and "learns" not in text, text)
    check("once it has worked, that is no reason to worry", "next time you open Search" in text, text)
    asked.clear()
    look("""const known = await browser.storage.local.get();
        known.days["one.example.com"] = given[0]; await browser.storage.local.set(known);""", earlier)
    visit("one.example.com")
    check("signed out, it does not ask again and again", not asked, asked)
    state["signed_in"] = True
    visit(SEARCH)
    check("opening Search sends what waited", [each["names"] for each in asked] == ["one.example.com"], asked)
    visit(SEARCH)
    check("and sends it once", len(asked) == 1, asked)
    options()
    text = look("return document.getElementById('status').textContent")
    check("then it is connected again", text.startswith("Connected. Search now learns"), text)
    asked.clear()
    if folder := os.environ.get("PICTURES"):
        click("#connect button")
        for width in (390, 900):
            firefox.do("WebDriver:SetWindowRect", width=width, height=1000)
            time.sleep(0.5)
            (pathlib.Path(folder) / f"add-on-{width}.png").write_bytes(
                base64.b64decode(firefox.do("WebDriver:TakeScreenshot", full=True)))
        asked.clear()
    click("#history")
    counted = look("return await browser.storage.local.get()")
    check("the history is counted by days", sorted(counted["days"]) == ["example.org", "one.example.com"], counted)
    check("the permission for it is given back",
          look("return await browser.permissions.contains({ permissions: ['history'] })") is False)
    click("#forget")
    check("everything counted can be forgotten",
          look("const all = await browser.storage.local.get(); return [all.days, all.sent]") == [{}, {}])
    print("END")
finally:
    browser.terminate()
    try:
        browser.wait(15)
    except subprocess.TimeoutExpired:
        browser.kill()
    server.shutdown()
    shutil.rmtree(HOME, ignore_errors=True)
