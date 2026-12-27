import { compose } from "./compose.js";

// The joint: choosing the other plugin for a role lifts its piece out and
// drops the new one in. Without this the page lists the plugins it shows.
const still = matchMedia("(prefers-reduced-motion: reduce)");

{
  const hero = document.querySelector(".joint");
  const roles = [...document.querySelectorAll("#swap li")].map((row) => {
    const piece = document.querySelector(`.piece[data-slot="${row.dataset.slot}"]`);
    const label = piece.querySelector("text");
    const code = row.querySelector("code");
    const names = [code.textContent, row.dataset.other];
    let now = 0;
    let timer;

    const choice = document.createElement("div");
    choice.className = "choice";
    choice.setAttribute("role", "group");
    choice.setAttribute("aria-label", row.querySelector("span").textContent);
    const buttons = names.map((name, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.addEventListener("click", () => choose(i));
      return button;
    });
    choice.append(...buttons);
    code.replaceWith(choice);

    const choose = (i) => {
      buttons.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
      choice.classList.toggle("second", i === 1);
      if (i === now) return;
      now = i;
      piece.style.animation = "none";
      piece.classList.remove("near");
      piece.classList.add("up");
      clearTimeout(timer);
      timer = setTimeout(() => {
        label.textContent = names[now];
        piece.classList.toggle("yours", names[now].startsWith("your-"));
        piece.classList.remove("up");
      }, still.matches ? 0 : 420);
    };
    choose(0);
    piece.addEventListener("click", () => choose(1 - now));
    for (const el of [row, piece]) {
      el.addEventListener("pointerenter", () => piece.classList.toggle("near", !piece.classList.contains("up")));
      el.addEventListener("pointerleave", () => piece.classList.remove("near"));
    }
    return choose;
  });

  // Once, the catalog is swapped and put back, to show what the switches do.
  // Whoever gets there first keeps what they chose.
  let used = false;
  for (const type of ["pointerdown", "focusin"]) hero.addEventListener(type, () => (used = true), { once: true });
  const show = (i, after) => setTimeout(() => used || roles[1](i), after);
  if (!still.matches) {
    show(1, 1800);
    show(0, 4300);
  }
}

// Light or dark: the system's until someone chooses. The docs read and write
// the same choice, in their own form.
{
  const KEY = "/docs/.__palette";
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = '<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M6.300 17.700l-1.400 1.400M19.100 4.900l-1.400 1.400"/></svg><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.800A9 9 0 1 1 11.200 3a7 7 0 0 0 9.800 9.800z"/></svg>';
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : system.matches);
  const apply = () => {
    const dark = isDark();
    button.className = `theme ${dark ? "dark" : "light"}`;
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    button.title = button.getAttribute("aria-label");
    for (const source of document.querySelectorAll("picture source")) source.media = dark ? "all" : "not all";
  };
  button.addEventListener("click", () => {
    const dark = !isDark();
    root.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem(KEY, JSON.stringify({
        index: dark ? 1 : 0,
        color: { media: `(prefers-color-scheme: ${root.dataset.theme})`, scheme: dark ? "slate" : "default", primary: "indigo", accent: "indigo" },
      }));
    } catch {}
    apply();
  });
  system.addEventListener("change", apply);
  // Back from the docs, where the choice may have changed.
  addEventListener("pageshow", (e) => e.persisted && location.reload());
  document.querySelector(".bar nav").append(button);
  apply();
}

// The tour: one picture at a time, with tabs above it.
{
  const tour = document.querySelector("#tour");
  const shots = [...tour.querySelectorAll(".shot")];
  const bar = document.createElement("div");
  bar.className = "tabs";
  bar.setAttribute("role", "tablist");
  const tabs = shots.map((shot, i) => {
    shot.id = `shot-${i}`;
    shot.setAttribute("role", "tabpanel");
    shot.setAttribute("aria-labelledby", `tab-${i}`);
    shot.querySelector("img").loading = "lazy";
    const tab = document.createElement("button");
    tab.type = "button";
    tab.id = `tab-${i}`;
    tab.textContent = shot.dataset.tab;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", shot.id);
    tab.addEventListener("click", () => show(i));
    return tab;
  });
  const show = (n) => tabs.forEach((tab, i) => {
    tab.setAttribute("aria-selected", i === n);
    tab.tabIndex = i === n ? 0 : -1;
    shots[i].hidden = i !== n;
  });
  bar.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    const n = (tabs.indexOf(document.activeElement) + by + tabs.length) % tabs.length;
    show(n);
    tabs[n].focus();
  });
  bar.append(...tabs);
  tour.prepend(bar);
  show(0);
}

const icons = {
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  check: '<path d="M4 12.500l5.500 5.500L20 7"/>',
  download: '<path d="M12 3v12M7 10.500l5 5 5-5M4 21h16"/>',
};
const codeButton = (icon, label, act) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy";
  const show = (icon, label) => {
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[icon]}</svg><span aria-live="polite">${label}</span>`;
  };
  let timer;
  button.addEventListener("click", async () => {
    show(...(await act()));
    clearTimeout(timer);
    timer = setTimeout(() => show(icon, label), 1800);
  });
  show(icon, label);
  return button;
};
const copyButton = (text) => codeButton("copy", "Copy", () =>
  navigator.clipboard.writeText(text()).then(() => ["check", "Copied"], () => ["copy", "Select and copy"]));
const downloadButton = (name, text) => codeButton("download", "Download", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text()], { type: "application/yaml" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return ["check", "Downloaded"];
});

// The builder. New lines are marked for a moment, to show what a choice adds.
{
  const form = document.querySelector("#pick");
  const out = document.querySelector("#yaml");
  let last;
  const draw = () => {
    const data = new FormData(form);
    const text = compose({ auth: data.get("auth"), from: data.get("from"), with: data.getAll("with") });
    const before = new Set(last?.split("\n"));
    let first;
    out.replaceChildren(...text.split("\n").flatMap((line) => {
      const el = document.createElement(last && line.trim() && !before.has(line) ? "mark" : "span");
      const [, lead, key, rest] = line.match(/^(\s*(?:- )?)([\w.]+:)?(.*)$/);
      const k = document.createElement("i");
      k.textContent = key ?? "";
      const v = document.createElement(/- name:/.test(line) ? "b" : "span");
      v.textContent = rest;
      el.append(lead, k, v);
      if (el.tagName === "MARK") first ??= el;
      return [el, "\n"];
    }));
    last = text;
    document.querySelector("#count").textContent = `${text.match(/- name:/g).length} plugins`;
    const box = out.parentElement;
    if (first) box.scrollTo({ top: first.offsetTop - box.offsetTop - 60, behavior: still.matches ? "auto" : "smooth" });
  };
  form.addEventListener("change", draw);
  draw();
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(copyButton(() => last), downloadButton("kigumi.yml", () => last));
  document.querySelector(".yaml-bar").append(actions);
}

for (const pre of document.querySelectorAll(".try pre")) {
  const box = document.createElement("div");
  box.className = "code";
  pre.replaceWith(box);
  box.append(pre, copyButton(() => pre.textContent.trim()));
}
