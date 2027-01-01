import { describe, expect, it, vi } from "vitest";
import { normalizeDestinationJid, resolveSendJid, toLidJid } from "./resolve-send-jid.js";

describe("toLidJid", () => {
  it("accepts raw users and lid JIDs", () => {
    expect(toLidJid("9599805558847")).toBe("9599805558847@lid");
    expect(toLidJid("9599805558847@lid")).toBe("9599805558847@lid");
    expect(toLidJid("9599805558847:12@lid")).toBe("9599805558847@lid");
  });

  it("rejects phone-number JIDs and empty values", () => {
    expect(toLidJid("923294380247@s.whatsapp.net")).toBeNull();
    expect(toLidJid("")).toBeNull();
    expect(toLidJid(null)).toBeNull();
  });
});

describe("normalizeDestinationJid", () => {
  it("strips device suffixes from phone-number JIDs", () => {
    expect(normalizeDestinationJid("923294380247:4@s.whatsapp.net")).toBe(
      "923294380247@s.whatsapp.net",
    );
  });
});

describe("resolveSendJid", () => {
  it("routes a self PN send to the session LID", async () => {
    const lookupLid = vi.fn();
    await expect(
      resolveSendJid({
        destination: "923294380247@s.whatsapp.net",
        meId: "923294380247:8@s.whatsapp.net",
        meLid: "9599805558847@lid",
        lookupLid,
      }),
    ).resolves.toEqual({
      destination: "923294380247@s.whatsapp.net",
      sendJid: "9599805558847@lid",
      usedLid: true,
    });
    expect(lookupLid).not.toHaveBeenCalled();
  });

  it("routes a mapped contact PN to the looked-up LID", async () => {
    await expect(
      resolveSendJid({
        destination: "15551234567@s.whatsapp.net",
        meId: "923294380247@s.whatsapp.net",
        meLid: "9599805558847@lid",
        lookupLid: async () => "148373990592755",
      }),
    ).resolves.toEqual({
      destination: "15551234567@s.whatsapp.net",
      sendJid: "148373990592755@lid",
      usedLid: true,
    });
  });

  it("keeps the PN destination when no LID mapping exists", async () => {
    await expect(
      resolveSendJid({
        destination: "15551234567@s.whatsapp.net",
        lookupLid: async () => null,
      }),
    ).resolves.toEqual({
      destination: "15551234567@s.whatsapp.net",
      sendJid: "15551234567@s.whatsapp.net",
      usedLid: false,
    });
  });

  it("falls back to PN when LID lookup throws", async () => {
    await expect(
      resolveSendJid({
        destination: "15551234567@s.whatsapp.net",
        lookupLid: async () => {
          throw new Error("usync failed");
        },
      }),
    ).resolves.toMatchObject({
      sendJid: "15551234567@s.whatsapp.net",
      usedLid: false,
    });
  });
});
