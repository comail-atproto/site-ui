import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

for (const [page, expected] of [
  ["source/index.html", "https://github.com/comail-atproto/site-ui"],
  ["override/index.html", "https://github.com/comail-atproto/inbox"],
]) {
  test(`the built ${page} uses the expected Source link`, () => {
    const html = readFileSync(new URL(`./fixture/dist/${page}`, import.meta.url), "utf8");
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>\s*Source\s*<\/a>/g)];
    assert.deepEqual(links.map((link) => link[1]), [expected]);
  });
}
