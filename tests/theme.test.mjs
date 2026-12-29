import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

const script = 'import { themeName } from "./packages/ui/src/theme/index.ts"; process.stdout.write(themeName);';
const cwd = new URL("../", import.meta.url);

test("the package uses the default theme when no theme is selected", () => {
  const env = { ...process.env };
  delete env.PUBLIC_COMAIL_THEME;
  assert.equal(execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd, env, encoding: "utf8" }), "default");
});

test("an application can still select the Halloween theme", () => {
  const env = { ...process.env, PUBLIC_COMAIL_THEME: "halloween" };
  assert.equal(execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd, env, encoding: "utf8" }), "halloween");
});

test("an application can select the winter mxmas theme", () => {
  const env = { ...process.env, PUBLIC_COMAIL_THEME: "mxmas" };
  assert.equal(execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd, env, encoding: "utf8" }), "mxmas");
});

// WCAG 2 relative luminance for a #rrggbb color.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("small grey text is readable in every theme", async () => {
  const { resolveTheme, themeNames } = await import("../packages/ui/src/theme/index.ts");
  for (const name of themeNames) {
    const { brand, semantic, docs } = resolveTheme(name).colors;
    for (const [label, text, background] of [
      ["semantic.muted on brand.background", semantic.muted, brand.background],
      ["semantic.muted on semantic.surface", semantic.muted, semantic.surface],
      ["docs.light.gray3 on docs.light.bg", docs.light.gray3, docs.light.bg],
      ["docs.dark.gray3 on docs.dark.bg", docs.dark.gray3, docs.dark.bg],
    ]) {
      const ratio = contrast(text, background);
      assert.ok(ratio >= 4.5, `${name}: ${label} is ${ratio.toFixed(2)}:1, below 4.5:1`);
    }
  }
});
