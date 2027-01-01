import { statusResponse } from "../../monitor.mjs";
import { blobStore } from "../store.mjs";

// Compute is billed per run, so visitors share one answer a minute.
// Without the vary rule every made-up query string would be a run of its own.
const CACHE = {
  "netlify-cdn-cache-control": "public, durable, max-age=60",
  "netlify-vary": "query=_",
};

export default async () => statusResponse(blobStore(), CACHE);

export const config = { path: "/status.json" };
