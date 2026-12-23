import assert from "node:assert/strict";
import test from "node:test";
import { owner, siteName } from "../src/names.js";

const OWN = "search.example.net";

// The same cases as tests/test_automatic.py in GoreeCloud Search.
test("ordinary websites", () => {
  for (const [host, name = host] of [["www.example.org", "example.org"], ["Example.ORG", "example.org"],
    ["news.example.co.uk"], ["essex.ac.uk"], ["mailer.example.org"], ["example.id"],
    ["docs.python.org"], ["kitchen.example.org"]]) assert.equal(siteName(host, OWN), name, host);
});

test("what is left out", () => {
  for (const host of ["chase.com", "secure.chase.com", "smalltownbank.example.org", "x.bank",
    "mychart.example.org", "patients.example.org", "northhealth.example.org", "st-mary-hospital.example",
    "mail.example.org", "webmail.example.org", "login.example.org", "accounts.example.org",
    "my.example.org", "shop.example.org", "a.store", "amazon.com", "www.amazon.co.uk",
    "smile.amazon.de", "pornhub.com", "a.xxx", "sex.example.org", "m.youtube.com",
    "en.wikipedia.org", "x.com", "google.com", "news.google.com", "dating.example.org",
    "example.net", "drive.example.net", "search.example.net", "localhost", "10.0.0.1",
    "router.lan", "nas.local", "", "a b.org", "user@example.org", "example.org/path",
    "example.org:8443", "-", "[::1]"]) assert.equal(siteName(host, OWN), null, host);
});

test("the owner of a name", () => {
  assert.equal(owner("a.b.example.org"), "example.org");
  assert.equal(owner("a.example.com.au"), "example.com.au");
  assert.equal(siteName("example.co.uk", "search.mine.co.uk"), "example.co.uk");
  assert.equal(siteName("www.mine.co.uk", "search.mine.co.uk"), null);
});
