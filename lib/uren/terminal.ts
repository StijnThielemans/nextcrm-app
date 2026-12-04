import { timingSafeEqual } from "node:crypto";
import { applyBooking, type PunchStore } from "@/lib/uren/apply";
import {
  ackBody,
  flattenParams,
  parseBadge,
  parseKind,
  parseTimestamp,
  personLabel,
  terminalEventId,
  terminalLine,
} from "@/lib/uren/protocol";
import { KIND_LABELS } from "@/lib/uren/state";

export function secretOk(secret: string, provided: string): boolean {
  const expected = secret.trim();
  const got = provided.trim();
  if (!expected || !got) return false;
  const left = Buffer.from(got);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Antwoord voor de Datafox-klok. HTTP 2xx en een body die met df_api=1 begint,
 * anders blijft het toestel dezelfde boeking opnieuw sturen.
 */
export async function decideTerminal(args: {
  params: Record<string, string>;
  store: PunchStore;
  secret: string;
  providedKey: string;
  now?: Date;
}): Promise<{ status: number; body: string }> {
  const now = args.now ?? new Date();
  if (!args.secret.trim()) {
    return { status: 503, body: "df_api=1&df_msg=Klok%20niet%20geconfigureerd,5,2,0" };
  }
  if (!secretOk(args.secret, args.providedKey)) {
    return { status: 200, body: ackBody({ df_msg: "Toegang geweigerd,5,2,0", df_beep: "2" }, now) };
  }

  const params = flattenParams(args.params);
  const table = (params.df_table || params.table || "").trim().toLowerCase();
  if (table === "alive" || table === "info" || params.df_type === "kvp") {
    return { status: 200, body: ackBody(undefined, now) };
  }

  const badge = parseBadge(params);
  const kind = parseKind(params);
  if (!badge && !kind) return { status: 200, body: ackBody(undefined, now) };
  if (!badge || !kind) {
    return { status: 200, body: ackBody({ df_msg: "Ongeldige boeking,5,2,0", df_beep: "2" }, now) };
  }

  const deviceTime = parseTimestamp(params);
  const result = await applyBooking(args.store, {
    badge,
    kind,
    deviceTime,
    eventId: terminalEventId(params, badge, kind, deviceTime),
    source: "terminal",
    now,
  });

  if (result.outcome === "unknown") {
    return { status: 200, body: ackBody({ df_msg: "Onbekende badge,5,2,0", df_beep: "2" }, now) };
  }
  if (result.outcome === "invalid") {
    return { status: 200, body: ackBody({ df_msg: "Ongeldige boeking,5,2,0", df_beep: "2" }, now) };
  }
  if (result.outcome === "conflict") {
    const detail = result.detail.slice(0, 80);
    return { status: 200, body: ackBody({ df_msg: `${detail},6,2,0`, df_beep: "2" }, now) };
  }

  const name = terminalLine(result.user ? personLabel(result.user.name, result.user.email) : "OK") || "OK";
  const label = result.kind ? KIND_LABELS[result.kind] : "OK";
  return {
    status: 200,
    body: ackBody({ df_msg: `${name}\\r${label},4,1,0`, df_beep: "1" }, now),
  };
}
