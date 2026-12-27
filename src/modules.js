// Where the Go modules named kigumi.sadman.xyz/... are. go get asks the
// address a module is named after, with ?go-get=1, and reads a meta tag:
// https://go.dev/ref/mod#vcs-find
const host = "kigumi.sadman.xyz";
export const repositories = {
  kigumi: "https://github.com/kigumi-platform/kigumi",
  "kigumi-plugins": "https://github.com/kigumi-platform/kigumi-plugins",
};

// moduleRoot is the repository a path is in, or undefined. Every package and
// every module inside a repository gets the repository's answer.
export function moduleRoot(pathname) {
  const root = pathname.split("/")[1];
  return Object.hasOwn(repositories, root) ? root : undefined;
}

export function answer(request, url, root) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed\n", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const repository = repositories[root];
  if (url.searchParams.get("go-get") === "1") {
    const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="go-import" content="${host}/${root} git ${repository}">
<title>${host}/${root}</title>
</head>
<body><a href="${repository}">${repository}</a></body>
</html>
`;
    return new Response(page, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  // git clone https://kigumi.sadman.xyz/kigumi
  if (url.pathname === `/${root}/info/refs`) {
    return Response.redirect(`${repository}.git/info/refs${url.search}`, 302);
  }
  return Response.redirect(repository, 302);
}
