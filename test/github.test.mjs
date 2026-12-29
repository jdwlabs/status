import { test } from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../scripts/github.mjs";
import { readPosts } from "../scripts/build-status.mjs";

const answer = (status, body) => ({ ok: status < 300, status, json: async () => body });

test("every page is read", async () => {
  const pages = [Array(100).fill({}), [{}]];
  const seen = [];
  const api = createApi("t", "o/r", async (url) => {
    seen.push(new URL(url).searchParams.get("page"));
    return answer(200, pages.shift());
  });
  assert.equal((await api.list("/issues", { state: "open" })).length, 101);
  assert.deepEqual(seen, ["1", "2"]);
});

test("an error or an odd answer stops the run", async () => {
  await assert.rejects(createApi("t", "o/r", async () => answer(403, {})).list("/issues"), /403/);
  await assert.rejects(createApi("t", "o/r", async () => answer(200, {})).list("/issues"), /no list/);
});

test("issues are asked for by label and author, with every comment", async () => {
  const issue = {
    number: 7, title: "t", state: "open", body: "b", comments: 1,
    created_at: "2027-01-10T11:00:00Z", labels: [{ name: "incident" }], user: { login: "owner" },
  };
  const queries = [];
  const list = async (path, query) => {
    if (path.endsWith("/comments")) return [{ user: { login: "owner" }, body: "c", created_at: "1" }];
    queries.push(query);
    assert.ok(query.creator && query.labels, "never an unfiltered listing");
    return query.labels === "incident" && query.state === "open" ? [issue, issue] : [];
  };
  const posts = await readPosts(list, ["owner"], Date.parse("2027-01-10T12:00:00Z"));
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0].updates.map((u) => u.text), ["b", "c"]);
  assert.ok(queries.some((q) => q.creator === "github-actions[bot]" && q.labels === "status"));
});
