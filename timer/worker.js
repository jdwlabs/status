// An outside clock for the checks, because scheduled runs can be hours apart.
const DISPATCH = "https://api.github.com/repos/jdwlabs/status/actions/workflows/uptime.yml/dispatches";

export async function dispatch(env, fetchImpl = fetch) {
  if (!env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN is not set");
  const response = await fetchImpl(DISPATCH, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      // GitHub refuses requests without one, and Workers send none.
      "user-agent": "status-timer",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
}

export default {
  async scheduled(_controller, env) {
    await dispatch(env);
  },
};
