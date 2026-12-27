import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// Every address of the site that its own pages name must be a file in dist/.
test("the start page's links work", { skip: !existsSync("dist") && "run npm run build first" }, () => {
  for (const page of ["index.html", "404.html"]) {
    const html = readFileSync(`dist/${page}`, "utf8");
    const paths = [...html.matchAll(/(?:href|src|srcset)="(\/[^"#]*)/g)].map((m) => m[1]);
    assert.ok(paths.length > 3, page);
    for (const p of paths) {
      const file = `dist${p.endsWith("/") ? `${p}index.html` : p}`;
      assert.ok(existsSync(file), `${page} links to ${p}, which does not exist`);
    }
  }
});
