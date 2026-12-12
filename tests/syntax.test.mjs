// Run with: node --test tests/syntax.test.mjs
// The views, the store and the app import Firebase and Vue from the browser, so the tests cannot load them.
// This checks that every script in the app at least parses, so a stray character in a view fails the suite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function scripts(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return scripts(path);
    return name.endsWith(".js") ? [path] : [];
  });
}

test("every app script parses", () => {
  const files = [...scripts(join(root, "js")), ...scripts(join(root, "views"))];
  assert.ok(files.length > 20, "expected to find the app's scripts");
  const failures = [];
  for (const file of files) {
    try {
      execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    } catch (err) {
      failures.push(file.replace(root + "/", "") + ": " + String(err.stderr).split("\n").slice(0, 3).join(" "));
    }
  }
  assert.deepEqual(failures, []);
});
