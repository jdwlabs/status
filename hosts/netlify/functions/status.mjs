import { statusResponse } from "../../monitor.mjs";
import { blobStore } from "../store.mjs";

// Compute is billed per run, so visitors share one answer a minute.
const CACHE = { "netlify-cdn-cache-control": "public, durable, max-age=60" };

export default async () => statusResponse(blobStore(), CACHE);

export const config = { path: "/status.json" };
