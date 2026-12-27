# kigumi's website

The site at https://kigumi.sadman.xyz. It runs on Cloudflare Workers.

| Path | What is there |
|---|---|
| `public/` | The pages, served as they are |
| `src/modules.js` | Where each Go module is, for `go get` |
| `test/` | Unit tests, and `go-get.sh`, which has Go fetch modules through the site |

## Work on it

You need Node.js 22.19 or later and Go.

```sh
npm ci
npm start       # http://127.0.0.1:8787
npm test
npm run go-get  # must print "go-get: ok"
```

## Go modules

kigumi's Go modules are named after this site, such as `kigumi.sadman.xyz/kigumi/spec`. For such a name, Go asks `https://kigumi.sadman.xyz/kigumi/spec?go-get=1` which repository to read. A browser that opens the address goes to the repository.

To add a repository, add it to `src/modules.js` and to `run_worker_first` in `wrangler.jsonc`. A test fails when one is missing.

## License

[Apache License 2.0](LICENSE)
