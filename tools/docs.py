#!/usr/bin/env python3
"""Puts the docs of kigumi and kigumi-plugins together for Zensical.

The pages stay in their repositories, written for GitHub. This copies them to
build/docs under short addresses, points their links there, and writes the
configuration with one menu made from both repositories' mkdocs.yml.

Usage: tools/docs.py KIGUMI_DIR PLUGINS_DIR
"""
import json
import os
import posixpath
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

import yaml

import apis

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "build"
GITHUB = "https://github.com/kigumi-platform"
# What the docs are of: links to files lead to it. "Edit" leads to main.
REF = os.environ.get("KIGUMI_REF") or "main"
SITE = "https://kigumi.sadman.xyz"

# Each top-level entry of the two menus goes in one of these tabs. An entry
# that is in none stops the build, so a new one gets a place.
TABS = {
    "Start": {
        "kigumi": ["All documentation", "Overview", "Getting started", "Using kigumi", "Concepts", "Architecture"],
        "kigumi-plugins": ["Try it"],
    },
    "Plugins": {"kigumi-plugins": ["*"]},
    "Run it": {"kigumi": ["Configuration", "Operations", "Troubleshooting"]},
    "Write plugins": {"kigumi": ["Writing plugins"], "kigumi-plugins": ["Go SDK"]},
    "Reference": {"kigumi": ["Reference"]},
    "Project": {"kigumi": ["Changelog", "Contributing", "Writing docs", "Security"], "kigumi-plugins": ["Contributing", "Security"]},
}
# These groups are not in the menu: their pages are right in the tab.
FLAT = {"Writing plugins", "Reference"}
# Where a tab has groups, each page is in one: a page between them looks like
# it lost its heading. These are the groups for pages that have none.
LOOSE = {"Start": "Learn kigumi", "Plugins": "Guides", "Run it": "Operations", "Write plugins": "Guide", "Reference": "General"}
# The names of entries that would say too little in the joint menu.
RENAME = {("kigumi", "Overview"): "Introduction", ("kigumi-plugins", "Overview"): "All plugins",
          ("kigumi-plugins", "Contributing"): "Contributing plugins", ("kigumi-plugins", "Security"): "Security of plugins"}


def address(repo, path):
    """The page of the site for path in repo."""
    folder, name = posixpath.split(path)
    if name == "README.md":
        name = "index.md"
    if repo == "kigumi":
        if path == "README.md":
            return "introduction.md"
        if folder == "docs" or folder.startswith("docs/"):
            folder = folder[len("docs/"):]
        # What plugins/ holds in core's docs is for people who write them.
        if folder == "plugins":
            folder = "writing-plugins"
        return posixpath.join(folder, name.lower() if name.isupper() or name.split(".")[0].isupper() else name)
    if path == "README.md":
        return "plugins/index.md"
    top, _, rest = folder.partition("/")
    if top in ("guides", "examples", "sdk"):
        return posixpath.join(folder, name)
    rest = "" if rest == "docs" else rest.removeprefix("docs/")
    return posixpath.join("plugins", top, rest, name)


def tracked(repo_dir):
    out = subprocess.run(["git", "-C", str(repo_dir), "ls-files"], check=True, capture_output=True, text=True)
    return set(out.stdout.split("\n")) - {""}


def menu_pages(nav):
    for item in nav:
        value = next(iter(item.values())) if isinstance(item, dict) else item
        if isinstance(value, list):
            yield from menu_pages(value)
        else:
            yield value


def move_menu(repo, nav):
    moved = []
    for item in nav:
        (title, value), = item.items()
        moved.append({title: move_menu(repo, value) if isinstance(value, list) else address(repo, value)})
    return moved


FENCE = re.compile(r"^(\s*)(`{3,}|~{3,})")
ITEM = re.compile(r"^(\s*)([-*+]|\d+[.)])(\s+)(?=\S)")


def for_python_markdown(text):
    """GitHub nests a list by the width of its marker and starts one right
    under a paragraph. Python-Markdown wants four spaces a level, and an empty
    line first."""
    out, stack, fence, base = [], [], None, 0
    previous_blank, previous_item = True, False
    for line in text.split("\n"):
        if fence:
            strip = min(base, len(line) - len(line.lstrip(" ")))
            out.append(("    " * len(stack) + line[strip:]) if line.strip() else "")
            if re.match(r"^\s*" + re.escape(fence[0]) + "{" + str(len(fence)) + r",}\s*$", line):
                fence = None
            previous_blank = previous_item = False
            continue
        if not line.strip():
            out.append("")
            previous_blank = True
            continue
        indent = len(line) - len(line.lstrip(" "))
        item = ITEM.match(line)
        if previous_blank or item or FENCE.match(line):
            while stack and indent < stack[-1]:
                stack.pop()
        base = stack[-1] if stack else 0
        body = line[min(base, indent):] if stack else line
        if m := FENCE.match(line):
            fence = m[2]
            if not stack:
                base = 0
        if item:
            if not previous_blank and not previous_item:
                out.append("")
            out.append("    " * len(stack) + body.lstrip(" "))
            stack.append(len(item[0]))
        else:
            out.append("    " * len(stack) + body)
        previous_blank = False
        previous_item = bool(item) or (previous_item and bool(stack))
    return "\n".join(out)


def heading_id(line):
    """Zensical takes a heading's `<tag>` for HTML and leaves it out of the
    address. GitHub keeps its name, so such a heading gets GitHub's."""
    m = re.match(r"^#{1,6}\s+(.*`[^`]*<[^`]*`.*)$", line)
    if not m:
        return line
    slug = re.sub(r"[^\w\- ]", "", m[1].lower()).strip().replace(" ", "-")
    return f"{line} {{#{slug}}}"


CHANGELOG = "CHANGELOG.md"
VERSION = re.compile(r"^## (v\S+) - (\d{4}-\d\d-\d\d)$", re.M)
CHANGELOG_HEAD = """# Changelog

What changed in each version, newest first. kigumi core and its plugins are released together, with the same version.

**Before you upgrade,** read "Action needed" in every version after yours. Until v0.1.0, any version can change config and contracts.
"""


def versions(text):
    """A changelog's parts by version: the day, and the text."""
    pieces = VERSION.split(text)[1:]
    return {v: (day, body.strip()) for v, day, body in zip(pieces[::3], pieces[1::3], pieces[2::3])}


def joint_changelog(texts):
    """One changelog from those of the repositories, each version once. texts
    has them by the name each is shown under. Added, Fixed and so on are no
    headings here: the page's contents would be mostly those."""
    parts = {name: versions(text) for name, text in texts.items()}
    order = list(dict.fromkeys(v for p in parts.values() for v in p))

    def key(v):
        numbers, _, pre = v[1:].partition("-")
        # A version without a dash is newer than its pre-releases.
        return ([int(n) for n in numbers.split(".")], not pre, [(not x.isdigit(), int(x) if x.isdigit() else 0, x) for x in pre.split(".")])

    out = [CHANGELOG_HEAD]
    for v in sorted(order, key=key, reverse=True):
        out.append(f"## {v}\n")
        day = date.fromisoformat(max(p[v][0] for p in parts.values() if v in p))
        out.append(f"Released on {day.day} {day:%B %Y}.\n")
        for name, p in parts.items():
            if v in p:
                out.append(f"### {name}\n\n" + re.sub(r"^### (.*)$", r"**\1**", p[v][1], flags=re.M) + "\n")
    return "\n".join(out)


LINK = re.compile(r"(!?\[(?:[^\[\]]|\[[^\]]*\])*\]\()([^()\s]+)((?:\s+\"[^\"]*\")?\))")


class Book:
    def __init__(self, dirs):
        self.dirs = dirs
        self.files = {repo: tracked(d) for repo, d in dirs.items()}
        self.menus = {}
        self.problems = []
        self.apis = apis.find(dirs, self.files)
        for repo, d in dirs.items():
            self.menus[repo] = yaml.safe_load((d / "mkdocs.yml").read_text())["nav"]
        self.pages = {(repo, p): address(repo, p) for repo in dirs for p in menu_pages(self.menus[repo])}
        # Both changelogs are one page, in kigumi's place in the menu.
        for repo in dirs:
            if (repo, CHANGELOG) in self.pages:
                self.pages[repo, CHANGELOG] = "changelog.md"
        self.menus["kigumi-plugins"] = [i for i in self.menus["kigumi-plugins"] if CHANGELOG not in menu_pages([i])]
        # An OpenAPI file has a page, so links to it lead there.
        self.pages.update({(a.repo, a.path): a.page for a in self.apis})
        seen = {}
        for source, page in self.pages.items():
            if page in seen and source[1] != CHANGELOG:
                sys.exit(f"docs: {source} and {seen[page]} are both {page}")
            seen[page] = source

    def link(self, repo, source, target):
        """target, a link in repo's page source, as the site has it."""
        if re.match(r"^[a-z]+:", target) or target.startswith("#"):
            for name in self.dirs:
                if target.rstrip("/") == f"{SITE}/{name}":
                    return self.relative(repo, source, "index.md" if name == "kigumi" else "plugins/index.md")
            return target
        path, mark, anchor = target.partition("#")
        # From a page to the file, both as in the folder that has both repositories.
        full = posixpath.normpath(posixpath.join(repo, posixpath.dirname(source), path))
        name, _, inside = full.partition("/")
        if name not in self.dirs:
            self.problems.append(f"{repo}/{source}: {target} leads out of the repositories")
            return target
        for page in (inside, posixpath.join(inside, "README.md") if inside else "README.md"):
            if (name, page) in self.pages:
                return self.relative(repo, source, self.pages[name, page]) + mark + anchor
        if inside in self.files[name]:
            return f"{GITHUB}/{name}/blob/{REF}/{inside}{mark}{anchor}"
        if not inside or any(f.startswith(inside.rstrip("/") + "/") for f in self.files[name]):
            return f"{GITHUB}/{name}/tree/{REF}/{inside}".rstrip("/")
        self.problems.append(f"{repo}/{source}: {target} is not there")
        return target

    def relative(self, repo, source, page):
        return posixpath.relpath(page, posixpath.dirname(self.pages[repo, source]) or ".")

    def write(self, docs):
        changelogs = {}
        documents = {(a.repo, a.path) for a in self.apis}
        for (repo, source), page in self.pages.items():
            if (repo, source) in documents:
                continue
            text = (self.dirs[repo] / source).read_text()
            # A README's logo is for GitHub: the site has it in the bar.
            text = re.sub(r"\A<img [^>]*logo\.svg[^>]*>\n+", "", text)
            parts, fence = [], None
            for line in text.split("\n"):
                m = FENCE.match(line)
                if fence:
                    if m and m[2].startswith(fence):
                        fence = None
                elif m:
                    fence = m[2]
                else:
                    line = LINK.sub(lambda m: m[1] + self.link(repo, source, m[2]) + m[3], heading_id(line))
                parts.append(line)
            if source == CHANGELOG:
                changelogs["kigumi core" if repo == "kigumi" else "Plugins"] = "\n".join(parts)
                parts = [joint_changelog(changelogs)]
            api = next((a for a in self.apis if a.group == "plugin" and repo == a.repo and source == f"{a.name}/README.md"), None)
            if api:
                parts.append(f"\n## All endpoints\n\nEvery request this plugin answers is in the [{api.title}]({self.relative(repo, source, api.page)}).\n")
            edit = f"{GITHUB}/{repo}/blob/main/{source}"
            target = docs / page
            target.parent.mkdir(parents=True, exist_ok=True)
            text = "\n".join(parts)
            target.write_text(f"---\nsource: {edit}\ntitle: {json.dumps(heading(text))}\n---\n\n" + for_python_markdown(text))
        self.write_apis(docs)

    def write_apis(self, docs):
        for a in self.apis:
            target = docs / a.page
            target.parent.mkdir(parents=True, exist_ok=True)
            source = f"{GITHUB}/{a.repo}/blob/{REF}/{a.path}"

            def link(page):
                if page not in self.pages.values():
                    self.problems.append(f"{a.page}: {page} is not there")
                return posixpath.relpath(page, posixpath.dirname(a.page))

            target.write_text(f"---\nhide: [toc]\ntitle: {json.dumps(a.title)}\n---\n\n" + a.page_text(link, source))
            (docs / a.file).write_text(json.dumps(a.shown(), default=str))
        (docs / "api" / "index.md").write_text("---\ntitle: API\n---\n\n" + apis.overview(self.apis))

    def menu(self):
        left = {repo: {next(iter(i)): i for i in nav} for repo, nav in self.menus.items()}
        tabs = []
        for tab, wanted in TABS.items():
            entries = []
            for repo, titles in wanted.items():
                if titles == ["*"]:
                    kept = {t for w in TABS.values() for t in w.get(repo, []) if t != "*"}
                    titles = [t for t in left[repo] if t not in kept]
                for title in titles:
                    if title not in left[repo]:
                        sys.exit(f"docs: {repo}'s menu has no {title}, which is in the tab {tab}: see TABS in tools/docs.py")
                    value = next(iter(move_menu(repo, [left[repo].pop(title)])[0].values()))
                    if isinstance(value, list) and title in FLAT:
                        entries += value
                    else:
                        entries.append({RENAME.get((repo, title), title): value})
            if tab == "Reference":
                entries.append(apis.menu(self.apis))
            tabs.append({tab: grouped(tab, entries)})
        for repo, rest in left.items():
            if rest:
                sys.exit(f"docs: {repo}'s menu has {', '.join(rest)}, which is in no tab: see TABS in tools/docs.py")
        return tabs


def heading(text):
    """A page's own title, for the browser's tab: in the menu many are "Overview"."""
    title = re.search(r"^# (.+)$", text, re.M)
    if not title:
        sys.exit(f"docs: a page has no title: {text[:60]!r}")
    return re.sub(r"\[([^]]*)\]\([^)]*\)", r"\1", title[1]).replace("`", "").strip()


def grouped(tab, entries):
    """entries of a tab, with its loose pages in the group LOOSE names."""
    is_group = lambda entry: isinstance(next(iter(entry.values())), list)
    groups = [e for e in entries if is_group(e)]
    loose = [e for e in entries if not is_group(e)]
    if not groups or not loose:
        return entries
    if tab not in LOOSE:
        sys.exit(f"docs: the tab {tab} has pages in no group: see LOOSE in tools/docs.py")
    name = LOOSE[tab]
    for group in groups:
        if name in group:
            # Before the group's own pages when they came before it, such as an overview.
            first = entries.index(loose[0]) < entries.index(group)
            group[name] = loose + group[name] if first else group[name] + loose
            return groups
    return [{name: loose}, *groups]


def main():
    dirs = {"kigumi": Path(sys.argv[1]), "kigumi-plugins": Path(sys.argv[2])}
    book = Book(dirs)
    if OUT.exists():
        shutil.rmtree(OUT)
    docs = OUT / "docs"
    book.write(docs)
    shutil.copytree(ROOT / "docs" / "assets", docs / "assets")
    if book.problems:
        sys.exit("docs: links that lead nowhere:\n  " + "\n  ".join(book.problems))
    config = (ROOT / "docs" / "site.yml").read_text()
    (OUT / "mkdocs.yml").write_text(config + "\n" + yaml.safe_dump({"nav": book.menu()}, sort_keys=False, allow_unicode=True))
    print(f"docs: {len(book.pages)} pages")


if __name__ == "__main__":
    main()
