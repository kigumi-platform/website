#!/usr/bin/env python3
"""Puts the docs of kigumi and kigumi-plugins together for Zensical.

The pages stay in their repositories, written for GitHub. This copies them to
build/docs under short addresses, points their links there, and writes the
configuration with one menu made from both repositories' mkdocs.yml.

Usage: tools/docs.py KIGUMI_DIR PLUGINS_DIR
"""
import os
import posixpath
import re
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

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
    "Write plugins": {"kigumi": ["Writing plugins"], "kigumi-plugins": ["Writing plugins"]},
    "Reference": {"kigumi": ["Reference", "Writing docs", "Contributing", "Security"]},
}
# The names of entries that would say too little in the joint menu.
RENAME = {("kigumi", "Overview"): "Introduction", ("kigumi-plugins", "Overview"): "All plugins"}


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


LINK = re.compile(r"(!?\[(?:[^\[\]]|\[[^\]]*\])*\]\()([^()\s]+)((?:\s+\"[^\"]*\")?\))")


class Book:
    def __init__(self, dirs):
        self.dirs = dirs
        self.files = {repo: tracked(d) for repo, d in dirs.items()}
        self.menus = {}
        self.problems = []
        for repo, d in dirs.items():
            self.menus[repo] = yaml.safe_load((d / "mkdocs.yml").read_text())["nav"]
        self.pages = {(repo, p): address(repo, p) for repo in dirs for p in menu_pages(self.menus[repo])}
        seen = {}
        for source, page in self.pages.items():
            if page in seen:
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
        for (repo, source), page in self.pages.items():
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
            edit = f"{GITHUB}/{repo}/blob/main/{source}"
            target = docs / page
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(f"---\nsource: {edit}\n---\n\n" + for_python_markdown("\n".join(parts)))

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
                        continue
                    value = next(iter(move_menu(repo, [left[repo].pop(title)])[0].values()))
                    if isinstance(value, list) and len(titles) == 1:
                        entries += value
                    else:
                        entries.append({RENAME.get((repo, title), title): value})
            tabs.append({tab: entries})
        for repo, rest in left.items():
            if rest:
                sys.exit(f"docs: {repo}'s menu has {', '.join(rest)}, which is in no tab: see TABS in tools/docs.py")
        return tabs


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


main()
