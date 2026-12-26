import { NEEDED } from "./counting.js";

const at = (id) => document.getElementById(id);
const STATUS = {
  "ok": "Connected. Search now learns from this device.",
  "off": "Connected, but Search has this turned off. Open Search, choose \u201cMy websites\u201d and turn it on there.",
  "signed-out": "Please open Search in this browser and sign in. The rest happens by itself.",
  "later": "Connected. New names are sent the next time you open Search.",
  "refused": "Search refuses this account.",
  "missing": "This Search is too old, or this account may not keep websites.",
  "unreachable": "Search did not answer. Check the address and your connection.",
};

/** Read an address as people type it. Only https is accepted. */
function read(typed) {
  const address = typed.trim();
  const url = new URL(address.includes("://") ? address : `https://${address}`);
  if (url.protocol !== "https:" || !url.hostname.includes(".")) throw new TypeError("address");
  return `${url.origin}/`;
}

function say(text, bad = false) {
  at("status").textContent = text;
  at("status").classList.toggle("bad", bad);
}

async function show() {
  const { server = "", days = {}, status: last = "", reported = "" } = await browser.storage.local.get();
  // Being signed out is ordinary after a while, once it has worked.
  const status = last === "signed-out" && reported ? "later" : last;
  if (server) at("server").value = server;
  if (status) say(STATUS[status], !["ok", "later"].includes(status));
  at("more").hidden = !server;
  const names = Object.entries(days).sort(([first], [second]) => first.localeCompare(second));
  const often = names.filter(([, known]) => known.length >= NEEDED).length;
  at("count").textContent = names.length
    ? `${names.length} counted, ${often} of them opened often.` : "Nothing is counted yet.";
  at("names").replaceChildren(...names.map(([name, known]) => {
    const entry = document.createElement("li");
    entry.textContent = `${name}, ${known.length} of ${NEEDED} days`;
    return entry;
  }));
  const { os } = await browser.runtime.getPlatformInfo();
  at("history").hidden = os === "android";  // Firefox for Android gives no history.
}

at("connect").addEventListener("submit", async (event) => {
  event.preventDefault();
  let server;
  try {
    server = read(at("server").value);
  } catch {
    say("Enter an address like search.example.org.", true);
    return;
  }
  // Firefox only asks while it still sees the press of the button.
  const allowed = await browser.permissions.request(
    { origins: [`https://${new URL(server).hostname}/*`] });
  if (!allowed) {
    say("Without this permission, the add-on cannot reach your Search.", true);
    return;
  }
  const known = await browser.storage.local.get({ server: "" });
  // Another Search has heard nothing yet.
  await browser.storage.local.set(known.server === server ? { server } : { server, sent: {}, reported: "" });
  await browser.runtime.sendMessage("report");
  await show();
});

at("history").addEventListener("click", async () => {
  if (await browser.permissions.request({ permissions: ["history"] })) {
    at("count").textContent = "Reading\u2026";
    await browser.runtime.sendMessage("history");
    await browser.permissions.remove({ permissions: ["history"] });  // Needed only once.
  }
  await show();
});

at("forget").addEventListener("click", async () => {
  await browser.runtime.sendMessage("forget");
  await show();
});

show();
