// Writes the kigumi.yml for the plugins someone picks on the start page.
// test/compose.test.js runs kigumi validate on every combination.
const run = (name) => `  - name: ${name}\n    run: bin/${name}\n`;

const signIn = {
  oidc: run("auth-oidc") + `    trustRoot: true
    config:
      issuer: https://sso.example.com/realms/acme
      clientId: kigumi
      clientSecretFile: /etc/kigumi/oidc-client-secret
`,
  basic: run("auth-basic") + `    trustRoot: true
`,
};
const source = {
  git: run("catalog-source-git") + `    config:
      url: https://git.example.com/platform/catalog.git
`,
  fs: run("catalog-source-fs") + `    config:
      path: /srv/catalog
`,
};
const extras = {
  workflows: run("workflows") + run("workflow-dagu") + `    config:
      url: https://dagu.example.com
      tokenFile: /etc/kigumi/dagu-token
`,
  argocd: run("deployments") + run("deployment-source-argocd") + `    config:
      secretsDir: /etc/kigumi/argocd
      servers:
        - id: prod
          url: https://argocd.example.com
          read: {source: token, token: {file: prod}}
      apps:
        - match: {kinds: [instance]}
          app: "{name}"
          projects: ["{spec.owner|name}"]
`,
  email: run("notifications") + run("notify-email") + `    config:
      from: kigumi <kigumi@example.com>
      smtp:
        host: smtp.example.com
        username: kigumi
        passwordFile: /etc/kigumi/smtp-password
`,
  apis: run("catalog-api-docs"),
  calendar: run("calendar"),
  scorecards: run("scorecards"),
  endOfLife: run("registry") + `    config:
      secretsDir: /etc/kigumi/registry
      registries:
        - id: harbor
          type: harbor
          host: harbor.example.com
          read: {source: token, token: {file: harbor-read, username: robot$kigumi}}
` + run("end-of-life"),
  security: run("scan-upload") + run("security"),
  audit: run("audit"),
};

// The kinds these plugins add, for the catalog to know them.
const kinds = { scorecards: "scorecards", endOfLife: "end-of-life", security: "security" };

export const signIns = Object.keys(signIn);
export const sources = Object.keys(source);
export const extraNames = Object.keys(extras);

export function compose({ auth, from, with: picked }) {
  const schemas = Object.keys(kinds).filter((n) => picked.includes(n)).map((n) => `/etc/kigumi/schemas/${kinds[n]}`);
  return `apiVersion: kigumi/v1

server:
  baseUrl: https://idp.example.com

auth:
  users: catalog
${picked.includes("audit") ? "\naudit:\n  sinks:\n    - plugin: audit\n" : ""}
plugins:
${run("ui-shell")}${signIn[auth]}${run("permission-rbac")}    trustRoot: true
    config:
      sources:
        - files: {dir: /etc/kigumi/policies}
${run("catalog")}    trustRoot: true
${schemas.length ? `    config:\n      extraKindSchemas: [${schemas.join(", ")}]\n` : ""}${source[from]}${extraNames.filter((n) => picked.includes(n)).map((n) => extras[n]).join("")}`;
}
