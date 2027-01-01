import { getStore } from "@netlify/blobs";

export function blobStore() {
  // The default may serve a value up to a minute old, which would drop a run.
  const store = getStore({ name: "status", consistency: "strong" });
  return {
    read: () => store.get("state", { type: "json" }),
    write: (state) => store.setJSON("state", state),
  };
}
