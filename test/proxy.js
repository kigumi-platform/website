// Sends requests for http://kigumi.sadman.xyz to the site running here, so go
// asks it instead of the real one. Usage: node test/proxy.js PORT SITE_PORT
import http from "node:http";

const [port, sitePort] = process.argv.slice(2).map(Number);
http
  .createServer((request, response) => {
    const url = new URL(request.url);
    if (url.hostname !== "kigumi.sadman.xyz") {
      response.writeHead(502).end();
      return;
    }
    http
      .get({ host: "127.0.0.1", port: sitePort, path: url.pathname + url.search }, (site) => {
        response.writeHead(site.statusCode, site.headers);
        site.pipe(response);
      })
      .on("error", () => response.writeHead(502).end());
  })
  .listen(port, "127.0.0.1");
