// The page files are served as static assets; only status.json reaches here.
import { run, statusResponse } from "../monitor.mjs";

export const kvStore = (kv) => ({
  read: () => kv.get("state", "json"),
  write: (state) => kv.put("state", JSON.stringify(state)),
});

export default {
  async scheduled(_controller, env) {
    await run({ store: kvStore(env.STATE), token: env.GITHUB_TOKEN });
  },
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/status.json") {
      return new Response("not found", { status: 404 });
    }
    return statusResponse(kvStore(env.STATE));
  },
};
