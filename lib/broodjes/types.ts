export type BroodjesLine = {
  key: string;
  name: string;
  sandwich: string;
};

export type BroodjesPersonRow = {
  key: string;
  name: string;
  userId: string | null;
  custom: boolean;
  customId: string | null;
  sandwich: string;
};

export type BroodjesHistoryRow = {
  friday: string;
  label: string;
  name: string;
};

export type BroodjesPick = {
  key: string;
  name: string;
};

export type BroodjesBoard = {
  friday: string;
  fridayLabel: string;
  viewerKey: string;
  people: BroodjesPersonRow[];
  history: BroodjesHistoryRow[];
  currentPick: BroodjesPick | null;
  lineup: BroodjesLine[];
};

export type BroodjesSpin = {
  key: string;
  name: string;
  order: string[];
  lines: BroodjesLine[];
  board: BroodjesBoard;
};

export type BroodjesSpinEntry = {
  key: string;
  sandwich: string;
};
