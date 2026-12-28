// Prints the release the site is about, such as v0.1.0: the newest one that
// kigumi and kigumi-plugins both have, so the docs only show what people can
// install. As with go install ...@latest, a version such as v0.2.0-beta.1
// only counts while there is no v0.1.0 or later.
import { fileURLToPath } from "node:url";

const VERSION = /^v(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

// Versions in order, as semver.org has it.
export function compare(a, b) {
  const [x, y] = [a, b].map((v) => VERSION.exec(v));
  for (const i of [1, 2, 3]) if (x[i] !== y[i]) return x[i] - y[i];
  if (!x[4] || !y[4]) return !x[4] - !y[4];
  const [p, q] = [x[4].split("."), y[4].split(".")];
  for (let i = 0; i < Math.min(p.length, q.length); i++) {
    if (p[i] === q[i]) continue;
    const [m, n] = [p[i], q[i]].map((s) => /^\d+$/.test(s));
    if (m && n) return p[i] - q[i];
    if (m !== n) return m ? -1 : 1;
    return p[i] < q[i] ? -1 : 1;
  }
  return p.length - q.length;
}

// newest is the release to show, given each repository's; undefined when they
// share none.
export function newest(...repositories) {
  const [first, ...others] = repositories.map((releases) => releases.filter((r) => !r.draft && VERSION.test(r.tag_name)).map((r) => r.tag_name));
  const shared = first.filter((v) => others.every((o) => o.includes(v))).sort(compare);
  return shared.filter((v) => !v.includes("-")).at(-1) ?? shared.at(-1);
}

async function releases(repository) {
  const headers = { Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/kigumi-platform/${repository}/releases?per_page=100`, { headers });
  if (!res.ok) throw new Error(`the releases of ${repository}: HTTP ${res.status}`);
  return res.json();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = newest(...(await Promise.all(["kigumi", "kigumi-plugins"].map(releases))));
  if (!version) throw new Error("kigumi and kigumi-plugins have no release in common");
  console.log(version);
}
