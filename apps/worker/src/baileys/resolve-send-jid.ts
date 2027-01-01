import { jidNormalizedUser } from "@whiskeysockets/baileys";

const PN_JID_RE = /^[1-9]\d{6,14}@s\.whatsapp\.net$/;
const LID_USER_RE = /^[1-9]\d{5,20}$/;

export type ResolveSendJidInput = {
  destination: string;
  meId?: string | null;
  meLid?: string | null;
  lookupLid?: (pnJid: string) => Promise<unknown>;
};

export type ResolvedSendJid = {
  /** Original phone-number (or already-normalized) destination for logs/API. */
  destination: string;
  /** JID passed to Baileys sendMessage. */
  sendJid: string;
  usedLid: boolean;
};

export function normalizeDestinationJid(jid: string): string {
  const trimmed = jid.trim();
  if (!trimmed.includes("@")) {
    return `${trimmed.replace(/\D/g, "")}@s.whatsapp.net`;
  }
  if (trimmed.endsWith("@s.whatsapp.net") || trimmed.endsWith("@lid") || trimmed.endsWith("@c.us")) {
    return jidNormalizedUser(trimmed) || trimmed;
  }
  return trimmed;
}

/** Accept a raw LID user, `user@lid`, or `user:device@lid`. */
export function toLidJid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const user = trimmed.includes("@")
    ? trimmed.endsWith("@lid")
      ? trimmed.slice(0, trimmed.indexOf("@")).split(":")[0]
      : null
    : trimmed;
  if (!user || !LID_USER_RE.test(user)) return null;
  return `${user}@lid`;
}

function pnUser(jid: string | null | undefined): string | null {
  if (!jid) return null;
  const normalized = jid.includes("@") ? jidNormalizedUser(jid) : `${jid.replace(/\D/g, "")}@s.whatsapp.net`;
  if (!normalized.endsWith("@s.whatsapp.net") && !normalized.endsWith("@c.us")) {
    const user = normalized.split("@")[0];
    return user || null;
  }
  return normalized.split("@")[0] || null;
}

/**
 * WhatsApp now addresses many 1:1 chats by LID. Baileys 6.7.24 still sends to
 * the phone-number JID, which the server can reject with `bad-request`.
 * Resolve a mapped LID when we have one; otherwise keep the PN destination.
 */
export async function resolveSendJid(input: ResolveSendJidInput): Promise<ResolvedSendJid> {
  const destination = normalizeDestinationJid(input.destination);
  if (destination.endsWith("@lid")) {
    const lid = toLidJid(destination) ?? destination;
    return { destination: lid, sendJid: lid, usedLid: true };
  }
  if (!PN_JID_RE.test(destination) && !destination.endsWith("@s.whatsapp.net")) {
    return { destination, sendJid: destination, usedLid: false };
  }

  const destUser = pnUser(destination);
  const meUser = pnUser(input.meId);
  if (destUser && meUser && destUser === meUser) {
    const selfLid = toLidJid(input.meLid);
    if (selfLid) {
      return { destination, sendJid: selfLid, usedLid: true };
    }
  }

  if (input.lookupLid) {
    try {
      const mapped = toLidJid(await input.lookupLid(destination));
      if (mapped) {
        return { destination, sendJid: mapped, usedLid: true };
      }
    } catch {
      // Lookup failures must not block a PN send attempt.
    }
  }

  return { destination, sendJid: destination, usedLid: false };
}
