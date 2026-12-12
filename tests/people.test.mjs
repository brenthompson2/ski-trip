// Run with: node --test tests/people.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { avatarStyle, initials } from "../js/lib/people.js";

test("a traveler's avatar colour is stable, so it does not change between visits", () => {
  assert.deepEqual(avatarStyle("u1"), avatarStyle("u1"));
  assert.match(avatarStyle("u1").background, /^hsl\(\d+ 70% 88%\)$/);
});

test("initials are the first letters of the first two words", () => {
  assert.equal(initials("Brendan Thompson"), "BT");
  assert.equal(initials("  sean  b  c "), "SB");
  assert.equal(initials("madonna"), "M");
  assert.equal(initials(""), "?");
  assert.equal(initials(undefined), "?");
});
