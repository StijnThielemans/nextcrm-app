export type BroodjesPersonRow = {
  id: string | null;
  name: string;
  custom: boolean;
};

export type BroodjesHistoryRow = {
  friday: string;
  label: string;
  name: string;
};

export type BroodjesBoard = {
  friday: string;
  fridayLabel: string;
  people: BroodjesPersonRow[];
  history: BroodjesHistoryRow[];
  currentPick: string | null;
};

export type BroodjesSpin = {
  name: string;
  order: string[];
  board: BroodjesBoard;
};
