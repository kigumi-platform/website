"""The API pages of the docs, made from the OpenAPI files of both repositories.

Each file gets a page with what it is for, a table of its endpoints, and the
viewer the portal has (docs/assets/api.js), which shows the rest. The table is
what the docs' search finds, and what people without JavaScript read.
"""
import re
import sys

import yaml

SCALAR = "api-docs/web/scalar/standalone.js"  # in kigumi-plugins: the portal's own
METHODS = ["get", "post", "put", "patch", "delete", "head", "options"]
# The areas a contract can be of (x-kigumi-area), as docs/plugins/contracts.md has them.
AREAS = {
    "access": "Sign-in and access", "catalog": "Catalog", "delivery": "Workflows and delivery", "secrets": "Secrets",
    "docs": "Docs", "notifications": "Notifications and calendar", "ui": "User interface", "audit": "Audit",
}


def one_line(text):
    return re.sub(r"\s+", " ", text).strip().replace("|", "\\|")


class Api:
    """One OpenAPI file."""

    def __init__(self, repo, path, text):
        self.repo, self.path = repo, path
        self.doc = yaml.safe_load(text)
        self.info = self.doc["info"]
        parts = path.split("/")
        self.name = parts[-2]
        self.area = None
        if repo == "kigumi-plugins":
            self.group, self.page = "plugin", f"api/plugins/{self.name}.md"
            self.title = f"{self.name} API"
            base = re.search(r"`/api<mount>` *\(`(/api/[^`]+)`", one_line(self.info["description"]))
            if not base:
                sys.exit(f"docs: {path} doesn't say its address, such as `/api<mount>` (`/api/{self.name}` by default)")
            self.base = base[1]
        elif parts[1] == "capabilities":
            self.group, self.page = "capability", f"api/capabilities/{self.name}.md"
            self.title, self.area = self.name, self.doc.get("x-kigumi-area")
            if self.area not in AREAS:
                sys.exit(f"docs: {path} is of the area {self.area}, which tools/apis.py doesn't know")
            # People and scripts call it under another address than plugins.
            self.base = f"/api/_cap/{self.name}" if self.doc.get("x-kigumi-browser") else None
        elif self.name == "core":
            self.group, self.page, self.title, self.base = "core", "api/core.md", "Core", ""
        elif self.name == "plugin":
            self.group, self.page, self.title, self.base = "core", "api/plugin-protocol.md", "Plugin protocol", None
        else:
            sys.exit(f"docs: {path} has no place in the API pages: see tools/apis.py")

    @property
    def file(self):
        """The OpenAPI file, as the page's viewer loads it."""
        return self.page.removesuffix(".md") + ".openapi.json"

    def shown(self):
        """The document as the viewer has it: where people call it, if they can."""
        doc = dict(self.doc)
        doc["info"] = {**self.info, "title": self.title}
        if self.base is None:
            return doc
        doc["servers"] = [{"url": f"https://kigumi.example.com{self.base}"}]
        prefix = f"/_kigumi/cap/{self.name}"
        if self.group == "capability":
            doc["paths"] = {p.removeprefix(prefix) or "/": item for p, item in doc["paths"].items()}
            doc.pop("security", None)
            doc["components"] = {k: v for k, v in doc.get("components", {}).items() if k != "securitySchemes"}
            for item in doc["paths"].values():
                for method in METHODS:
                    if method in item:
                        item[method].pop("security", None)
        return doc

    def operations(self):
        for path, item in self.shown()["paths"].items():
            for method in METHODS:
                if method in item:
                    yield method.upper(), path, item[method]

    def page_text(self, link, site):
        """The page, in Markdown. link gives the address of another page."""
        out = [f"# {self.title}\n"]
        if summary := self.info.get("summary"):
            out.append(f"{summary}.\n")
        facts = []
        if self.base:
            facts.append(f"**Address:** `{self.base}` of your portal, such as `https://kigumi.example.com{self.base}`")
        if self.group == "plugin":
            facts.append(f"**Plugin:** [{self.name}]({link(f'plugins/{self.name}/index.md')})")
            facts.append(f"**Sign-in:** an [API token]({link('plugins/auth-token/index.md')}) or your session in the browser, unless the text below says otherwise")
        elif self.group == "capability":
            facts.append("**Who calls it:** " + (f"plugins, and people with an [API token]({link('plugins/auth-token/index.md')})" if self.base else "only plugins and core"))
            facts.append(f"**Who provides it:** see [How plugins connect]({link('guides/contracts.md')})")
            facts.append(f"**In your plugin:** [Calling capabilities]({link('writing-plugins/capabilities.md')}) and [Providing capabilities]({link('writing-plugins/providing.md')})")
        elif self.name == "core":
            facts.append("**Who calls it:** the portal's pages, the command line and plugins. Each endpoint says which")
        else:
            facts.append("**Who calls it:** core. Every plugin answers it. " f"[Your first plugin]({link('plugin-development.md')}) shows how")
        if self.base is not None:
            facts.append("**Try it:** your own portal has this page under **Help › API reference**, where you can send requests")
        facts.append(f"**OpenAPI file:** [{self.path}]({site})")
        out += [f"- {f}." for f in facts] + [""]
        # Here and not in the viewer, so that the search finds it.
        out += ["## About\n", self.info["description"].strip() + "\n"]
        out.append("## Endpoints\n")
        out.append("| Endpoint | What it does |\n|---|---|")
        for method, path, op in self.operations():
            out.append(f"| `{method} {one_line(path)}` | {one_line(op.get('summary') or op['operationId'])} |")
        out.append("\n## Details\n")
        out.append(f'<div class="api" data-openapi="{self.file.rsplit("/", 1)[1]}"><p>The parameters and answers of each endpoint need JavaScript. Without it, read the OpenAPI file.</p></div>\n')
        return "\n".join(out)


def find(dirs, files):
    """Every OpenAPI file, in the order of the menu."""
    found = []
    for repo, names in files.items():
        for path in sorted(names):
            if re.fullmatch(r"spec/(capabilities/[^/]+|[^/]+)/openapi\.yml" if repo == "kigumi" else r"[^/]+/openapi\.yml", path):
                found.append(Api(repo, path, (dirs[repo] / path).read_text()))
    order = {"core": 0, "capability": 1, "plugin": 2}
    areas = list(AREAS)
    return sorted(found, key=lambda a: (order[a.group], areas.index(a.area) if a.area else 0, a.name))


def menu(apis):
    def pages(group, area=None):
        return [{a.name if a.group == "plugin" else a.title: a.page} for a in apis if a.group == group and a.area == area]
    return {"API": [{"Overview": "api/index.md"}, *pages("core"),
                    {"Capabilities": [{title: pages("capability", area)} for area, title in AREAS.items() if pages("capability", area)]},
                    {"Plugins": pages("plugin")}]}


def overview(apis):
    """The page that lists them all."""
    link = lambda a: a.page.removeprefix("api/")
    first = lambda a: a.info.get("summary") or ""
    out = ["""# API

Everything the portal does goes through HTTP APIs, and your scripts can use the same ones. These pages are made from the OpenAPI files of this release.

**In your own portal,** the same pages are under **Help › API reference**. They show the plugins you have, and you can send requests there.

## Call an API

1. **Make a token** in the portal, under **Settings › API tokens**. For a CI job, use a [service account](../plugins/auth-token/service-accounts.md).
2. **Send it** with each request:

    ```sh
    curl -H "Authorization: Bearer $KIGUMI_API_TOKEN" \\
      https://kigumi.example.com/_kigumi/me
    ```

A token can do what its owner can do, or less. See [What a token can do](../plugins/auth-token/access.md).

## Core

| API | For |
|---|---|"""]
    about = {"core": "Who is signed in, what the menu has, the status of plugins, and more", "plugin": "What every plugin answers to core"}
    out += [f"| [{a.title}]({link(a)}) | {about[a.name]} |" for a in apis if a.group == "core"]
    out.append("""
## Plugins

What one plugin's own pages call. Each is there when your portal has the plugin.

| API | Address | Endpoints |
|---|---|---|""")
    out += [f"| [{a.name}]({link(a)}) | `{a.base}` | {len(list(a.operations()))} |" for a in apis if a.group == "plugin"]
    out.append("""
## Capabilities

What plugins call of each other, whichever plugin provides it. You can call those with an address too.
""")
    for area, title in AREAS.items():
        mine = [a for a in apis if a.area == area]
        if mine:
            out.append(f"### {title}\n\n| API | For | Address |\n|---|---|---|")
            out += [f"| [`{a.name}`]({link(a)}) | {first(a)} | {f'`{a.base}`' if a.base else 'Only for plugins'} |" for a in mine]
            out.append("")
    return "\n".join(out)
