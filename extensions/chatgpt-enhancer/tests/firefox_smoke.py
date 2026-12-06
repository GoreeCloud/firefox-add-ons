#!/usr/bin/env python3
"""First-party controlled Firefox smoke; never use a real browser profile."""
import argparse
import ctypes as ct
import os
import re
import hashlib
import json
from pathlib import Path
import shlex
import socket
import socketserver
import statistics
import select
import ssl
import subprocess
import tempfile
import threading
import time
from zipfile import ZipFile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ADDON = "chatgpt-enhancer@goreecloud.com"
ELEMENT = "element-6066-11e4-a52e-4f735466cecf"
SHADOW = "shadow-6066-11e4-a52e-4f735466cecf"

class Fixture(BaseHTTPRequestHandler):
    temporary_case = 'normal'
    def log_message(self, *args): pass
    def do_GET(self):
        body = b"""<!doctype html><meta charset=utf-8><title>Isolated fixture</title>
        <header><button id=temp type=button aria-label="Start temporary chat" aria-pressed=false onclick="window.temporary++;this.setAttribute('aria-pressed','true')">Temporary chat</button></header><main><div data-message-author-role=user>Fixture question</div>
        <div data-message-author-role=assistant>Fixture answer</div>
        <form><textarea id=prompt-textarea aria-label=Prompt></textarea>
        <button>Send</button></form></main>
        <script>window.temporary=window.sent=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();sent++}</script>"""
        if self.path=="/?temporary-chat=true":
            # Synthetic endpoint acknowledges the requested URL, not real privacy mode.
            body=body.replace(b"aria-pressed=false",b"aria-pressed=true")
            case=Fixture.temporary_case
            if case=="active":
                pass
            elif case=="hidden":
                body=body.replace(b"id=temp type=button",b"id=temp hidden type=button")
            elif case=="ambiguous":
                body=body.replace(b"</header>",b'<button id=ambiguous aria-label="Start temporary chat" onclick="window.temporary++">Temporary chat</button></header>')
            elif case=="unconfirmed":
                body=body.replace(b'aria-label="Start temporary chat" aria-pressed=true',b'aria-label="Temporary chat"')
            elif case=="draft":
                body=body.replace(b"aria-label=Prompt></textarea>",b"aria-label=Prompt>Preserve destination draft</textarea>")
            elif case!="normal":
                raise AssertionError("Unknown synthetic fixture state")
        if self.path=="/outline":
            body=b"""<!doctype html><title>Outline fixture</title><div role=main>
            <div data-message-author-role=assistant>Visible assistant response<div data-message-author-role=assistant>Nested duplicate</div></div>
            <div data-message-author-role=user hidden>Hidden message</div>
            <form><textarea id=prompt-textarea>Existing draft</textarea><button>Send</button></form></div>
            <script>window.sent=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();sent++}</script>"""
        if self.path=="/modern":
            body=b"""<!doctype html><title>Modern synthetic fixture</title>
            <nav><div data-turn-key=nav><div data-content-search-unit-key="nav:0:user">Sidebar secret</div></div></nav>
            <div data-turn-key="fixture-u"><div data-content-search-unit-key="synthetic:0:user"><div data-user-message-bubble=true>Modern question</div><button>Not question text</button></div></div>
            <div data-turn-key="fixture-a"><div data-content-search-unit-key="synthetic:0:assistant">Modern answer one</div><div data-content-search-unit-key="synthetic:1:assistant">Modern answer two</div></div>
            <div data-turn-key="hidden" hidden><div data-content-search-unit-key="hidden:0:assistant">Hidden secret</div></div>
            <section data-testid=conversation-turn-3 data-turn=assistant><div data-message-author-role=assistant>Legacy answer</div></section>
            <form data-chatgpt-composer><div contenteditable=true role=textbox></div></form>
            <button id=add-turn onclick="let d=document.createElement('div');d.setAttribute('data-turn-key','late');d.innerHTML='<div data-content-search-unit-key=late:0:user>Later question</div>';document.body.append(d)">Add synthetic turn</button>"""
        if self.path=="/project":
            body=b"""<!doctype html><meta charset=utf-8><title>Project editor fixture</title>
            <style>[role=dialog]{width:420px;max-width:420px;margin:8px auto;border:1px solid;padding:12px}textarea{height:64px;resize:none;width:100%;box-sizing:border-box}</style>
            <main><form><textarea id=prompt-textarea aria-label=Prompt></textarea></form>
            <section role=dialog aria-label="Personalization"><label>Instructions<textarea id=unrelated>Other setting</textarea></label></section>
            <button id=open-project onclick="document.querySelector('#project').hidden=false">Project settings</button>
            <section id=project role=dialog aria-labelledby=project-title hidden>
              <h2 id=project-title>Project settings</h2>
              <label for=instructions>Instructions</label><textarea id=instructions maxlength=8000>Existing private fixture instructions</textarea>
              <label for=description>Description</label><textarea id=description>Other field</textarea>
              <button id=save onclick="window.saved++;document.querySelector('#project').hidden=true">Save</button>
              <button id=cancel onclick="document.querySelector('#project').hidden=true">Cancel</button>
            </section></main><script>window.saved=0</script>"""
        if self.path=="/shortcuts":
            body=b"""<!doctype html><meta charset=utf-8><title>Composer shortcuts fixture</title>
            <style>form{position:absolute;left:120px;top:240px;width:260px;height:80px}textarea{width:240px;height:48px}nav,header{display:flex;gap:8px}</style>
            <nav aria-label="Projects"><button id=locked type=button onclick="window.locked++">Locked chats</button></nav>
            <header><button id=temp type=button aria-label="Start temporary chat" onclick="window.temporary++">Temporary chat</button></header>
            <main><form data-chatgpt-composer><textarea id=prompt-textarea>Preserve my unsent draft</textarea><button>Send</button></form>
            <button id=decoy type=button onclick="window.decoy++">Locked chats</button></main>
            <script>window.locked=window.temporary=window.decoy=window.sent=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();window.sent++}</script>"""
        if self.path=="/focus":
            body=b"""<!doctype html><meta charset=utf-8><title>Keyboard focus fixture</title>
            <script>
            window.redirects=0;window.sent=0;
            // Reproduce a site-level type-to-compose listener installed before
            // extension UI mount. A closed shadow root retargets events to host.
            window.addEventListener('keydown',e=>{
              const a=document.activeElement;
              if(e.key.length===1&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
                !a.matches('input,textarea,[contenteditable=true]')){
                window.redirects++;document.querySelector('#prompt-textarea').focus();
              }
            },true);
            </script>
            <main><form><textarea id=prompt-textarea>Preserve draft</textarea><button>Send</button></form></main>
            <button id=copy-fixture type=button onclick="navigator.clipboard.writeText(' pasted').then(()=>window.copied=true)">Copy synthetic text</button>
            <script>document.querySelector('form').onsubmit=e=>{e.preventDefault();sent++}</script>"""
        if self.path=="/stale":
            body+=b"""<style>#gc-enhancer-host{pointer-events:none!important;transform:scale(.5)!important}</style>
            <button id=fixture-control type=button>Page control</button>
            <script>
            const stale=document.createElement('div');stale.id='gc-enhancer-host';
            stale.attachShadow({mode:'closed'}).innerHTML='<button class="launcher" style="pointer-events:auto">Prompts</button>';
            document.documentElement.append(stale);
            window.pageClicks=0;document.querySelector('#fixture-control').onclick=()=>window.pageClicks++;
            </script>"""
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)

class FixtureProxy(socketserver.StreamRequestHandler):
    """CONNECT only the exact synthetic ChatGPT host to the loopback fixture."""
    def handle(self):
        self.connection.settimeout(15)
        first=self.rfile.readline(4096)
        if first not in (b"CONNECT chatgpt.com:443 HTTP/1.1\r\n",b"CONNECT chatgpt.com:443 HTTP/1.0\r\n"):
            self.wfile.write(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n")
            return
        for _ in range(80):
            line=self.rfile.readline(4096)
            if line in (b"\r\n",b"\n"):break
            if not line:return
        else:return
        with socket.create_connection(("127.0.0.1",self.server.fixture_port),timeout=5) as upstream:
            self.wfile.write(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            self.wfile.flush()
            sockets=(self.connection,upstream)
            while True:
                ready,_,_=select.select(sockets,[],[],30)
                if not ready:return
                for src in ready:
                    data=src.recv(65536)
                    if not data:return
                    (upstream if src is self.connection else self.connection).sendall(data)

class ProxyServer(socketserver.ThreadingTCPServer):
    daemon_threads=True

def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]

class Marionette:
    def __init__(self, p, proc):
        deadline = time.monotonic()+35
        while True:
            try:
                self.sock = socket.create_connection(("127.0.0.1",p), timeout=3)
                break
            except OSError:
                if proc.poll() is not None or time.monotonic()>deadline:
                    raise RuntimeError("Isolated Firefox Marionette unavailable")
                time.sleep(.3)
        self.sock.settimeout(30)
        self.io=self.sock.makefile("rb")
        self.seq=0
        self.recv()
    def recv(self):
        n=b""
        while True:
            b=self.io.read(1)
            if not b: raise EOFError("Marionette closed")
            if b==b":": break
            n+=b
        return json.loads(self.io.read(int(n)))
    def call(self, method, **args):
        self.seq+=1
        payload=json.dumps([0,self.seq,method,args]).encode()
        self.sock.sendall(str(len(payload)).encode()+b":"+payload)
        result=self.recv()
        if result[1]!=self.seq: raise RuntimeError("Unexpected Marionette response")
        if result[2]: raise RuntimeError(method+": "+str(result[2].get("error"))+" "+str(result[2].get("message"))[:300])
        return result[3]
    def js(self, script, *args):
        return self.call("WebDriver:ExecuteScript",script=script,args=list(args),newSandbox=True).get("value")
    def find(self, css):
        return self.call("WebDriver:FindElement",using="css selector",value=css)["value"][ELEMENT]
    def shadow_find(self, root, css):
        return self.call("WebDriver:FindElementFromShadowRoot",shadowRoot=root,using="css selector",value=css)["value"][ELEMENT]
    def click(self, id):
        self.call("WebDriver:ElementClick",id=id)
    def close(self):
        self.io.close();self.sock.close()

def until(fn):
    end=time.monotonic()+15
    while True:
        try:
            value=fn()
            if value: return value
        except RuntimeError:
            if time.monotonic()>end: raise
        if time.monotonic()>end: raise AssertionError("Timed out")
        time.sleep(.2)

def require_private_xvfb():
    """Reject a native-key test unless the exact private Xvfb server is verified."""
    auth=Path(os.environ.get("XAUTHORITY",""))
    display=os.environ.get("DISPLAY","")
    assert display.startswith(":") and auth.is_file() and auth.parent.name.startswith("xvfb-run."), "Require private xvfb-run display"
    # Verify the dedicated Xvfb process owns this exact display and authority.
    # Fail closed if the wrapper/display cannot be identified.
    display_num=display.split(".")[0]
    matches=[]
    for path in Path("/proc").glob("[0-9]*/comm"):
        try:
            if path.read_text().strip()!="Xvfb":continue
            argv=(path.parent/"cmdline").read_bytes().split(b"\0")
            if display_num.encode() in argv and os.fsencode(auth) in argv and b"-nolisten" in argv and b"tcp" in argv:matches.append(path.parent)
        except (OSError,ValueError):continue
    assert len(matches)==1,"Private Xvfb server not verified"
    assert not os.environ.get("WAYLAND_DISPLAY"), "Wayland display must be unset"
    assert os.environ.get("GDK_BACKEND")=="x11" and os.environ.get("MOZ_ENABLE_WAYLAND")=="0"
    return display


def native_shortcut(window=None, key=0x67):
    """Send actual key input only to the verified isolated Xvfb server."""
    display=require_private_xvfb()
    x=ct.CDLL("libX11.so.6");t=ct.CDLL("libXtst.so.6")
    P=ct.c_void_p;W=ct.c_ulong;I=ct.c_int
    def bind(lib,name,args,restype):
        f=getattr(lib,name);f.argtypes=args;f.restype=restype;return f
    open_display=bind(x,"XOpenDisplay",[ct.c_char_p],P)
    close=bind(x,"XCloseDisplay",[P],I)
    sync=bind(x,"XSync",[P,I],I)
    keysym=bind(x,"XKeysymToKeycode",[P,W],ct.c_ubyte)
    fake=bind(t,"XTestFakeKeyEvent",[P,ct.c_uint,I,W],I)
    get_focus=bind(x,"XGetInputFocus",[P,ct.POINTER(W),ct.POINTER(I)],I)
    set_focus=bind(x,"XSetInputFocus",[P,W,I,W],I)
    raise_window=bind(x,"XRaiseWindow",[P,W],I)
    conn=open_display(display.encode())
    assert conn,"Could not open isolated display"
    try:
        if window is None:
            tree=subprocess.run(["xwininfo","-root","-tree"],capture_output=True,text=True,timeout=5,check=True)
            found=re.findall(r'^\s*(0x[0-9a-f]+) "Isolated fixture[^"]*": \("Navigator" "[^"]+"\)',tree.stdout,re.MULTILINE)
            assert len(found)==1,"Unique synthetic browser window not identified"
            window=int(found[0],16)
        raise_window(conn,window)
        set_focus(conn,window,1,0)
        sync(conn,0);time.sleep(.15)
        focus=W();revert=I()
        get_focus(conn,ct.byref(focus),ct.byref(revert))
        assert focus.value==window,"Synthetic window not focused"
        keys=[keysym(conn,n) for n in (0xffe9,0xffe1,key)]
        assert all(keys),"Unmapped shortcut key"
        pressed=[]
        try:
            for k in keys:
                assert fake(conn,k,1,0);pressed.append(k)
            sync(conn,0);time.sleep(.08)
        finally:
            for k in reversed(pressed):fake(conn,k,0,0)
            sync(conn,0)
    finally:close(conn)
    return window


def resource_snapshot(proc):
    """Sample only descendants of the disposable browser process, not owner sessions."""
    assert proc.poll() is None
    rows=subprocess.check_output(["ps","-eo","pid=,ppid="],text=True,timeout=5)
    children={}
    for line in rows.splitlines():
        pid,parent=map(int,line.split())
        children.setdefault(parent,[]).append(pid)
    pending=[proc.pid];pids=set()
    while pending:
        pid=pending.pop()
        if pid in pids:continue
        pids.add(pid);pending.extend(children.get(pid,[]))
    pss=0;ticks={};readable=0
    for pid in pids:
        path=Path("/proc")/str(pid)
        try:
            stat=(path/"stat").read_text().rsplit(")",1)[1].split()
            used=int(stat[11])+int(stat[12]);start=int(stat[19])
            memory=next(line for line in (path/"smaps_rollup").read_text().splitlines() if line.startswith("Pss:"))
            pss+=int(memory.split()[1]);ticks[(pid,start)]=used;readable+=1
        except (OSError,StopIteration,ValueError,IndexError):continue
    assert readable>=2 and readable==len(pids),f"Incomplete isolated process accounting: {readable}/{len(pids)}"
    return pss,ticks


def resource_idle(proc):
    time.sleep(2)
    a,ta=resource_snapshot(proc);t=time.monotonic()
    time.sleep(5)
    b,tb=resource_snapshot(proc);elapsed=time.monotonic()-t
    assert ta.keys()==tb.keys(),"Isolated process set changed during idle sample"
    cpu=100*sum(tb[k]-ta[k] for k in ta)/os.sysconf("SC_CLK_TCK")/elapsed
    return {"pss_mib":round((a+b)/2048,2),"cpu_pct_one_core":round(cpu,2),"processes":len(ta)}


def resource_qualification(m,proc,xpi,url):
    # Provisional product-specific fixture budgets, declared before measurement.
    # Not a production ChatGPT benchmark or full battery/network certification.
    budgets={"compressed_bytes":65536,"uncompressed_bytes":262144,
             "mount_max_ms":2000,"panel_max_ms":300,
             "added_pss_mib":128,"added_idle_cpu_pct_one_core":5}
    print("RESOURCE BUDGETS "+json.dumps(budgets,sort_keys=True),flush=True)
    with ZipFile(xpi) as z:
        sizes={"compressed_bytes":xpi.stat().st_size,"uncompressed_bytes":sum(i.file_size for i in z.infolist())}
    # Same profile and process, before/after installation; warm caches first.
    for _ in range(3):m.call("WebDriver:Navigate",url=url)
    assert m.js("return !document.getElementById('gc-enhancer-host')")
    baseline=resource_idle(proc)
    print("RESOURCE BASELINE "+json.dumps(baseline,sort_keys=True),flush=True)
    installed=m.call("Addon:Install",path=str(xpi),temporary=True)
    assert installed.get("value")==ADDON or installed.get("id")==ADDON
    mounts=[];panels=[]
    for _ in range(5):
        # Navigation timing includes WebDriver and the local synthetic document.
        t=time.monotonic()
        m.call("WebDriver:Navigate",url=url)
        root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
        mounts.append(round((time.monotonic()-t)*1000,1))
        launcher=m.shadow_find(root,".launcher")
        t=time.monotonic()
        m.click(launcher)
        until(lambda:m.call("WebDriver:GetElementAttribute",id=launcher,name="aria-expanded")["value"]=="true")
        panels.append(round((time.monotonic()-t)*1000,1))
        m.click(m.shadow_find(root,"header button"))
        until(lambda:m.call("WebDriver:GetElementAttribute",id=launcher,name="aria-expanded")["value"]=="false")
    active=resource_idle(proc)
    print("RESOURCE ACTIVE "+json.dumps(active,sort_keys=True),flush=True)
    results={**sizes,"mount_max_ms":max(mounts),"panel_max_ms":max(panels),
             "added_pss_mib":round(active["pss_mib"]-baseline["pss_mib"],2),
             "added_idle_cpu_pct_one_core":round(active["cpu_pct_one_core"]-baseline["cpu_pct_one_core"],2)}
    print("RESOURCE SAMPLES "+json.dumps({"mount_ms":mounts,"panel_ms":panels,"mount_median_ms":statistics.median(mounts),"panel_median_ms":statistics.median(panels)}),flush=True)
    print("RESOURCE RESULTS "+json.dumps(results,sort_keys=True),flush=True)
    failed=[k for k,v in budgets.items() if results[k]>v]
    assert not failed,"Resource fixture budget exceeded: "+", ".join(failed)
    print("PASS provisional resource fixture budgets",flush=True)


def project_workflow_qualification(m,url):
    m.call("WebDriver:Navigate",url=url+"project")
    m.click(m.find("#open-project"))
    until(lambda:m.js("return !!document.querySelector('.gc-project-character-counter')"))
    assert m.js("return document.querySelectorAll('.gc-project-character-counter').length===1")
    assert m.js("return !document.querySelector('.gc-project-revision,.gc-revision-notice')")
    assert m.js("return document.querySelector('#instructions').value==='Existing private fixture instructions'")
    assert m.js("return document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')")
    m.js("const e=document.createElement('div');e.className='gc-project-revision';e.textContent='Obsolete control';document.querySelector('.gc-project-character-counter').after(e)")
    until(lambda:m.js("return !document.querySelector('.gc-project-revision')"))
    m.js("const e=document.querySelector('#instructions');e.value='x'.repeat(8000);e.dispatchEvent(new Event('input',{bubbles:true}))")
    assert m.js("return document.querySelector('.gc-project-character-counter').dataset.state==='full'")
    m.js("document.querySelector('#instructions').maxLength=4000")
    until(lambda:m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent.endsWith('/ 4,000 characters')"))
    assert m.js("return document.querySelector('#instructions').value.length===8000")
    assert m.js("return window.saved===0 && document.querySelector('#unrelated').value==='Other setting' && document.querySelector('#description').value==='Other field'")
    m.click(m.find("#cancel"))
    until(lambda:m.js("return !document.querySelector('.gc-project-character-counter')"))
    print("PASS revision feature absent, obsolete controls removed, character counter and native editor preserved",flush=True)
    m.call("WebDriver:SetWindowRect",width=1000,height=700)
    m.call("WebDriver:Navigate",url=url+"shortcuts")
    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
    def attr(selector,name):
        return m.call("WebDriver:GetElementAttribute",id=m.shadow_find(root,selector),name=name)["value"]
    until(lambda:attr(".composer-dock","data-placement")=="right")
    rect=m.call("WebDriver:GetElementRect",id=m.shadow_find(root,".composer-dock"))
    rect=rect.get("value",rect)
    form=m.js("const r=document.querySelector('form').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}")
    assert rect["x"]>=form["right"],(rect,form)
    m.click(m.shadow_find(root,".launcher"))
    assert attr(".launcher","aria-expanded")=="true"
    m.click(m.shadow_find(root,"header button"))
    def handles():
        result=m.call("WebDriver:GetWindowHandles")
        return set(result.get("value",result) if isinstance(result,dict) else result)
    def verify_new_temporary(action):
        source=m.call("WebDriver:GetWindowHandle")["value"]
        before=handles()
        action()
        new=until(lambda: (handles()-before) or None)
        assert len(new)==1
        m.call("WebDriver:SwitchToWindow",handle=next(iter(new)))
        until(lambda:m.js("return location.href==='https://chatgpt.com/?temporary-chat=true' && window.temporary===0 && document.querySelector('#temp').getAttribute('aria-pressed')==='true'"))
        assert m.js("return window.sent===0 && document.querySelector('#prompt-textarea').value===''")
        m.call("WebDriver:CloseWindow")
        m.call("WebDriver:SwitchToWindow",handle=source)
        assert handles()==before
        assert m.js("return window.locked===0 && window.decoy===0 && window.sent===0 && document.querySelector('#prompt-textarea').value==='Preserve my unsent draft'")
    verify_new_temporary(lambda:m.click(m.shadow_find(root,".temporary-shortcut")))
    print("PASS dock next to composer; explicit new Temporary Chat tab preserves source draft and ignores Locked chats",flush=True)
    m.js("const f=document.querySelector('form');f.style.left='8px';f.style.width='calc(100vw - 16px)';")
    until(lambda:attr(".composer-dock","data-placement")=="above")
    m.click(m.shadow_find(root,".launcher"))
    m.click(m.shadow_find(root,'nav button[data-view="chat"]'))
    items=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=root,using="css selector",value=".body button")
    if isinstance(items,dict):items=items["value"]
    found=[x[ELEMENT] for x in items if m.call("WebDriver:GetElementText",id=x[ELEMENT])["value"]=="Start Temporary Chat"]
    assert len(found)==1
    verify_new_temporary(lambda:m.click(found[0]))
    print("PASS narrow composer placement and Chat tools Temporary Chat action; no send",flush=True)


def temporary_safety_qualification(m,url):
    m.call("WebDriver:Navigate",url=url+"shortcuts")
    source=m.call("WebDriver:GetWindowHandle")["value"]
    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
    def handles():
        result=m.call("WebDriver:GetWindowHandles")
        return set(result.get("value",result) if isinstance(result,dict) else result)
    for case in ("active","hidden","ambiguous","unconfirmed","draft"):
        Fixture.temporary_case=case
        before=handles()
        m.click(m.shadow_find(root,".temporary-shortcut"))
        new=until(lambda:(handles()-before) or None)
        assert len(new)==1,case
        m.call("WebDriver:SwitchToWindow",handle=next(iter(new)))
        until(lambda:m.js("return location.href==='https://chatgpt.com/?temporary-chat=true' && typeof window.temporary==='number'"))
        time.sleep(.5)
        if case=="active":
            assert m.js("return document.querySelector('#temp').getAttribute('aria-pressed')==='true'")
        elif case=="hidden":
            assert m.js("return document.querySelector('#temp').hidden")
        elif case=="ambiguous":
            assert m.js("return !!document.querySelector('#ambiguous')")
        elif case=="unconfirmed":
            assert m.js("return !document.querySelector('#temp').hasAttribute('aria-pressed')")
        assert m.js("return window.temporary===0 && window.sent===0"),case
        if case=="draft":
            assert m.js("return document.querySelector('#prompt-textarea').value")== "Preserve destination draft"
        assert handles()==before|new
        m.call("WebDriver:CloseWindow")
        m.call("WebDriver:SwitchToWindow",handle=source)
        assert handles()==before
        assert m.js("return window.sent===0 && window.locked===0 && document.querySelector('#prompt-textarea').value==='Preserve my unsent draft'")
        print("PASS direct Temporary Chat navigation without clicking native controls: "+case,flush=True)
    Fixture.temporary_case="normal"


def quick_prompt_qualification(m,url):
    m.call("WebDriver:Navigate",url=url+"shortcuts")
    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
    def select():
        m.click(m.shadow_find(root,".launcher"))
        m.click(m.shadow_find(root,".item [data-action=use]"))
    m.js("document.querySelector('#prompt-textarea').value=''")
    select()
    until(lambda:m.js("return document.querySelector('#prompt-textarea').value.length>0"))
    prompt=m.js("return document.querySelector('#prompt-textarea').value")
    assert prompt=="Continue with advanced autonomy."
    notice=m.shadow_find(root,".dock-notice")
    feedback=until(lambda:m.call("WebDriver:GetElementText",id=notice)["value"])
    assert feedback in ("Copied and inserted. Review before sending.","Inserted; clipboard unavailable. Review before sending."),feedback
    print("PASS one-click empty composer insertion; clipboard feedback: "+feedback,flush=True)
    m.js("const n=document.querySelector('#prompt-textarea');n.value='Existing draft  ';n.setSelectionRange(0,3);")
    select()
    until(lambda:m.js("return document.querySelector('#prompt-textarea').value")== "Existing draft  \n\n"+prompt)
    assert m.js("return window.sent===0")
    print("PASS append at end despite selected text; whitespace preserved; no send",flush=True)
    m.js("const n=document.querySelector('#prompt-textarea');n.value='Keep';n.maxLength=5;")
    select()
    until(lambda:"length limit exceeded" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".status"))["value"])
    assert m.js("return document.querySelector('#prompt-textarea').value")== "Keep"
    print("PASS native length limit preserves draft",flush=True)
    m.call("WebDriver:Navigate",url=url+"modern")
    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
    m.js("const n=document.querySelector('[contenteditable]');n.innerHTML='<strong>Formatted draft</strong>';n.focus();const r=document.createRange();r.selectNodeContents(n);getSelection().removeAllRanges();getSelection().addRange(r);")
    select()
    until(lambda:m.js("return document.querySelector('[contenteditable]').innerText.includes(arguments[0])",prompt))
    assert m.js("return document.querySelector('[contenteditable] strong').textContent")== "Formatted draft"
    assert m.js("return document.querySelector('[contenteditable]').innerText.startsWith('Formatted draft')")
    print("PASS contenteditable append retains original formatted node",flush=True)


def prompt_focus_qualification(m,url):
    # Leave room for the synthetic page clipboard control outside the panel.
    m.call("WebDriver:SetWindowRect",width=1000,height=700)
    m.call("WebDriver:Navigate",url=url+"focus")
    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
    def click(sel):m.click(m.shadow_find(root,sel))
    def value(sel):return m.call("WebDriver:GetElementProperty",id=m.shadow_find(root,sel),name="value")["value"]
    def keys(*values):
        actions=[]
        for v in values:actions.extend([{"type":"keyDown","value":v},{"type":"keyUp","value":v}])
        m.call("WebDriver:PerformActions",actions=[{"type":"key","id":"keyboard","actions":actions}])
        m.call("WebDriver:ReleaseActions")
    def chord(k):
        m.call("WebDriver:PerformActions",actions=[{"type":"key","id":"keyboard","actions":[{"type":"keyDown","value":"\ue009"},{"type":"keyDown","value":k},{"type":"keyUp","value":k},{"type":"keyUp","value":"\ue009"}]}])
        m.call("WebDriver:ReleaseActions")
    def clean():
        assert m.js("return document.querySelector('#prompt-textarea').value")=="Preserve draft","Typing changed chat draft"
        assert m.js("return window.redirects===0 && window.sent===0"),"Page intercepted extension typing"
    click(".launcher");click("[data-action=more]");click("[data-action=edit]")
    keys("!");clean()
    assert value(".body textarea")=="Continue with advanced autonomy.!"
    print("PASS edit opens focused prompt body; untargeted typing stays in editor",flush=True)
    chord("a");keys(*"Revised", "\ue007", *"line")
    assert value(".body textarea")=="Revised\nline"
    m.click(m.find("#copy-fixture"));until(lambda:m.js("return window.copied===true"))
    click(".body textarea");keys("\ue010");chord("v")
    assert value(".body textarea").endswith(" pasted");clean()
    click(".body button.primary")
    until(lambda:m.shadow_find(root,"[data-action=use]"))
    keys(*"Continue");assert value(".body input[type=search]")=="Continue";clean()
    click(".toolbar button.primary");keys(*"New title")
    assert value(".body label:nth-of-type(1) input")=="New title"
    keys("\ue004",*"tag","\ue004",*"New body")
    assert value(".body label:nth-of-type(2) input")=="tag"
    assert value(".body textarea")=="New body";clean()
    click(".body button.primary");until(lambda:m.shadow_find(root,".item"))
    print("PASS save, search, new prompt, Tab navigation, multiline and native paste",flush=True)
    click(".body input[type=search]");chord("a");keys("\ue003")
    click(".item:first-child [data-action=more]");click(".item:first-child [data-action=preview]")
    keys("!");assert value(".body textarea").endswith("!");clean()
    keys("\ue00c")
    until(lambda:m.call("WebDriver:GetElementAttribute",id=m.shadow_find(root,".launcher"),name="aria-expanded")["value"]=="false")
    m.click(m.find("#prompt-textarea"));keys("x")
    assert m.js("return document.querySelector('#prompt-textarea').value").endswith("x")
    assert m.js("return window.sent===0")
    print("PASS preview focus, Escape dismissal, ordinary composer typing unchanged",flush=True)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--firefox",default="firefox",help="Executable or Flatpak command")
    parser.add_argument("--workdir",type=Path,required=True,help="Existing private directory accessible to Firefox")
    parser.add_argument("--upgrade",action="store_true",help="Seed historical storage with a synthetic same-ID predecessor")
    parser.add_argument("--single-starter-predecessor",type=Path,help="Qualify one-time migration from actual 0.2.17 XPI")
    parser.add_argument("--catalog-predecessor",type=Path,help="Test actual prior XPI catalog upgrade independently")
    parser.add_argument("--launcher-predecessor",type=Path,help="Reproduce a stale inert host with the previous XPI, then qualify the new launcher")
    parser.add_argument("--prompt-focus-qualification",action="store_true",help="Qualify real untargeted keyboard input in prompt editor against early site capture listener")
    parser.add_argument("--accessibility-qualification",action="store_true",help="Test keyboard, focus and narrow layout on isolated fixture")
    parser.add_argument("--native-shortcut-qualification",action="store_true",help="Use private xvfb-run X11 display for native shortcut test")
    parser.add_argument("--quick-prompt-qualification",action="store_true",help="Test single-click prompt insertion and append in synthetic composers")
    parser.add_argument("--temporary-safety-qualification",action="store_true",help="Test synthetic ambiguous, already-active, hidden, unknown and draft-bearing Temporary Chat destinations")
    parser.add_argument("--project-workflow-qualification",action="store_true",help="Qualify project counter and composer shortcuts in isolated synthetic fixtures")
    parser.add_argument("--resource-qualification",action="store_true",help="Compare isolated browser baseline to candidate with synthetic fixture and provisional budgets")
    parser.add_argument("--persistent-qualification",action="store_true",help="Verify signed permanent installation and restart with synthetic data only")
    parser.add_argument("--backup-qualification",action="store_true",help="Exercise actual downloaded files and import/restore using synthetic data")
    parser.add_argument("xpi",type=Path)
    args=parser.parse_args()
    assert args.workdir.is_dir()
    if args.native_shortcut_qualification:
        require_private_xvfb()
        launcher=shlex.split(args.firefox)
        if Path(launcher[0]).name=="flatpak":
            assert "--nosocket=wayland" in launcher and "--env=GDK_BACKEND=x11" in launcher and "--env=MOZ_ENABLE_WAYLAND=0" in launcher, "Flatpak must not use the live Wayland socket"
    with tempfile.TemporaryDirectory(prefix="gc-enhancer-fixture-",dir=args.workdir) as temp:
        work=Path(temp);profile=work/"profile";profile.mkdir()
        xpi=work/"candidate.xpi";xpi.write_bytes(args.xpi.read_bytes())
        cert=work/"cert.pem";key=work/"key.pem"
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-keyout",str(key),"-out",str(cert),"-days","1","-subj","/CN=chatgpt.com","-addext","subjectAltName=DNS:chatgpt.com"],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        server=ThreadingHTTPServer(("127.0.0.1",0),Fixture)
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);ctx.load_cert_chain(cert,key)
        server.socket=ctx.wrap_socket(server.socket,server_side=True)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        proxy=ProxyServer(("127.0.0.1",0),FixtureProxy)
        proxy.fixture_port=server.server_address[1]
        threading.Thread(target=proxy.serve_forever,daemon=True).start()
        mp=port()
        # The loopback proxy rejects every external destination; only the fixture is reachable.
        prefs={"marionette.port":mp,"marionette.enabled":True,"network.trr.mode":5,"network.proxy.type":1,"network.proxy.http":"127.0.0.1","network.proxy.http_port":proxy.server_address[1],"network.proxy.ssl":"127.0.0.1","network.proxy.ssl_port":proxy.server_address[1],"network.proxy.no_proxies_on":"localhost,127.0.0.1","browser.startup.page":0,"browser.shell.checkDefaultBrowser":False,"datareporting.policy.dataSubmissionEnabled":False,"browser.newtabpage.enabled":False}
        downloads=work/"downloads";downloads.mkdir()
        if args.backup_qualification:
            prefs.update({"browser.download.folderList":2,"browser.download.dir":str(downloads),
                "browser.download.useDownloadDir":True,"browser.download.alwaysOpenPanel":False,
                "browser.download.start_downloads_in_tmp_dir":False,
                "browser.helperApps.neverAsk.saveToDisk":"application/json,text/plain,text/markdown",
                "browser.download.always_ask_before_handling_new_types":False})
        (profile/"user.js").write_text("\n".join("user_pref("+json.dumps(k)+", "+json.dumps(v)+");" for k,v in prefs.items()))
        with (work/"firefox.log").open("wb") as log:
            proc=subprocess.Popen(shlex.split(args.firefox)+([] if args.native_shortcut_qualification else ["--headless"])+["--no-remote","--profile",str(profile),"--marionette","about:blank"],stdout=log,stderr=log,start_new_session=True)
            m=None
            try:
                m=Marionette(mp,proc)
                session=m.call("WebDriver:NewSession",acceptInsecureCerts=True)
                print("PASS isolated Gecko browser session",flush=True)
                url="https://chatgpt.com/"
                if args.quick_prompt_qualification:
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    quick_prompt_qualification(m,url)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.temporary_safety_qualification:
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    temporary_safety_qualification(m,url)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.project_workflow_qualification:
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    project_workflow_qualification(m,url)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.resource_qualification:
                    resource_qualification(m,proc,xpi,url)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.native_shortcut_qualification:
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    def expanded():
                        return m.call("WebDriver:GetElementAttribute",id=m.shadow_find(root,".launcher"),name="aria-expanded")["value"]
                    def handles():
                        result=m.call("WebDriver:GetWindowHandles")
                        return result.get("value",result) if isinstance(result,dict) else result
                    initial=handles()
                    assert initial and expanded()=="false",f"Unexpected initial tabs={len(initial)} expanded={expanded()}"
                    print("Initial isolated tab count:",len(initial),flush=True)
                    m.click(m.find("#prompt-textarea"))
                    window=native_shortcut()
                    until(lambda:expanded()=="true")
                    assert set(handles())==set(initial)
                    print("PASS actual native Alt+Shift+G opens panel without new tab",flush=True)
                    native_shortcut(window)
                    until(lambda:expanded()=="false")
                    assert set(handles())==set(initial)
                    print("PASS actual native Alt+Shift+G closes panel",flush=True)
                    m.call("WebDriver:Navigate",url="about:blank")
                    native_shortcut(window)
                    time.sleep(2)
                    assert set(handles())==set(initial),"Shortcut unexpectedly created a tab with no content receiver"
                    print("PASS actual off-site native shortcut does not create a tab",flush=True)
                    m.call("WebDriver:Navigate",url=url)
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.find("#prompt-textarea"))
                    native_shortcut(window)
                    until(lambda:expanded()=="true")
                    assert set(handles())==set(initial)
                    print("PASS actual native shortcut recovers after returning to fixture",flush=True)
                    m.call("WebDriver:Navigate",url=url+"shortcuts")
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.find("#prompt-textarea"))
                    source=m.call("WebDriver:GetWindowHandle")["value"]
                    before=set(handles())
                    native_shortcut(window,key=0x6c)
                    new=until(lambda:(set(handles())-before) or None)
                    assert len(new)==1
                    m.call("WebDriver:SwitchToWindow",handle=next(iter(new)))
                    until(lambda:m.js("return location.href==='https://chatgpt.com/?temporary-chat=true' && window.temporary===0 && document.querySelector('#temp').getAttribute('aria-pressed')==='true'"))
                    assert m.js("return window.sent===0")
                    m.call("WebDriver:CloseWindow")
                    m.call("WebDriver:SwitchToWindow",handle=source)
                    assert set(handles())==before
                    assert m.js("return window.locked===0 && window.decoy===0 && window.sent===0 && document.querySelector('#prompt-textarea').value==='Preserve my unsent draft'")
                    print("PASS actual native Alt+Shift+L starts Temporary Chat in new tab and preserves source draft",flush=True)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.persistent_qualification:
                    result=m.call("Addon:Install",path=str(xpi),temporary=False)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    print("PASS normal permanent installation",flush=True)
                    def open_library():
                        m.call("WebDriver:Navigate",url=url)
                        root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                        m.click(m.shadow_find(root,".launcher"))
                        return root
                    root=open_library()
                    print("PASS content script mounted on first fresh navigation",flush=True)
                    m.click(m.shadow_find(root,".toolbar button.primary"))
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(root,".body label input"),text="Signed restart fixture")
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(root,".body textarea"),text="Synthetic restart content")
                    m.click(m.shadow_find(root,".body button.primary"))
                    until(lambda:"Signed restart fixture" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item strong"))["value"])
                    m.click(m.shadow_find(root,'nav button[data-view="settings"]'))
                    pref=m.shadow_find(root,".body label:nth-of-type(3) input")
                    assert m.call("WebDriver:IsElementSelected",id=pref)["value"]
                    m.click(pref)
                    until(lambda:not m.call("WebDriver:IsElementSelected",id=pref)["value"])
                    print("PASS synthetic prompt and preference written",flush=True)
                    try:m.call("Marionette:Quit",flags=["eAttemptQuit"])
                    except (RuntimeError,EOFError,OSError):pass
                    m.close();m=None
                    assert proc.wait(timeout=30)==0
                    deadline=time.monotonic()+12
                    while (profile/".parentlock").exists() and time.monotonic()<deadline:time.sleep(.2)
                    def registry():
                        rows=[a for a in json.loads((profile/"extensions.json").read_text())["addons"] if a.get("id")==ADDON]
                        assert len(rows)==1
                        a=rows[0]
                        assert a["active"] and a["signedState"]==2 and a["location"]=="app-profile"
                        assert (profile/"extensions"/(ADDON+".xpi")).read_bytes()==xpi.read_bytes()
                    registry()
                    print("PASS signed state and exact persistent package before restart",flush=True)
                    proc=subprocess.Popen(shlex.split(args.firefox)+["--headless","--no-remote","--profile",str(profile),"--marionette","about:blank"],stdout=log,stderr=log,start_new_session=True)
                    m=Marionette(mp,proc)
                    m.call("WebDriver:NewSession",acceptInsecureCerts=True)
                    root=open_library()
                    assert "Signed restart fixture" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item strong"))["value"]
                    m.click(m.shadow_find(root,'nav button[data-view="settings"]'))
                    assert not m.call("WebDriver:IsElementSelected",id=m.shadow_find(root,".body label:nth-of-type(3) input"))["value"]
                    registry()
                    print("PASS signed restart without reinstall: content script, synthetic prompt, preference, package and signed state retained",flush=True)
                    return
                if args.prompt_focus_qualification:
                    installed=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert installed.get("value")==ADDON or installed.get("id")==ADDON
                    prompt_focus_qualification(m,url)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.accessibility_qualification:
                    installed=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert installed.get("value")==ADDON or installed.get("id")==ADDON
                    m.call("WebDriver:SetWindowRect",width=480,height=640)
                    m.call("WebDriver:Navigate",url=url)
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    def key(sel,k):
                        m.call("WebDriver:ElementSendKeys",id=m.shadow_find(root,sel),text=k)
                    def attr(sel,name):
                        return m.call("WebDriver:GetElementAttribute",id=m.shadow_find(root,sel),name=name)["value"]
                    def rect(sel):
                        return m.call("WebDriver:GetElementRect",id=m.shadow_find(root,sel))
                    key(".launcher","\ue007")
                    until(lambda:attr(".launcher","aria-expanded")=="true")
                    assert attr(".panel","aria-label")=="ChatGPT Enhancer"
                    bounds=rect(".panel");bounds=bounds.get("value",bounds)
                    assert bounds["width"]<=m.js("return innerWidth") and bounds["x"]>=0
                    print("PASS keyboard launcher activation and narrow panel bounds",flush=True)
                    favorite=".item:first-child [data-action=favorite]"
                    key(favorite,"\ue007")
                    until(lambda:attr(favorite,"aria-pressed")=="true")
                    assert m.js("return document.activeElement===document.querySelector('#gc-enhancer-host')"),"Focus escaped extension after favorite"
                    # Send a second Enter to current focus, without targeting/refocusing an element.
                    m.call("WebDriver:PerformActions",actions=[{"type":"key","id":"keyboard","actions":[{"type":"keyDown","value":"\ue007"},{"type":"keyUp","value":"\ue007"}]}])
                    until(lambda:attr(favorite,"aria-pressed")=="false")
                    print("PASS favorite toggle retains keyboard focus across library redraw",flush=True)

                    key(".item:first-child [data-action=more]","\ue007")
                    until(lambda:attr(".item:first-child [data-action=more]","aria-expanded")=="true")
                    key(".item:first-child [data-action=delete]","\ue007")
                    until(lambda:attr("dialog","open") is not None)
                    assert attr("dialog","aria-labelledby")=="gc-dialog-title"
                    assert attr("dialog","aria-describedby")=="gc-dialog-text"
                    key("dialog .row button:first-child","\ue00c")
                    until(lambda:attr("dialog","open") is None)
                    assert m.call("WebDriver:GetElementText",id=m.shadow_find(root,".body > small"))["value"]=="1 prompts"
                    print("PASS keyboard delete confirmation and Escape cancellation",flush=True)
                    key(".item:first-child [data-action=more]","\ue007")
                    until(lambda:attr(".item:first-child [data-action=more]","aria-expanded")=="false")
                    key("header button","\ue00c")
                    until(lambda:attr(".launcher","aria-expanded")=="false")
                    print("PASS keyboard disclosure and panel dismissal",flush=True)
                    # Reopen and verify action focus using actual untargeted keyboard input.
                    key(".launcher","\ue007")
                    def enter_current():
                        m.call("WebDriver:PerformActions",actions=[{"type":"key","id":"keyboard","actions":[{"type":"keyDown","value":"\ue007"},{"type":"keyUp","value":"\ue007"}]}])
                    def count_is(n):
                        return m.call("WebDriver:GetElementText",id=m.shadow_find(root,".body > small"))["value"]==f"{n} prompts"
                    key(".item:first-child [data-action=more]","\ue007")
                    key(".item:first-child [data-action=pin]","\ue007")
                    until(lambda:"Pinned" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item:first-child strong"))["value"])
                    enter_current()
                    until(lambda:"Pinned" not in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item:first-child strong"))["value"])
                    print("PASS pin/unpin retains action focus",flush=True)
                    key(".item:first-child [data-action=duplicate]","\ue007")
                    until(lambda:count_is(2))
                    enter_current()
                    until(lambda:count_is(3))
                    print("PASS duplicate retains action focus",flush=True)
                    # Duplication may reorder rows; only the disclosed row has a delete action.
                    key(".library-list [data-action=delete]","\ue007")
                    until(lambda:attr("dialog","open") is not None)
                    key("dialog .row button:last-child","\ue007")
                    until(lambda:count_is(2))
                    m.call("WebDriver:PerformActions",actions=[{"type":"key","id":"keyboard","actions":[{"type":"keyDown","value":"z"},{"type":"keyUp","value":"z"}]}])
                    value=m.call("WebDriver:GetElementProperty",id=m.shadow_find(root,'input[data-focus="search"]'),name="value")["value"]
                    assert value=="z",value
                    print("PASS deletion returns focus to library search",flush=True)

                    m.call("WebDriver:Navigate",url=url+"project")
                    until(lambda:m.find("#gc-enhancer-host"))
                    m.click(m.find("#open-project"))
                    until(lambda:m.js("return document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')"))
                    geometry=m.js("const d=document.querySelector('#project'),e=document.querySelector('#instructions'),c=document.querySelector('.gc-project-character-counter');return {w:innerWidth,h:innerHeight,dw:d.getBoundingClientRect().width,dh:d.getBoundingClientRect().height,ew:e.getBoundingClientRect().width,eh:e.getBoundingClientRect().height,sw:d.scrollWidth,cw:d.clientWidth,resize:getComputedStyle(e).resize,described:e.getAttribute('aria-describedby'),counter:c.id}")
                    assert geometry["dw"]<=geometry["w"] and geometry["dh"]<=geometry["h"]
                    # Inspect the overflowing descendants, never user text.
                    geometry["children"]=m.js("return [...document.querySelector('#project').children].map(n=>({tag:n.tagName,id:n.id,width:n.getBoundingClientRect().width,box:getComputedStyle(n).boxSizing,scroll:n.scrollWidth,client:n.clientWidth}))")
                    print("Narrow fixture geometry "+json.dumps(geometry),flush=True)
                    assert geometry["sw"]<=geometry["cw"]+2 and geometry["ew"]<=geometry["dw"],geometry
                    assert geometry["resize"]=="vertical" and geometry["counter"] in geometry["described"].split()
                    print("PASS narrow native project editor, no horizontal overflow, accessible counter association",flush=True)
                    m.js("const e=document.querySelector('#instructions');e.value='x'.repeat(7200);e.dispatchEvent(new Event('input',{bubbles:true}));")
                    assert m.js("return document.querySelector('.gc-project-character-counter [role=status]').textContent")=="Approaching instruction character limit."
                    m.js("const e=document.querySelector('#instructions');e.value='x'.repeat(8000);e.dispatchEvent(new Event('input',{bubbles:true}));")
                    assert m.js("return document.querySelector('.gc-project-character-counter [role=status]').textContent")=="Instruction character limit reached."
                    m.click(m.find("#save"))
                    assert m.js("return window.saved")==1
                    print("PASS accessible warning text and native Save at narrow viewport",flush=True)
                    prompt_focus_qualification(m,url)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.backup_qualification:
                    installed=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert installed.get("value")==ADDON or installed.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(root,".launcher"))
                    def view(name):
                        m.click(m.shadow_find(root,'nav button[data-view="'+name+'"]'))
                    def select_file(path):
                        m.call("WebDriver:ElementSendKeys",id=m.shadow_find(root,'.body input[type=file]'),text=str(path))
                    def button(n):
                        return m.shadow_find(root,f".body > button:nth-of-type({n})")
                    def confirm(accept):
                        m.click(m.shadow_find(root,"dialog .row button:"+("last-child" if accept else "first-child")))
                        until(lambda:m.call("WebDriver:GetElementAttribute",id=m.shadow_find(root,"dialog"),name="open")["value"] is None)
                    def download(name,action):
                        before=set(downloads.iterdir());action()
                        def completed():
                            for path in set(downloads.iterdir())-before:
                                if path.name.endswith(name) and path.stat().st_size and not list(downloads.glob("*.part")):
                                    return path
                        return until(completed)
                    def count(n):
                        view("library")
                        until(lambda:m.call("WebDriver:GetElementText",id=m.shadow_find(root,".body > small"))["value"]==f"{n} prompts")
                    view("settings")
                    original=download(".json",lambda:m.click(button(1)))
                    baseline=json.loads(original.read_text())
                    assert baseline["format"]=="goreecloud-chatgpt-prompts" and baseline["version"]==1
                    assert len(baseline["prompts"])==1
                    print("PASS actual JSON backup downloaded and parsed",flush=True)
                    incoming=work/"merge.json"
                    conflict=dict(baseline["prompts"][0]);conflict["body"]="Synthetic conflicting body"
                    fresh=dict(conflict,id="fixture-new",title="Synthetic recovery prompt",folder="Fixture/Recovery",pinned=True,favorite=True)
                    incoming.write_text(json.dumps(dict(baseline,prompts=[baseline["prompts"][0],conflict,fresh])))
                    select_file(incoming);m.click(button(2));confirm(False);count(1)
                    view("settings");select_file(incoming);m.click(button(2));confirm(True);count(3)
                    view("settings");merged_path=download(".json",lambda:m.click(button(1)))
                    merged=json.loads(merged_path.read_text())["prompts"]
                    assert all(p in merged for p in baseline["prompts"])
                    assert fresh in merged and len({p["id"] for p in merged})==3
                    assert any(p["body"]=="Synthetic conflicting body" and p["id"]!=conflict["id"] for p in merged)
                    print("PASS merge cancel/confirm, deduplication and conflicting ID preservation",flush=True)
                    bad=work/"invalid.json";bad.write_text('{"invalid":true}')
                    select_file(bad);m.click(button(3))
                    until(lambda:"Unsupported backup" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".status"))["value"])
                    count(3)
                    view("settings");select_file(original);m.click(button(3));confirm(False);count(3)
                    view("settings");select_file(original);m.click(button(3));confirm(True);count(1)
                    m.call("WebDriver:Refresh")
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(root,".launcher"));count(1);view("settings")
                    restored=download(".json",lambda:m.click(button(1)))
                    assert json.loads(restored.read_text())==baseline
                    print("PASS invalid file rejected; canceled replace preserves data; actual backup restored after reload",flush=True)
                    view("chat")
                    def chat_action(label):
                        items=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=root,using="css selector",value=".body .stack:first-child button")
                        if isinstance(items,dict):items=items["value"]
                        found=[x[ELEMENT] for x in items if m.call("WebDriver:GetElementText",id=x[ELEMENT])["value"]==label]
                        assert len(found)==1,label
                        return found[0]
                    txt=download(".txt",lambda:m.click(chat_action("Download loaded conversation (.txt)")))
                    md=download(".md",lambda:m.click(chat_action("Download Markdown (.md)")))
                    assert "Fixture question" in txt.read_text() and "Fixture answer" in txt.read_text()
                    assert "# Loaded conversation" in md.read_text() and "Fixture question" in md.read_text() and "Fixture answer" in md.read_text()
                    print("PASS actual text and Markdown conversation downloads",flush=True)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.launcher_predecessor:
                    prev=work/"previous.xpi";prev.write_bytes(args.launcher_predecessor.read_bytes())
                    result=m.call("Addon:Install",path=str(prev),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url+"stale")
                    root=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(root,".launcher"))
                    assert m.js("return document.querySelectorAll('#gc-enhancer-host').length") == 1
                    try:
                        m.shadow_find(root,".panel")
                    except RuntimeError:
                        pass
                    else:
                        raise AssertionError("Prior version unexpectedly replaced inert host")
                    print("PASS reproduced previous inert-host failure",flush=True)
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url+"stale")
                    def mounted():
                        r=m.call("WebDriver:GetShadowRoot",id=m.find("#gc-enhancer-host"))["value"][SHADOW]
                        m.shadow_find(r,".launcher svg")
                        return r
                    root=until(mounted)
                    assert m.js("return document.querySelectorAll('#gc-enhancer-host').length")==1
                    button=m.shadow_find(root,".launcher")
                    rect=m.call("WebDriver:GetElementRect",id=button)
                    rect=rect.get("value",rect)
                    assert rect["width"]==52 and rect["height"]==52,rect
                    assert m.call("WebDriver:GetElementAttribute",id=button,name="aria-label")["value"]=="Open ChatGPT Enhancer prompts"
                    print("PASS stale host replaced; 52px circular glyph launcher",flush=True)
                    m.click(button)
                    panel=m.shadow_find(root,".panel")
                    assert m.call("WebDriver:GetElementAttribute",id=panel,name="hidden")["value"] is None
                    assert m.call("WebDriver:GetElementAttribute",id=button,name="aria-expanded")["value"]=="true"
                    print("PASS pointer activation opens visible panel",flush=True)
                    m.click(m.shadow_find(root,"header button"))
                    assert m.call("WebDriver:GetElementAttribute",id=panel,name="hidden")["value"] is not None
                    assert m.call("WebDriver:GetElementAttribute",id=button,name="aria-expanded")["value"]=="false"
                    m.call("WebDriver:ElementSendKeys",id=button,text="\ue007")
                    assert m.call("WebDriver:GetElementAttribute",id=panel,name="hidden")["value"] is None
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(root,"header button"),text="\ue00c")
                    assert m.call("WebDriver:GetElementAttribute",id=panel,name="hidden")["value"] is not None
                    print("PASS Enter opens and Escape closes panel",flush=True)
                    m.click(m.find("#fixture-control"))
                    assert m.js("return window.pageClicks")==1
                    print("PASS page remains clickable outside extension",flush=True)
                    m.call("WebDriver:Navigate",url=url)
                    root=until(mounted)
                    m.click(m.shadow_find(root,".launcher"))
                    assert m.call("WebDriver:GetElementAttribute",id=m.shadow_find(root,".panel"),name="hidden")["value"] is None
                    print("PASS navigation and reopening",flush=True)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.single_starter_predecessor:
                    prev=work/"previous.xpi";prev.write_bytes(args.single_starter_predecessor.read_bytes())
                    installed=m.call("Addon:Install",path=str(prev),temporary=True)
                    assert installed.get("value")==ADDON or installed.get("id")==ADDON
                    def open_library():
                        m.call("WebDriver:Navigate",url=url)
                        r=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                        m.click(m.shadow_find(r,".launcher"))
                        return r
                    def count(r,n):
                        return m.call("WebDriver:GetElementText",id=m.shadow_find(r,".body > small"))["value"]==f"{n} prompts"
                    def titles(r):
                        es=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=r,using="css selector",value=".item strong")
                        if isinstance(es,dict):es=es["value"]
                        return [m.call("WebDriver:GetElementText",id=e[ELEMENT])["value"] for e in es]
                    r=open_library();assert count(r,21)
                    m.click(m.shadow_find(r,'[data-prompt-id="gc-continue-autonomous"] [data-action=more]'))
                    m.click(m.shadow_find(r,'[data-prompt-id="gc-continue-autonomous"] [data-action=pin]'))
                    until(lambda:"Pinned" in titles(r)[0])
                    m.click(m.shadow_find(r,'[data-prompt-id="gc-continue-parallel"] [data-action=favorite]'))
                    m.click(m.shadow_find(r,'[data-prompt-id="gc-implement-features"] [data-action=more]'))
                    m.click(m.shadow_find(r,'[data-prompt-id="gc-implement-features"] [data-action=edit]'))
                    field=m.shadow_find(r,".body label input")
                    m.call("WebDriver:ElementClear",id=field)
                    m.call("WebDriver:ElementSendKeys",id=field,text="Customized starter")
                    m.click(m.shadow_find(r,".body button.primary"))
                    until(lambda:"Customized starter" in titles(r))
                    m.click(m.shadow_find(r,".toolbar button.primary"))
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(r,".body label input"),text="Owner custom prompt")
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(r,".body textarea"),text="Synthetic custom body")
                    m.click(m.shadow_find(r,".body button.primary"))
                    until(lambda:count(r,22))
                    m.call("Addon:Install",path=str(xpi),temporary=True)
                    r=open_library();until(lambda:count(r,4))
                    expected={"Pinned · Continue with advanced autonomy.","Continue intelligently in parallel","Customized starter","Owner custom prompt"}
                    assert set(titles(r))==expected,titles(r)
                    assert m.call("WebDriver:GetElementAttribute",id=m.shadow_find(r,'[data-prompt-id="gc-continue-parallel"] [data-action=favorite]'),name="aria-pressed")["value"]=="true"
                    m.click(m.shadow_find(r,'[data-prompt-id="gc-continue-autonomous"] [data-action=use]'))
                    until(lambda:m.js("return document.querySelector('#prompt-textarea').value")== "Continue with advanced autonomy.")
                    assert m.js("return window.sent===0")
                    r=open_library();assert set(titles(r))==expected
                    m.call("Addon:Install",path=str(prev),temporary=True)
                    r=open_library();assert set(titles(r))==expected
                    m.call("Addon:Install",path=str(xpi),temporary=True)
                    r=open_library();assert set(titles(r))==expected
                    print("PASS actual 0.2.17 upgrade, exact default, 18 untouched retired starters removed, three customized prompts retained, pin/favorite preserved, reload and downgrade/re-upgrade no reseeding",flush=True)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.catalog_predecessor:
                    prev=work/"previous.xpi";prev.write_bytes(args.catalog_predecessor.read_bytes())
                    installed=m.call("Addon:Install",path=str(prev),temporary=True)
                    assert installed.get("value")==ADDON or installed.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    r=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(r,".launcher"))
                    assert m.call("WebDriver:GetElementText",id=m.shadow_find(r,".body > small"))["value"]=="6 prompts"
                    m.click(m.shadow_find(r,".item .row:last-child button:nth-child(2)"))
                    field=m.shadow_find(r,".body label input")
                    m.call("WebDriver:ElementClear",id=field)
                    m.call("WebDriver:ElementSendKeys",id=field,text="Customized original")
                    m.click(m.shadow_find(r,".body button.primary"))
                    until(lambda:"Customized original" in m.call("WebDriver:GetElementText",id=m.shadow_find(r,".item strong"))["value"])
                    m.click(m.shadow_find(r,".toolbar button.primary"))
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(r,".body label input"),text="Owner custom prompt")
                    m.call("WebDriver:ElementSendKeys",id=m.shadow_find(r,".body textarea"),text="Synthetic custom body")
                    m.click(m.shadow_find(r,".body button.primary"))
                    until(lambda:"Owner custom prompt" in m.call("WebDriver:GetElementText",id=m.shadow_find(r,".item strong"))["value"])
                    print("PASS actual 0.2.4 predecessor with edited and custom prompts",flush=True)
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    r=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(r,".launcher"))
                    assert m.call("WebDriver:GetElementText",id=m.shadow_find(r,".body > small"))["value"]=="3 prompts"
                    elements=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=r,using="css selector",value=".item strong")
                    if isinstance(elements,dict):elements=elements["value"]
                    titles=[m.call("WebDriver:GetElementText",id=e[ELEMENT])["value"] for e in elements]
                    assert "Owner custom prompt" in titles and "Customized original" in titles and "Continue with advanced autonomy." in titles
                    assert not any(t in titles for t in ["Improve writing","Code review","Project plan","Research brief","Summarize"])
                    print("PASS catalog migration: one new + two preserved, five unmodified old removed",flush=True)
                    assert m.js("return document.documentElement.classList.contains('gc-wide') && document.documentElement.classList.contains('gc-wrap')")
                    m.click(m.shadow_find(r,'nav button[data-view="settings"]'))
                    for n in (1,2):
                        field=m.shadow_find(r,f".body label:nth-of-type({n}) input")
                        assert m.call("WebDriver:IsElementSelected",id=field)["value"]
                    print("PASS both reading settings checked and applied",flush=True)
                    field=m.shadow_find(r,".body label:nth-of-type(1) input")
                    m.click(field)
                    until(lambda:m.js("return !document.documentElement.classList.contains('gc-wide')"))
                    m.call("WebDriver:Refresh")
                    r=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(r,".launcher"))
                    assert m.call("WebDriver:GetElementText",id=m.shadow_find(r,".body > small"))["value"]=="3 prompts"
                    assert m.js("return !document.documentElement.classList.contains('gc-wide') && document.documentElement.classList.contains('gc-wrap')")
                    print("PASS explicit reading opt-out and one-time catalog persist",flush=True)
                    print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
                    return
                if args.upgrade:
                    legacy=work/"synthetic-legacy.xpi"
                    manifest={"manifest_version":3,"name":"Synthetic historical schema fixture","version":"0.1.3","permissions":["storage"],"browser_specific_settings":{"gecko":{"id":ADDON}},"content_scripts":[{"matches":["https://chatgpt.com/*"],"js":["seed.js"]}]}
                    seed="""(async()=>{const k="gcce.settings.v1",d="gcce.drafts.v1";
                    const old=await browser.storage.local.get([k,d]);
                    if(old[k]===undefined)await browser.storage.local.set({[k]:{snippets:[{id:"historic",name:"Explain legacy",body:"Explain historical synthetic content",tags:["Legacy"]}],draftRecovery:true},[d]:{fixture:"retain synthetic draft"}});
                    const state=await browser.storage.local.get([k,d]);
                    if(state[k]?.snippets?.[0]?.body==="Explain historical synthetic content"&&state[d]?.fixture==="retain synthetic draft")document.documentElement.setAttribute("data-legacy-seeded","yes");
                    })();"""
                    with ZipFile(legacy,"w") as archive:
                        archive.writestr("manifest.json",json.dumps(manifest))
                        archive.writestr("seed.js",seed)
                    verifier=work/"synthetic-legacy-readonly.xpi"
                    readonly=seed[seed.index("const state="):]
                    with ZipFile(verifier,"w") as archive:
                        archive.writestr("manifest.json",json.dumps(manifest))
                        archive.writestr("seed.js",'(async()=>{const k="gcce.settings.v1",d="gcce.drafts.v1";'+readonly)
                    installed=m.call("Addon:Install",path=str(legacy),temporary=True)
                    assert installed.get("value")==ADDON or installed.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    until(lambda:m.js("return document.documentElement.dataset.legacySeeded==='yes'"))
                    print("PASS synthetic same-ID predecessor seeds historical storage",flush=True)
                result=m.call("Addon:Install",path=str(xpi),temporary=True)
                assert result.get("value")==ADDON or result.get("id")==ADDON, result
                print("PASS exact candidate temporary install",flush=True)
                url="https://chatgpt.com/"
                m.call("WebDriver:Navigate",url=url)
                host=until(lambda:m.find("#gc-enhancer-host"))
                root=m.call("WebDriver:GetShadowRoot",id=host)["value"][SHADOW]
                print("PASS real origin content script and shadow root",flush=True)
                m.click(m.shadow_find(root,".launcher"))
                assert m.shadow_find(root,".panel")
                print("PASS launcher opens panel",flush=True)
                assert m.js("return document.documentElement.classList.contains('gc-wide') && document.documentElement.classList.contains('gc-wrap')")
                m.click(m.shadow_find(root,'nav button[data-view="settings"]'))
                for n in (1,2):
                    field=m.shadow_find(root,f".body label:nth-of-type({n}) input")
                    assert m.call("WebDriver:IsElementSelected",id=field)["value"]
                m.click(m.shadow_find(root,'nav button[data-view="library"]'))
                print("PASS both reading preferences enabled by default",flush=True)
                if args.upgrade:
                    assert "Explain legacy" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item strong"))["value"]
                    print("PASS actual temporary upgrade reads historical snippet",flush=True)
                # One click copies and inserts the first prompt without submitting.
                m.click(m.shadow_find(root,".item [data-action=use]"))
                until(lambda:m.js("return document.querySelector('#prompt-textarea').value.length>0"))
                assert ("Explain" if args.upgrade else "Continue with advanced autonomy") in m.js("return document.querySelector('#prompt-textarea').value")
                assert m.js("return window.sent") == 0
                print("PASS composer insertion without sending",flush=True)
                m.click(m.shadow_find(root,".launcher"))
                m.click(m.shadow_find(root,".toolbar button.primary"))
                title=m.shadow_find(root,".body label input")
                m.call("WebDriver:ElementSendKeys",id=title,text="Fixture saved prompt")
                prompt=m.shadow_find(root,".body textarea")
                m.call("WebDriver:ElementSendKeys",id=prompt,text="Synthetic content only")
                folder=m.shadow_find(root,".body label:last-of-type input")
                m.call("WebDriver:ElementSendKeys",id=folder,text="Work/Reviews")
                m.click(m.shadow_find(root,".body button.primary"))
                until(lambda:"Fixture saved prompt" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item strong"))["value"])
                print("PASS real extension background storage write",flush=True)
                m.call("WebDriver:Refresh")
                host=until(lambda:m.find("#gc-enhancer-host"))
                root=m.call("WebDriver:GetShadowRoot",id=host)["value"][SHADOW]
                m.click(m.shadow_find(root,".launcher"))
                assert "Fixture saved prompt" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item strong"))["value"]
                print("PASS storage survives page reload",flush=True)
                # Open the same saved prompt for editing in two independent tabs.
                m.click(m.shadow_find(root,".item [data-action=more]"))
                m.click(m.shadow_find(root,".item [data-action=edit]"))
                first=m.call("WebDriver:GetWindowHandle")["value"]
                second=m.call("WebDriver:NewWindow",type="tab")
                second=second.get("value",second)["handle"]
                m.call("WebDriver:SwitchToWindow",handle=second)
                m.call("WebDriver:Navigate",url=url)
                other=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.shadow_find(other,".launcher"))
                m.click(m.shadow_find(other,".item [data-action=more]"))
                m.click(m.shadow_find(other,".item [data-action=edit]"))
                m.call("WebDriver:SwitchToWindow",handle=first)
                field=m.shadow_find(root,".body label input")
                m.call("WebDriver:ElementClear",id=field)
                m.call("WebDriver:ElementSendKeys",id=field,text="First tab change")
                m.click(m.shadow_find(root,".body button.primary"))
                until(lambda:"First tab change" in m.call("WebDriver:GetElementText",id=m.shadow_find(root,".item strong"))["value"])
                m.call("WebDriver:SwitchToWindow",handle=second)
                field=m.shadow_find(other,".body label input")
                m.call("WebDriver:ElementClear",id=field)
                m.call("WebDriver:ElementSendKeys",id=field,text="Conflicting second tab")
                m.click(m.shadow_find(other,".body button.primary"))
                until(lambda:"changed in another tab" in m.call("WebDriver:GetElementText",id=m.shadow_find(other,".status"))["value"])
                m.call("WebDriver:Refresh")
                other=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.shadow_find(other,".launcher"))
                assert "First tab change" in m.call("WebDriver:GetElementText",id=m.shadow_find(other,".item strong"))["value"]
                print("PASS real two-tab stale edit rejection and preservation",flush=True)
                if args.upgrade:
                    # Return to the read-only synthetic predecessor: never recreate missing keys.
                    result=m.call("Addon:Install",path=str(verifier),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    until(lambda:m.js("return document.documentElement.dataset.legacySeeded==='yes'"))
                    print("PASS historical settings and draft survive temporary downgrade",flush=True)
                    result=m.call("Addon:Install",path=str(xpi),temporary=True)
                    assert result.get("value")==ADDON or result.get("id")==ADDON
                    m.call("WebDriver:Navigate",url=url)
                    r=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                    m.click(m.shadow_find(r,".launcher"))
                    assert "First tab change" in m.call("WebDriver:GetElementText",id=m.shadow_find(r,".item strong"))["value"]
                    print("PASS upgraded library survives downgrade and re-upgrade",flush=True)
                active= r if args.upgrade else other
                m.click(m.shadow_find(active,".item [data-action=more]"))
                m.click(m.shadow_find(active,".item [data-action=pin]"))
                until(lambda:"Pinned · First tab change" in m.call("WebDriver:GetElementText",id=m.shadow_find(active,".item strong"))["value"])
                m.click(m.shadow_find(active,".item [data-action=duplicate]"))
                until(lambda:"First tab change (copy)" in m.call("WebDriver:GetElementText",id=m.shadow_find(active,".item:nth-child(2) strong"))["value"])
                m.call("WebDriver:Refresh")
                active=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.shadow_find(active,".launcher"))
                assert "Pinned · First tab change" in m.call("WebDriver:GetElementText",id=m.shadow_find(active,".item strong"))["value"]
                assert "First tab change (copy)" in m.call("WebDriver:GetElementText",id=m.shadow_find(active,".item:nth-child(2) strong"))["value"]
                print("PASS pin and duplicate persist across reload",flush=True)
                selector=m.shadow_find(active,'select[aria-label="Filter by folder"]')
                options=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=active,using="css selector",value='select[aria-label="Filter by folder"] option[value="path:Work"]')
                if isinstance(options,dict): options=options["value"]
                assert len(options)==1
                m.click(selector)
                m.click(options[0][ELEMENT])
                assert m.call("WebDriver:GetElementText",id=m.shadow_find(active,".body > small"))["value"]=="2 prompts"
                assert "Work/Reviews" in m.call("WebDriver:GetElementText",id=m.shadow_find(active,".item small"))["value"]
                print("PASS nested folder filter and persisted duplicate folder",flush=True)
                # A collapsed library shows only the primary row; secondary actions expand.
                try:
                    m.shadow_find(active,".item [data-action=delete]")
                except RuntimeError:
                    pass
                else:
                    raise AssertionError("Secondary actions visible before disclosure")
                m.click(m.shadow_find(active,".item:nth-child(2) [data-action=more]"))
                m.click(m.shadow_find(active,".item:nth-child(2) [data-action=delete]"))
                assert m.shadow_find(active,"dialog[open]")
                m.click(m.shadow_find(active,"dialog .row button:first-child"))
                until(lambda:m.call("WebDriver:GetElementAttribute",id=m.shadow_find(active,"dialog"),name="open")["value"] is None)
                assert m.call("WebDriver:GetElementText",id=m.shadow_find(active,".body > small"))["value"]=="2 prompts"
                m.click(m.shadow_find(active,".item:nth-child(2) [data-action=delete]"))
                m.click(m.shadow_find(active,"dialog .row button:last-child"))
                until(lambda:m.call("WebDriver:GetElementText",id=m.shadow_find(active,".body > small"))["value"]=="1 prompts")
                print("PASS compact disclosure and integrated cancel/confirm deletion",flush=True)
                m.call("WebDriver:Navigate",url=url+"outline")
                active=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.shadow_find(active,".launcher"))
                m.click(m.shadow_find(active,'nav button[data-view="chat"]'))
                result=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=active,using="css selector",value=".body .stack:last-child button")
                if isinstance(result,dict):result=result["value"]
                assert len(result)==1,result
                assert "Visible assistant response" in m.call("WebDriver:GetElementText",id=result[0][ELEMENT])["value"]
                print("PASS role-main assistant-only outline excludes hidden and nested duplicates",flush=True)
                m.click(m.shadow_find(active,'nav button[data-view="library"]'))
                m.click(m.shadow_find(active,".item [data-action=use]"))
                until(lambda:m.js("return document.querySelector('#prompt-textarea').value==='Existing draft\\n\\nSynthetic content only'"))
                assert m.js("return window.sent")==0
                print("PASS one-click draft append preserves existing text and never sends",flush=True)
                m.call("WebDriver:Navigate",url=url+"modern")
                active=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.shadow_find(active,".launcher"))
                m.click(m.shadow_find(active,'nav button[data-view="chat"]'))
                def outline_text():
                    result=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=active,using="css selector",value=".body .stack:last-child button")
                    if isinstance(result,dict):result=result["value"]
                    return [m.call("WebDriver:GetElementText",id=e[ELEMENT])["value"] for e in result]
                rows=outline_text()
                assert len(rows)==3,rows
                assert rows[0]=="You: Modern question",rows
                assert "Modern answer one" in rows[1] and "Modern answer two" in rows[1],rows
                assert rows[2]=="Assistant: Legacy answer",rows
                assert not any("secret" in row for row in rows)
                m.click(m.shadow_find(active,"details summary"))
                counts=json.loads(m.call("WebDriver:GetElementText",id=m.shadow_find(active,"details pre"))["value"])
                assert counts["modernContentUnits"]==5 and counts["detectedUserTurns"]==1 and counts["detectedAssistantTurns"]==2,counts
                assert all(isinstance(v,int) for v in counts.values())
                print("PASS modern and mixed layout detection, segment aggregation, private diagnostics",flush=True)
                m.click(m.find("#add-turn"))
                m.click(m.shadow_find(active,".toolbar button"))
                assert len(outline_text())==4
                sel=m.shadow_find(active,'select[aria-label="Filter conversation role"]')
                opts=m.call("WebDriver:FindElementsFromShadowRoot",shadowRoot=active,using="css selector",value='select[aria-label="Filter conversation role"] option[value="user"]')
                if isinstance(opts,dict):opts=opts["value"]
                m.click(sel);m.click(opts[0][ELEMENT])
                assert outline_text()==["You: Modern question","You: Later question"]
                print("PASS live refresh and role filtering",flush=True)
                m.call("WebDriver:Navigate",url=url+"project")
                active=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.find("#open-project"))
                until(lambda:m.js("return document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')"))
                result=m.js("const n=document.querySelector('#instructions'),d=document.querySelector('#project');return {height:n.getBoundingClientRect().height,width:d.getBoundingClientRect().width,resize:getComputedStyle(n).resize,max:n.maxLength,value:n.value,viewport:innerHeight}")
                assert result["height"]>=min(460,result["viewport"]*.48)-1,result
                assert result["resize"]=="vertical" and result["max"]==8000 and result["value"]=="Existing private fixture instructions",result
                assert m.js("return ['#prompt-textarea','#unrelated','#description'].every(s=>!document.querySelector(s).classList.contains('gc-project-instructions-editor'))")
                assert m.js("return document.querySelector('#save').getBoundingClientRect().width>0 && document.querySelector('#cancel').getBoundingClientRect().width>0 && window.saved===0")
                print("PASS expanded project editor, native resize, original value/limit and unrelated fields preserved",flush=True)
                counter=".gc-project-character-counter"
                assert m.js("return document.querySelectorAll('.gc-project-character-counter').length")==1
                assert m.js("return document.querySelector('.gc-project-character-counter').textContent.includes('37 / 8,000 characters')") or m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent===document.querySelector('#instructions').value.length+' / 8,000 characters'")
                assert m.js("return document.querySelector('#instructions').getAttribute('aria-describedby').split(' ').includes(document.querySelector('.gc-project-character-counter').id)")
                # Use only synthetic text; exercise the input event and native length cap.
                for count,state in [(7199,"normal"),(7200,"near"),(7999,"near"),(8000,"full"),(8001,"over")]:
                    m.js("const n=document.querySelector('#instructions');n.value='x'.repeat("+str(count)+");n.dispatchEvent(new Event('input',{bubbles:true}));")
                    assert m.js("return document.querySelector('.gc-project-character-counter').dataset.state")==state
                    assert m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent")==f"{count:,} / 8,000 characters"
                m.js("const n=document.querySelector('#instructions');n.value='😀';n.dispatchEvent(new Event('input',{bubbles:true}));")
                assert m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent")=="2 / 8,000 characters"
                m.js("const n=document.querySelector('#instructions');n.value='Existing private fixture instructions';n.dispatchEvent(new Event('input',{bubbles:true}));n.maxLength=4000;")
                until(lambda:m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent.endsWith('/ 4,000 characters')"))
                m.js("document.querySelector('#instructions').maxLength=8000")
                until(lambda:m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent.endsWith('/ 8,000 characters')"))
                print("PASS live count, near/full/over warnings, Unicode and native lower limit",flush=True)

                m.call("WebDriver:ElementSendKeys",id=m.find("#instructions"),text=" more text")
                assert m.js("return document.querySelector('#instructions').value.endsWith('more text') && window.saved===0")
                assert m.js("return document.querySelector('.gc-project-character-counter').firstChild.textContent===document.querySelector('#instructions').value.length+' / 8,000 characters'")
                m.click(m.find("#cancel"))
                until(lambda:m.js("return !document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')"))
                m.click(m.find("#open-project"))
                until(lambda:m.js("return document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')"))
                m.click(m.find("#save"))
                assert m.js("return window.saved===1")
                until(lambda:m.js("return !document.querySelector('.gc-project-character-counter')"))
                assert m.js("return !document.querySelector('#instructions').hasAttribute('aria-describedby')")
                print("PASS dynamically opened editor and native save/cancel remain functional",flush=True)
                m.click(m.shadow_find(active,".launcher"))
                m.click(m.shadow_find(active,'nav button[data-view="settings"]'))
                field=m.shadow_find(active,".body label:nth-of-type(3) input")
                assert m.call("WebDriver:IsElementSelected",id=field)["value"]
                m.click(field)
                m.call("WebDriver:Refresh")
                active=m.call("WebDriver:GetShadowRoot",id=until(lambda:m.find("#gc-enhancer-host")))["value"][SHADOW]
                m.click(m.find("#open-project"))
                assert m.js("return !document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')")
                assert m.js("return !document.querySelector('.gc-project-character-counter')")
                m.click(m.find("#cancel"))
                m.click(m.shadow_find(active,".launcher"))
                m.click(m.shadow_find(active,'nav button[data-view="settings"]'))
                field=m.shadow_find(active,".body label:nth-of-type(3) input")
                assert not m.call("WebDriver:IsElementSelected",id=field)["value"]
                m.click(field)
                m.click(m.shadow_find(active,"header button"))
                m.click(m.find("#open-project"))
                until(lambda:m.js("return document.querySelector('#instructions').classList.contains('gc-project-instructions-editor')"))
                assert m.js("return document.querySelectorAll('.gc-project-character-counter').length")==1
                print("PASS project editor preference persists and restores enhancement",flush=True)
                project_workflow_qualification(m,url)



                print("PASS candidate SHA256 "+hashlib.sha256(xpi.read_bytes()).hexdigest(),flush=True)
            finally:
                if m:
                    try:m.call("Marionette:Quit",flags=["eAttemptQuit"])
                    except Exception:pass
                    m.close()
                try:proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.terminate()
                    try:proc.wait(timeout=10)
                    except subprocess.TimeoutExpired:proc.kill();proc.wait()
                # Flatpak launcher exit can precede final Gecko profile writes.
                deadline=time.monotonic()+8
                while (profile/".parentlock").exists() and time.monotonic()<deadline:
                    time.sleep(.2)
                time.sleep(.5)
                proxy.shutdown();proxy.server_close()
                server.shutdown();server.server_close()
if __name__=="__main__": main()
