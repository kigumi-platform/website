import assert from "node:assert/strict";
import test from "node:test";
import { compare, newest } from "../tools/release.js";

const list = (...tags) => tags.map((tag_name) => ({ tag_name, draft: false }));

test("versions are in the order of semver.org", () => {
  const order = ["v0.1.0-alpha", "v0.1.0-alpha.2", "v0.1.0-alpha.10", "v0.1.0-alpha.beta", "v0.1.0-beta.1", "v0.1.0-rc.1", "v0.1.0", "v0.1.1", "v0.2.0-alpha.1", "v0.2.0", "v0.10.0", "v1.0.0"];
  assert.deepEqual([...order].reverse().sort(compare), order);
});

test("the site is about the newest release both repositories have", () => {
  // Between kigumi's release and the plugins'.
  assert.equal(newest(list("v0.1.0-alpha.4", "v0.1.0-alpha.3"), list("v0.1.0-alpha.3", "v0.1.0-alpha.2")), "v0.1.0-alpha.3");
  assert.equal(newest(list("v0.1.0-alpha.9", "v0.1.0-alpha.10"), list("v0.1.0-alpha.10", "v0.1.0-alpha.9")), "v0.1.0-alpha.10");
});

test("a stable release wins over a newer one to try", () => {
  const both = list("v0.2.0-beta.1", "v0.1.0", "v0.1.1", "v0.1.0-rc.1");
  assert.equal(newest(both, both), "v0.1.1");
});

test("drafts and other tags don't count", () => {
  const both = [{ tag_name: "v0.3.0", draft: true }, ...list("nightly", "v0.2.0")];
  assert.equal(newest(both, both), "v0.2.0");
  assert.equal(newest(list("v0.1.0"), list("v0.2.0")), undefined);
});
