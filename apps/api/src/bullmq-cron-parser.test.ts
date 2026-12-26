import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { defaultRepeatStrategy } from "bullmq";

const require = createRequire(fileURLToPath(new URL("../package.json", import.meta.url)));

describe("production dependency security patches", () => {
  it("keeps BullMQ scheduler parsing working on patched cron-parser 5", () => {
    const cron = require(
      createRequire(require.resolve("bullmq")).resolve("cron-parser/package.json"),
    ) as { version: string };
    expect(cron.version).toBe("5.12.0");

    const start = Date.parse("2026-01-01T00:00:00.000Z");
    expect(defaultRepeatStrategy(start, { pattern: "0 0 * * *", tz: "UTC" })).toBe(
      Date.parse("2026-01-02T00:00:00.000Z"),
    );
  });

  it("rejects oversized cron expressions instead of expanding them without bound", () => {
    const cron = createRequire(require.resolve("bullmq"))("cron-parser") as {
      CronExpressionParser: { parse: (expression: string) => unknown };
    };
    expect(() => cron.CronExpressionParser.parse("0".repeat(2000))).toThrow(/too long/i);
  });

  it("resolves Baileys onto patched axios 1.23.0 without unpinning Baileys", () => {
    const workerRequire = createRequire(
      fileURLToPath(new URL("../../worker/package.json", import.meta.url)),
    );
    const baileys = workerRequire(
      workerRequire.resolve("@whiskeysockets/baileys/package.json"),
    ) as { version: string };
    const axios = createRequire(workerRequire.resolve("@whiskeysockets/baileys"))(
      "axios/package.json",
    ) as { version: string };
    expect(baileys.version).toBe("6.7.24");
    expect(axios.version).toBe("1.23.0");
  });
});
