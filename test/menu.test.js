// The docs' menu, which tools/docs.py makes from both repositories'.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Each tab, with what is right under it: groups and pages.
function tabs() {
  const out = [];
  for (const line of readFileSync("build/mkdocs.yml", "utf8").split("\nnav:\n")[1].split("\n")) {
    const tab = line.match(/^- (.*):$/);
    const entry = line.match(/^ {2}- (.*?):( .*)?$/);
    if (tab) out.push({ name: tab[1], groups: [], pages: [] });
    if (entry) out.at(-1)[entry[2] ? "pages" : "groups"].push(entry[1]);
  }
  return out;
}

test("no group has the name of its tab", () => {
  assert.ok(tabs().length > 4);
  for (const { name, groups } of tabs()) assert.ok(!groups.includes(name), `${name}: see FLAT in tools/docs.py`);
});

test("a tab has groups or pages, not both", () => {
  for (const { name, groups, pages } of tabs()) {
    assert.ok(!groups.length || !pages.length, `${name} has ${pages.join(", ")} in no group: see LOOSE in tools/docs.py`);
  }
});
