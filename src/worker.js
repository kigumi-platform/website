import { moduleRoot, answer } from "./modules.js";

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const root = moduleRoot(url.pathname);
    return root ? answer(request, url, root) : env.ASSETS.fetch(request);
  },
};
