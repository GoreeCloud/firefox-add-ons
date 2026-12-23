/* Counting days. Nothing here touches the browser, so it can be tested alone. */
export const NEEDED = 3, WITHIN = 30, AGAIN = 1, MOST = 500, AT_ONCE = 50;

/** Today where the person is, as 2026-12-31. */
export function dayOf(moment) {
  const two = (number) => String(number).padStart(2, "0");
  return `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`;
}

export function daysBetween(earlier, later) {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / 86_400_000);
}

/** Note that a website was opened on a day, and forget what is too old or too much. */
export function note(days, name, day, today = day) {
  const kept = {};
  for (const [other, known] of Object.entries(days)) {
    const recent = known.filter((each) => daysBetween(each, today) < WITHIN);
    if (recent.length && other !== name) kept[other] = recent;
  }
  const own = (days[name] ?? []).filter((each) => daysBetween(each, today) < WITHIN);
  kept[name] = [...new Set([...own, day])].sort().slice(-NEEDED);
  const names = Object.keys(kept);  // The latest one comes last.
  for (const old of names.slice(0, Math.max(0, names.length - MOST))) delete kept[old];
  return kept;
}

/** The names to send now, the latest first: opened on enough days, and not sent today.
 * Search adds only a few a day, so it has to hear of the others again. */
export function due(days, sent, today) {
  return Object.keys(days).filter((name) =>
    days[name].filter((day) => daysBetween(day, today) < WITHIN).length >= NEEDED
    && !(sent[name] && daysBetween(sent[name], today) < AGAIN)).reverse().slice(0, AT_ONCE);
}
