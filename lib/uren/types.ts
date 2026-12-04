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

export type Periode = "dag" | "week" | "maand";

export type Regeling = {
  mon: number | null;
  tue: number | null;
  wed: number | null;
  thu: number | null;
  fri: number | null;
  sat: number | null;
  sun: number | null;
};

export type PrestatieSpan = {
  from: string;
  to: string;
  minutes: number;
  minutesLabel: string;
};

export type PrestatieDag = {
  day: string;
  dayLabel: string;
  minutes: number | null;
  minutesLabel: string | null;
  spans: PrestatieSpan[];
  openSince: string | null;
  feestdag: string | null;
  vakantie: boolean;
  regelingMinutes: number | null;
  regelingLabel: string | null;
};

export type PrestatiePersoon = {
  userId: string;
  label: string;
  days: PrestatieDag[];
  totalMinutes: number | null;
  totalLabel: string | null;
  regelingMinutes: number | null;
  regelingLabel: string | null;
  openSince: string | null;
};

export type VakantieView = {
  id: string;
  userId: string;
  label: string;
  day: string;
  dayLabel: string;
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
  periode: Periode;
  anchor: string;
  periodeLabel: string;
  prevAnchor: string;
  nextAnchor: string;
  prestaties: PrestatiePersoon[];
  regeling: Regeling;
  vakanties: VakantieView[];
};
