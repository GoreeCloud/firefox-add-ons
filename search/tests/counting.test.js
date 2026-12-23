import assert from "node:assert/strict";
import test from "node:test";
import { AT_ONCE, dayOf, daysBetween, due, MOST, note } from "../src/counting.js";

test("days are those of the person", () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(daysBetween("2026-02-27", "2026-03-02"), 3);
});

test("three different days make a website due, once a day", () => {
  let days = {};
  for (const day of ["2026-12-01", "2026-12-01", "2026-12-09"]) days = note(days, "a.org", day);
  assert.deepEqual(due(days, {}, "2026-12-09"), []);
  days = note(days, "a.org", "2026-12-20");
  assert.deepEqual(due(days, {}, "2026-12-20"), ["a.org"]);
  assert.deepEqual(due(days, { "a.org": "2026-12-20" }, "2026-12-20"), []);
  assert.deepEqual(due(days, { "a.org": "2026-12-20" }, "2026-12-21"), ["a.org"]);
  assert.deepEqual(due(days, {}, "2026-12-31"), []);
});

test("old days are forgotten, and there is a limit", () => {
  let days = note({ "old.org": ["2026-11-01"], "a.org": ["2026-11-01", "2026-11-30"] }, "a.org", "2026-12-01");
  assert.deepEqual(days, { "a.org": ["2026-11-30", "2026-12-01"] });
  days = {};
  for (let number = 0; number < MOST + 3; number++) days = note(days, `n${number}.org`, "2026-12-01");
  assert.equal(Object.keys(days).length, MOST);
  assert.ok(!("n0.org" in days) && `n${MOST + 2}.org` in days);
  const often = Object.fromEntries(Object.keys(days).map((name) =>
    [name, ["2026-11-29", "2026-11-30", "2026-12-01"]]));
  const first = due(often, {}, "2026-12-01");
  assert.equal(first.length, AT_ONCE);
  assert.equal(first[0], `n${MOST + 2}.org`);
});

test("the history can be counted day by day", () => {
  let days = {};
  for (const day of ["2026-12-01", "2026-12-02", "2026-12-03"]) days = note(days, "a.org", day, "2026-12-20");
  assert.deepEqual(due(days, {}, "2026-12-20"), ["a.org"]);
});
