// The changelogs of both repositories are one page: each version once, the
// newest first, whatever each repository has.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

const join = (core, plugins) => execFileSync(".venv/bin/python", ["-c",
  "import sys; sys.path.insert(0, 'tools'); import docs; print(docs.joint_changelog({'kigumi core': sys.argv[1], 'Plugins': sys.argv[2]}))",
  core, plugins], { encoding: "utf8" });

test("versions of both changelogs", () => {
  const page = join(
    "# Changelog\n\n## v0.1.0 - 2027-01-03\n\n### Added\n\n- Core.\n\n## v0.1.0-alpha.10 - 2027-01-02\n\n### Fixed\n\n- Ten.\n",
    "# Changelog\n\n## v0.1.0-beta.1 - 2027-01-02\n\n### Added\n\n- Only plugins.\n\n## v0.1.0-alpha.10 - 2027-01-03\n\n### Fixed\n\n- Ten too.\n\n## v0.1.0-alpha.9 - 2027-01-01\n\nNothing.\n");
  assert.deepEqual(page.match(/^## .*$/gm), ["## v0.1.0", "## v0.1.0-beta.1", "## v0.1.0-alpha.10", "## v0.1.0-alpha.9"]);
  assert.match(page, /## v0\.1\.0-alpha\.10\n\nReleased on 3 January 2027\.\n\n### kigumi core\n\n\*\*Fixed\*\*\n\n- Ten\.\n\n### Plugins\n\n\*\*Fixed\*\*\n\n- Ten too\./);
});
