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
