#!/usr/bin/env bash
# Runs the site here and has go get modules through it. The repositories are
# small samples made here; with REAL=1 they are GitHub's, as git may read them.
set -euo pipefail
cd "$(dirname "$0")/.."
site=${SITE_PORT:-18787} proxy=${PROXY_PORT:-18788}
tmp=$(mktemp -d)
pids=()
stop() {
	for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done
	wait 2>/dev/null || true
	chmod -R u+w "$tmp" && rm -rf "${tmp:?}"
}
trap stop EXIT

WRANGLER_SEND_METRICS=false node node_modules/wrangler/bin/wrangler.js dev --ip 127.0.0.1 --port "$site" >"$tmp/site.log" 2>&1 &
pids+=($!)
node test/proxy.js "$proxy" "$site" &
pids+=($!)
tries=0
until curl -fsS "http://127.0.0.1:$site/" >/dev/null 2>&1; do
	tries=$((tries + 1))
	[ "$tries" -lt 150 ] || { cat "$tmp/site.log" >&2; exit 1; }
	sleep 0.2
done

export GOMODCACHE=$tmp/mod GOFLAGS=-mod=mod GOWORK=off GOPROXY=direct GONOSUMDB='*' GOINSECURE=kigumi.sadman.xyz
export HTTP_PROXY=http://127.0.0.1:$proxy
unset HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy || true
mkdir "$tmp/app" && cd "$tmp/app" && go mod init example.com/app 2>/dev/null

if [ -n "${REAL:-}" ]; then
	for m in kigumi kigumi/spec kigumi-plugins/sdk/go kigumi-plugins/catalog; do
		go list -m "kigumi.sadman.xyz/$m@main"
	done
	echo "go-get: ok"
	exit 0
fi

# sample ROOT DIR...: a repository with a module in each DIR, tagged v0.1.0.
sample() {
	local root=$1 repo=$tmp/git/$1 d name
	shift
	git init -q -b main "$repo"
	for d in "$@"; do
		mkdir -p "$repo/$d"
		if [ "$d" = . ]; then name=$root; else name=$root/$d; fi
		printf 'module kigumi.sadman.xyz/%s\n\ngo 1.27\n' "$name" >"$repo/$d/go.mod"
		printf 'package sample\n\nconst Name = "%s"\n' "$root/$d" >"$repo/$d/sample.go"
	done
	git -C "$repo" add .
	git -C "$repo" -c user.name=Sample -c user.email=sample@example.com -c commit.gpgsign=false commit -q -m sample
	for d in "$@"; do
		if [ "$d" = . ]; then d=v0.1.0; else d=$d/v0.1.0; fi
		git -C "$repo" -c tag.gpgsign=false tag "$d"
	done
}
sample kigumi . spec
sample kigumi-plugins sdk/go
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=url.file://$tmp/git/.insteadOf GIT_CONFIG_VALUE_0=https://github.com/kigumi-platform/
for m in kigumi kigumi/spec kigumi-plugins/sdk/go; do
	go get "kigumi.sadman.xyz/$m@v0.1.0"
done
printf 'package main\n\nimport spec "kigumi.sadman.xyz/kigumi/spec"\n\nfunc main() { println(spec.Name) }\n' >main.go
go run . 2>&1 | grep -qx 'kigumi/spec'
echo "go-get: ok"
