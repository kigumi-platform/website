import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

const root = resolve(import.meta.dirname, "..");
const core = resolve(process.env.KIGUMI_DIR ?? join(root, "../kigumi"), "docs/logo.svg");
const plugins = resolve(process.env.KIGUMI_PLUGINS_DIR ?? join(root, "../kigumi-plugins"), "ui-shell/web/logo.svg");

test("kigumi, its plugins and this site have one logo", { skip: !process.env.CI && !(existsSync(core) && existsSync(plugins)) && "the code repositories are not checked out" }, () => {
  const ours = readFileSync(join(root, "public/favicon.svg"), "utf8");
  for (const file of [core, plugins]) assert.equal(readFileSync(file, "utf8"), ours, file);
});
