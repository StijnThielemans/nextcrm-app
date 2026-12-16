import { io } from "next/server";

import { getSeason, type Season } from "./season";

/** Season for this request. `io()` keeps `new Date()` out of a prerendered shell. */
export async function currentSeason(): Promise<Season> {
  await io();
  return getSeason();
}
