import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const resolve = createRequire(new URL("../packages/ui/package.json", import.meta.url)).resolve;

test("consumers can still import the published API types", () => {
  const api = readFileSync(resolve("@comail-atproto/site-ui/lib/api.ts"), "utf8");
  const exports = [...api.matchAll(/^export (?:interface|type) (\w+)/gm)].map((match) => match[1]);
  const expected = [
    "AccountDeletionStatusResponse",
    "DomainsListResponse",
    "RuleCondSpec",
    "RuleRow",
    "RuleSpec",
    "RulesResponse",
    "EnrollResumeState",
    "EnrollResumeResponse",
    "AppPasswordRow",
    "AppPasswordsResponse",
    "CreateAppPasswordRequest",
    "CreateAppPasswordResponse",
    "RegenerateResponse",
  ];
  assert.deepEqual(expected.filter((name) => !exports.includes(name)), []);
});

test("the global styles keep the compact layout at 520px and below", () => {
  const css = readFileSync(resolve("@comail-atproto/site-ui/styles/globals.css"), "utf8");
  const mobileStyles = [...css.matchAll(/@media\s*\(max-width:\s*520px\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)]
    .map((match) => match[1]).join("\n");
  assert.match(mobileStyles, /\.page\s*\{[^}]*padding:\s*2rem 1\.5rem 2rem/);
  assert.match(mobileStyles, /\.lede\s*\{[^}]*font-size:\s*var\(--t-m\)/);
  assert.match(mobileStyles, /\.section\s*\{[^}]*margin-top:\s*1\.25rem;[^}]*padding-top:\s*0\.75rem/);
});
