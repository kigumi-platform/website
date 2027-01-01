// Each page in the browser's history keeps its own search: going back from a
// result opens it again with the words it had, to try the next one. A page
// that had none closes it. Browsers without the Navigation API leave it as is.
if (window.navigation?.currentEntry) {
  const words = new Map(); // of the open searches, by the key of their page in the history
  const find = (selector) => {
    for (const host of document.querySelectorAll("body > div")) {
      const found = host.shadowRoot?.querySelector(selector);
      if (found) return found;
    }
  };
  const isOpen = () => find("dialog")?.inert === false;
  const keep = ({ key }) => {
    if (isOpen()) words.set(key, find("input").value);
    else words.delete(key);
  };
  // Before the click leads to another page, or closes the search.
  addEventListener("click", (event) => {
    if (event.composedPath().some((e) => e instanceof HTMLAnchorElement)) keep(navigation.currentEntry);
  }, { capture: true });
  navigation.addEventListener("currententrychange", ({ navigationType, from }) => {
    if (navigationType !== "traverse") return;
    keep(from);
    const wanted = words.get(navigation.currentEntry.key);
    const input = find("input");
    if (wanted !== undefined && input && input.value !== wanted) {
      input.value = wanted;
      input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
    // The button opens the search, and closes it when it's open.
    if (isOpen() !== (wanted !== undefined)) document.querySelector(".md-search__button")?.click();
  });
}
