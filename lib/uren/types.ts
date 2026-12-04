/** Stempelsoort. Zelfde toetsen als Opentakt Zeit op een Datafox-klok. */
export type PunchKind = "in" | "out" | "break_start" | "break_end";

export type PunchSource = "terminal" | "phone" | "desktop";

export type Presence = "away" | "in" | "break";

export type PunchUser = {
  id: string;
  name: string | null;
  email: string;
};

export type StoredPunch = {
  id: string;
  userId: string;
  kind: PunchKind;
  serverTime: Date;
  deviceTime: Date | null;
  source: PunchSource;
  clientEventId: string;
  note: string | null;
};

export type UrenPunchView = {
  id: string;
  userId: string;
  label: string;
  kind: PunchKind;
  source: PunchSource;
  at: string;
  day: string;
  timeLabel: string;
};

export type UrenPerson = {
  id: string;
  label: string;
  transponder: string;
};

export type UrenBoard = {
  viewerName: string;
  presence: Presence;
  allowed: PunchKind[];
  punches: UrenPunchView[];
  isAdmin: boolean;
  /** Alleen voor een beheerder: of DATAFOX_SECRET op de server staat. */
  terminalReady: boolean;
  people: UrenPerson[];
  recent: UrenPunchView[];
};
