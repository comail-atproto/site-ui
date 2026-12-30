import assert from "node:assert/strict";
import test from "node:test";
import { resolveAssetOrigin } from "../packages/ui/src/lib/asset-origin.ts";

test("resolveAssetOrigin extracts a bare HTTPS origin and ignores invalid or non-HTTPS values", () => {
  assert.equal(resolveAssetOrigin("https://cdn.comail.at"), "https://cdn.comail.at");
  assert.equal(resolveAssetOrigin(" https://cdn.comail.at/public/ "), "https://cdn.comail.at");
  assert.equal(resolveAssetOrigin(undefined), undefined);
  assert.equal(resolveAssetOrigin(""), undefined);
  assert.equal(resolveAssetOrigin("http://cdn.comail.at"), undefined);
  assert.equal(resolveAssetOrigin("https://user:pass@cdn.comail.at"), undefined);
  assert.equal(resolveAssetOrigin("https://cdn.comail.at?x=1"), undefined);
  assert.equal(resolveAssetOrigin("https://cdn.comail.at#frag"), undefined);
});
