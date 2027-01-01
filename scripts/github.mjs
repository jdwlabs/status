// The little of GitHub's API the scripts need. Any failure throws, so a partial
// answer is never published or acted on.
export function createApi(token, repository, fetchImpl = fetch) {
  async function request(path, { method = "GET", body } = {}) {
    const response = await fetchImpl(`https://api.github.com/repos/${repository}${path}`, {
      method,
      headers: {
        accept: "application/vnd.github+json",
        // GitHub refuses requests without one, and Workers send none.
        "user-agent": "status-page",
        // Without a token only public data is readable, at a much lower rate.
        ...(token && { authorization: `Bearer ${token}` }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error(`GitHub API ${response.status} for ${method} ${path}`);
    return response.status === 204 ? null : response.json();
  }

  async function list(path, query = {}) {
    const items = [];
    for (let page = 1; ; page += 1) {
      const params = new URLSearchParams({ ...query, per_page: "100", page: String(page) });
      const batch = await request(`${path}?${params}`);
      if (!Array.isArray(batch)) throw new Error(`GitHub API gave no list for ${path}`);
      items.push(...batch);
      if (batch.length < 100) return items;
    }
  }

  return { request, list };
}
