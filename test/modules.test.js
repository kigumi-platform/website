import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import worker from "../src/worker.js";
import { repositories } from "../src/modules.js";

const env = { ASSETS: { fetch: () => new Response("a file") } };
const get = (path, init) => worker.fetch(new Request(`https://kigumi.sadman.xyz${path}`, init), env);

test("go get finds the repository from any path in it", async () => {
  for (const [path, root] of [
    ["/kigumi", "kigumi"],
    ["/kigumi/spec", "kigumi"],
    ["/kigumi/cmd/kigumi", "kigumi"],
    ["/kigumi-plugins/sdk/go", "kigumi-plugins"],
    ["/kigumi-plugins/sdk/go/store/storetest", "kigumi-plugins"],
  ]) {
    const response = await get(`${path}?go-get=1`);
    assert.equal(response.status, 200, path);
    const tags = (await response.text()).match(/<meta name="go-import"[^>]*>/g);
    assert.deepEqual(tags, [`<meta name="go-import" content="kigumi.sadman.xyz/${root} git ${repositories[root]}">`], path);
  }
});

test("a browser and git clone go to GitHub", async () => {
  const browser = await get("/kigumi/spec");
  assert.equal(browser.status, 302);
  assert.equal(browser.headers.get("Location"), repositories.kigumi);
  const clone = await get("/kigumi/info/refs?service=git-upload-pack");
  assert.equal(clone.headers.get("Location"), `${repositories.kigumi}.git/info/refs?service=git-upload-pack`);
});

test("other addresses are files", async () => {
  for (const path of ["/", "/docs/", "/kigumis", "/constructor", "/?go-get=1"]) {
    assert.equal(await (await get(path)).text(), "a file", path);
  }
  assert.equal((await get("/kigumi", { method: "POST" })).status, 405);
});

test("the worker runs for every repository", () => {
  const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  for (const root of Object.keys(repositories)) {
    assert.ok(config.includes(`"/${root}", "/${root}/*"`), `run_worker_first lacks ${root}`);
  }
});
