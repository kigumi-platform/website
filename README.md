# kigumi's website

The site at https://kigumi.sadman.xyz. It runs on Cloudflare Workers.

| Path | What is there |
|---|---|
| `public/` | The start page, its images and fonts |
| `docs/` | How the docs look. Their text is in the `kigumi` and `kigumi-plugins` repositories |
| `tools/build.sh` | Builds everything into `dist/`, which is what gets served |
| `tools/docs.py` | Joins the docs of both repositories under one menu |
| `tools/page.mjs` | Writes the drawing and the sample config into the start page |
| `src/modules.js` | Where each Go module is, for `go get` |
| `test/` | Unit tests, and `go-get.sh`, which has Go fetch modules through the site |

## Work on it

You need Node.js 22.19 or later, Python 3.10 or later and Go, with `kigumi` and `kigumi-plugins` checked out next to this repository.

```sh
npm ci
npm run build   # into dist/; again after each change
npm start       # http://127.0.0.1:8787
npm test
npm run go-get  # must print "go-get: ok"
```

The docs pages are built from the checkouts as they are, so you can see a change to the docs before it is committed. `KIGUMI_DIR` and `KIGUMI_PLUGINS_DIR` name other folders. The build stops at a dead link, and at a menu section that has no place in the joint menu (`TABS` in `tools/docs.py`).

## Put it online

GitHub does this after the tests pass on `main`, and once a day for changes to the docs. To do it at once, such as after a release of kigumi, run the CI workflow on `main` from the Actions tab.

The environment `production` on GitHub has what it needs:

- **`CLOUDFLARE_API_TOKEN`,** a secret: a Cloudflare API token with Workers Scripts: Edit for the account, and Workers Routes: Edit for the domain.
- **`CLOUDFLARE_ACCOUNT_ID`,** a variable: the account's ID.

From your own computer, `npx wrangler deploy` after a build does the same.

## Go modules

kigumi's Go modules are named after this site, such as `kigumi.sadman.xyz/kigumi/spec`. For such a name, Go asks `https://kigumi.sadman.xyz/kigumi/spec?go-get=1` which repository to read. A browser that opens the address goes to the repository.

To add a repository, add it to `src/modules.js` and to `run_worker_first` in `wrangler.jsonc`. A test fails when one is missing.

## License

[Apache License 2.0](LICENSE)
