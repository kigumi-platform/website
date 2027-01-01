// Shows an OpenAPI document on the API pages with Scalar, the viewer the
// portal has. Requests are off: this site has no portal behind it.
{
  let loading;
  const load = (src) => (loading ??= new Promise((done, failed) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => done(window.Scalar);
    script.onerror = () => { loading = undefined; failed(new Error("the viewer didn't load")); };
    document.head.append(script);
  }));
  const here = new URL(".", document.currentScript.src);
  const dark = () => document.body.dataset.mdColorScheme === "slate";
  // Scalar takes light or dark from a class on <body>.
  const sync = () => {
    document.body.classList.toggle("dark-mode", dark());
    document.body.classList.toggle("light-mode", !dark());
  };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });

  // The table's endpoints lead to their details. Those have ids such as
  // api/GET/teams, and Scalar writes #GET/teams in the address.
  const link = (box, wanted) => {
    // Scalar fills in the parts above later, which pushes the one wanted
    // down: each time, it's put back in place, until the reader moves.
    let id, height, y;
    const place = () => {
      if (!id) return;
      document.getElementById(id)?.scrollIntoView({ behavior: "instant" });
      height = box.offsetHeight;
      y = scrollY;
    };
    const grown = new ResizeObserver(place);
    grown.observe(box);
    const { signal } = shown.left;
    signal.addEventListener("abort", () => grown.disconnect());
    const letGo = () => { id = undefined; };
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(type, letGo, { passive: true, signal });
    // The scrollbar sends none of those.
    addEventListener("scroll", () => { if (box.offsetHeight === height && Math.abs(scrollY - y) > 2) letGo(); }, { passive: true, signal });
    const go = (hash) => {
      id = `api/${decodeURIComponent(hash.slice(1))}`;
      place();
    };
    for (const code of document.querySelectorAll("article table td:first-child > code")) {
      const [method, path] = code.textContent.split(" ");
      if (!path?.startsWith("/")) continue;
      const a = document.createElement("a");
      a.href = `#${encodeURI(`${method}${path}`)}`;
      a.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation(); // the docs look for the address themselves, and don't find it
        history.pushState(null, "", a.hash);
        // Scalar draws a part when it's near, or when the address leads to it.
        dispatchEvent(new PopStateEvent("popstate", { state: null }));
        go(a.hash);
      });
      code.replaceWith(a);
      a.append(code);
    }
    if (/^#[A-Z]+\//.test(wanted)) go(wanted);
  };

  let shown;
  const show = async () => {
    const box = document.querySelector(".api[data-openapi]");
    if (shown?.box === box) return;
    shown?.app?.destroy?.();
    shown?.left.abort();
    shown = { box, left: new AbortController() };
    const wanted = location.hash; // Scalar writes another one while it loads
    if (!box) return;
    const mine = shown;
    const text = box.querySelector("p");
    text.textContent = "Loading…";
    try {
      // The page's address ends with a slash, and its file is beside it.
      const [Scalar, answer] = await Promise.all([load(new URL("scalar.js", here)), fetch(new URL(`../${box.dataset.openapi}`, location.origin + location.pathname))]);
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      const content = await answer.json();
      if (shown !== mine) return; // another page by now
      sync();
      box.replaceChildren();
      mine.app = Scalar.createApiReference(box, {
        content,
        slug: "api",
        theme: "none",
        withDefaultFonts: false,
        telemetry: false,
        agent: { disabled: true },
        showDeveloperTools: "never",
        showSidebar: false,
        hideSearch: true,
        hideDarkModeToggle: true,
        forceDarkModeState: dark() ? "dark" : "light",
        persistAuth: false,
        hideTestRequestButton: true,
        hideClientButton: true,
      });
      link(box, wanted);
    } catch (err) {
      text.textContent = `Couldn't load the details: ${err.message}. Reload the page, or read the OpenAPI file.`;
      box.replaceChildren(text);
    }
  };
  // The docs change pages without loading them anew.
  if (window.document$) window.document$.subscribe(show);
  else addEventListener("DOMContentLoaded", show);
}
