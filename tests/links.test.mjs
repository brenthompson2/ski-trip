// Run with: node --test tests/links.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeUrl, domainOf, matchesLink, groupNames, canonicalGroup, groupLinks } from "../js/lib/links.js";

test("only http and https links become hrefs", () => {
  assert.equal(safeUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(safeUrl("http://example.com"), "http://example.com/");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("ftp://example.com"), "");
  assert.equal(safeUrl("not a url"), "");
});

test("the domain drops www. and is empty for unsafe links", () => {
  assert.equal(domainOf("https://www.niseko.jp/x"), "niseko.jp");
  assert.equal(domainOf("https://maps.example.com"), "maps.example.com");
  assert.equal(domainOf("javascript:alert(1)"), "");
});

test("a link matches on its name, description or domain, ignoring case and spaces", () => {
  const link = { name: "Ski map", description: "lifts and runs", url: "https://www.niseko.jp" };
  assert.equal(matchesLink(link, ""), true);
  assert.equal(matchesLink(link, "  MAP "), true);
  assert.equal(matchesLink(link, "lifts"), true);
  assert.equal(matchesLink(link, "niseko"), true);
  assert.equal(matchesLink(link, "zzz"), false);
  assert.equal(matchesLink({ name: "Gear", url: "https://a.com" }, "lifts"), false);
});

test("group names are distinct and sorted A to Z", () => {
  const links = [{ group: "Stays" }, { group: "Food" }, { group: "Stays" }];
  assert.deepEqual(groupNames(links), ["Food", "Stays"]);
});

test("a typed group reuses an existing spelling, and is tidied otherwise", () => {
  assert.equal(canonicalGroup(" food   trip ", ["Food Trip"]), "Food Trip");
  assert.equal(canonicalGroup("  Gear   list ", []), "Gear list");
});

test("grouped results drop groups with no matches", () => {
  const links = [
    { group: "Stays", name: "Hotel", url: "https://a.com" },
    { group: "Food", name: "Ramen", url: "https://b.com" },
  ];
  assert.deepEqual(groupLinks(links, "ramen"), [{ group: "Food", items: [links[1]] }]);
  assert.equal(groupLinks(links, "").length, 2);
});
