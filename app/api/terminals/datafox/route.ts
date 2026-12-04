import { NextResponse } from "next/server";
import { terminalStore } from "@/lib/uren/data";
import { decideTerminal } from "@/lib/uren/terminal";

export const dynamic = "force-dynamic";

function latin1(body: string, status: number) {
  return new NextResponse(Buffer.from(body, "latin1"), {
    status,
    headers: { "Content-Type": "text/html; charset=ISO-8859-1" },
  });
}

async function readParams(req: Request): Promise<Record<string, string>> {
  const url = new URL(req.url);
  const data: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    data[key] = value;
  });
  if (req.method === "GET" || req.method === "HEAD") return data;
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length === 0) return data;
  const ctype = (req.headers.get("content-type") || "").toLowerCase();
  if (ctype.includes("json")) {
    try {
      const parsed = JSON.parse(raw.toString("utf8")) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed)) {
          if (value != null) data[key] = String(value);
        }
      }
    } catch {
      // Geen JSON. De klok stuurt een formulier.
    }
  } else {
    const text = raw.toString("latin1");
    const form = new URLSearchParams(text);
    form.forEach((value, key) => {
      data[key] = value;
    });
  }
  return data;
}

async function handle(req: Request) {
  const params = await readParams(req);
  const headerKey = req.headers.get("x-datafox-key") || "";
  const result = await decideTerminal({
    params,
    store: terminalStore(),
    secret: process.env.DATAFOX_SECRET || "",
    providedKey: params.k || params.key || headerKey,
  });
  return latin1(result.body, result.status);
}

export function GET(req: Request) {
  return handle(req);
}

export function POST(req: Request) {
  return handle(req);
}
