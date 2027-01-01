// The API pages in dist/, which npm run build makes: one for each OpenAPI
// file, with all its endpoints, and a menu that doesn't repeat itself.
import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";

const docs = "dist/docs";
const files = globSync(`${docs}/api/**/*.openapi.json`);
const page = (file) => readFileSync(join(file.replace(".openapi.json", ""), "index.html"), "utf8");
const methods = ["get", "post", "put", "patch", "delete", "head", "options"];

test("each OpenAPI file has a page with its endpoints", () => {
  const kigumi = process.env.KIGUMI_DIR ?? "../kigumi";
  const plugins = process.env.KIGUMI_PLUGINS_DIR ?? "../kigumi-plugins";
  const sources = [...globSync(`${kigumi}/spec/{*,capabilities/*}/openapi.yml`), ...globSync(`${plugins}/*/openapi.yml`)];
  assert.ok(sources.length > 50, `${sources.length} OpenAPI files`);
  assert.equal(files.length, sources.length);
  for (const file of files) {
    const html = page(file);
    const { paths } = JSON.parse(readFileSync(file, "utf8"));
    for (const [path, item] of Object.entries(paths)) {
      for (const method of methods.filter((m) => m in item)) {
        assert.ok(html.includes(`<code>${method.toUpperCase()} ${path}</code>`), `${file}: ${method} ${path}`);
      }
    }
    assert.ok(html.includes(`data-openapi="${file.split("/").at(-1)}"`), file);
  }
});

test("the overview leads to every API", () => {
  const html = readFileSync(`${docs}/api/index.html`, "utf8");
  for (const file of files) {
    const address = file.replace(`${docs}/api/`, "").replace(".openapi.json", "/");
    assert.ok(html.includes(`href="${address}"`), address);
  }
});

test("a plugin's page and its API lead to each other", () => {
  for (const file of files.filter((f) => dirname(f).endsWith("plugins"))) {
    const name = file.split("/").at(-1).replace(".openapi.json", "");
    assert.ok(page(file).includes(`href="../../../plugins/${name}/"`), name);
    assert.ok(readFileSync(`${docs}/plugins/${name}/index.html`, "utf8").includes(`api/plugins/${name}/"`), name);
  }
});

test("the viewer is on this site", () => {
  assert.ok(existsSync(`${docs}/assets/scalar.js`));
});
