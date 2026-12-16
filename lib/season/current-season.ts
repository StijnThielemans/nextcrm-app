import { connection } from "next/server";

import { getSeason, type Season } from "./season";

/**
 * Season for this request.
 * `connection()` is the Next 16.4 export that keeps `new Date()` on the request.
 * `io` is not a function on this Next version, so it must not be called.
 */
export async function currentSeason(): Promise<Season> {
  await connection();
  return getSeason();
}
