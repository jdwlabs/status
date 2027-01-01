import { run } from "../../monitor.mjs";
import { blobStore } from "../store.mjs";

export default async () => {
  await run({ store: blobStore(), token: process.env.GITHUB_TOKEN });
};

export const config = { schedule: "*/5 * * * *" };
