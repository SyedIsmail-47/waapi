/**
 * Worker-local migrate is a footgun: apps/worker/drizzle is a stale Phase-1 snapshot.
 * Canonical migrations live in packages/db. Use `pnpm db:migrate`.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../../..");
const result = spawnSync("pnpm", ["--filter", "@waapi/db", "db:migrate"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exit(result.status ?? 1);
