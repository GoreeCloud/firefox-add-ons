/* Counts websites on this device, and sends the names of those that are opened often. */
import { dayOf, due, note } from "./counting.js";
import { siteName } from "./names.js";

const EMPTY = { server: "", days: {}, sent: {}, status: "", reported: "", tried: 0 };
const PATIENCE = 60 * 60 * 1000;  // After an attempt, whatever came of it.
let queue = Promise.resolve();

/** Do one thing after the other, so that no visit is lost. */
function inTurn(task) {
  const done = queue.then(task);
  queue = done.catch(() => {});
  return done;
}

async function send(server, names) {
  let reply;
  try {
    reply = await fetch(`${server}automatic/visited`, {
      method: "POST", credentials: "include", redirect: "manual", cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: { "X-Search-Add-On": "add-on", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ names: names.join(" ") }).toString(),
    });
  } catch {
    return "unreachable";
  }
  if (reply.type === "opaqueredirect" || reply.status === 401) return "signed-out";
  return { 204: "ok", 403: "refused", 404: "missing", 409: "off" }[reply.status] ?? "unreachable";
}

/** Send what is due. Also says once a day that this add-on counts, even without names.
 * Search signs people out after a while, so the best moment is right after they opened it. */
async function report(now = false, atSearch = false) {
  const known = await browser.storage.local.get(EMPTY);
  const today = dayOf(new Date());
  const names = due(known.days, known.sent, today);
  if (!known.server || (!now && ((!names.length && known.reported === today)
      || (Date.now() - known.tried < PATIENCE && !(atSearch && known.status !== "ok"))))) return known.status;
  const status = await send(known.server, names);
  const news = { status, tried: Date.now() };
  if (status === "ok") {
    news.reported = today;
    news.sent = Object.fromEntries([...Object.entries(known.sent), ...names.map((name) => [name, today])]
      .filter(([name]) => name in known.days));
  }
  await browser.storage.local.set(news);
  return status;
}

async function visited(address) {
  const { server, days } = await browser.storage.local.get(EMPTY);
  if (!server) return;
  const host = new URL(address).hostname, own = new URL(server).hostname;
  const name = siteName(host, own);
  if (name) await browser.storage.local.set({ days: note(days, name, dayOf(new Date())) });
  await report(false, host === own);
}

/** Count the last 30 days of the history. Only possible on a computer, and only when asked. */
async function readHistory() {
  const { server, days } = await browser.storage.local.get(EMPTY);
  if (!server) return;
  const own = new URL(server).hostname, today = dayOf(new Date());
  let counted = days;
  for (let back = 29; back >= 0; back--) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - back);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const pages = await browser.history.search(
      { text: "", startTime: start, endTime: end, maxResults: 5000 });
    const names = new Set(pages.filter((page) => /^https?:/.test(page.url))
      .map((page) => siteName(new URL(page.url).hostname, own)));
    for (const name of names) if (name) counted = note(counted, name, dayOf(start), today);
  }
  await browser.storage.local.set({ days: counted });
}

browser.webNavigation.onCompleted.addListener(({ frameId, url }) => {
  if (frameId === 0) inTurn(() => visited(url));
}, { url: [{ schemes: ["http", "https"] }] });

browser.runtime.onMessage.addListener((message) => {
  if (message === "report") return inTurn(() => report(true));
  if (message === "history") return inTurn(readHistory).then(() => inTurn(() => report(true)));
  if (message === "forget") return inTurn(() => browser.storage.local.set({ days: {}, sent: {} }));
  return undefined;
});

browser.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") browser.runtime.openOptionsPage();
});
