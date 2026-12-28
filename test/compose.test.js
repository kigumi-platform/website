import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { compose, signIns, sources, extraNames } from "../public/compose.js";

const html = readFileSync("public/index.html", "utf8");

test("the page offers every choice, and starts with the one it shows", () => {
  const values = (name) => [...html.matchAll(new RegExp(`name="${name}" value="(\\w+)"`, "g"))].map((m) => m[1]);
  assert.deepEqual(values("auth"), signIns);
  assert.deepEqual(values("from"), sources);
  assert.deepEqual(values("with"), extraNames);
  const checked = (name) => [...html.matchAll(new RegExp(`name="${name}" value="(\\w+)" checked`, "g"))].map((m) => m[1]);
  const shown = html.match(/<!-- yaml -->([\s\S]*?)<!-- \/yaml -->/)[1].replace(/&lt;/g, "<");
  assert.equal(shown, compose({ auth: checked("auth")[0], from: checked("from")[0], with: checked("with") }), "run node tools/page.mjs");
});

// Needs kigumi and the plugins built: make build in both repositories. CI never skips it.
const kigumi = resolve(process.env.KIGUMI_DIR ?? "../kigumi", "bin/kigumi");
const plugins = resolve(process.env.KIGUMI_PLUGINS_DIR ?? "../kigumi-plugins");
const built = existsSync(kigumi) && existsSync(join(plugins, "catalog/bin/plugin.yml"));
test("kigumi accepts every config the page can write", { skip: !process.env.CI && !built && "kigumi is not built" }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "compose-"));
  t.after(() => rmSync(dir, { recursive: true }));
  // Each plugin where it was built, next to the manifest kigumi checks its config with.
  const local = (yaml) => yaml.replace(/run: bin\/(\S+)/g, (_, name) => `run: ${plugins}/${name}/bin/${name}`);
  const choices = signIns.flatMap((auth) => sources.flatMap((from) =>
    Array.from({ length: 2 ** extraNames.length }, (_, bits) => ({ auth, from, with: extraNames.filter((_, i) => bits & (1 << i)) }))));
  assert.equal(choices.length, signIns.length * sources.length * 2 ** extraNames.length);
  let next = 0;
  const work = async () => {
    while (next < choices.length) {
      const n = next++;
      const file = join(dir, `${n}.yml`);
      writeFileSync(file, local(compose(choices[n])));
      await promisify(execFile)(kigumi, ["validate", "-c", file]).catch((err) => assert.fail(`${JSON.stringify(choices[n])}: ${err.stderr || err.message}`));
    }
  };
  // Half the processors: each check starts the plugins' programs.
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, work));
});
