/** One sent quote on a dossier. Several may be won at the same time. */
export type QuoteWinState = {
  id: string;
  sent: boolean;
  priced: boolean;
  /** The dossier's accepted quote. Its stored total stays the header amount. */
  accepted: boolean;
  /** Won on its own, without taking the accepted slot from another quote. */
  markedWon: boolean;
};

export type QuoteWinError = "missing" | "notSent" | "noPrice";

export function quoteIsWon(quote: QuoteWinState): boolean {
  return quote.accepted || quote.markedWon;
}

/**
 * Marking or clearing one quote leaves every other quote as it was.
 * The accepted quote stays put while it is still won, so its amount does not move.
 * Clearing the accepted quote hands that slot to another quote that is still won.
 */
export function applyQuoteWin(
  quotes: QuoteWinState[],
  quoteId: string,
  won: boolean,
  options: { requireSent: boolean },
): { quotes: QuoteWinState[]; error?: QuoteWinError } {
  const target = quotes.find((quote) => quote.id === quoteId);
  if (!target) return { quotes, error: "missing" };
  if (!won) {
    const cleared = quotes.map((quote) =>
      quote.id === quoteId ? { ...quote, accepted: false, markedWon: false } : quote,
    );
    if (cleared.some((quote) => quote.accepted)) return { quotes: cleared };
    const promote = cleared.find((quote) => quote.markedWon);
    if (!promote) return { quotes: cleared };
    return {
      quotes: cleared.map((quote) => (quote.id === promote.id ? { ...quote, accepted: true } : quote)),
    };
  }
  if (options.requireSent && !target.sent) return { quotes, error: "notSent" };
  if (!target.priced) return { quotes, error: "noPrice" };
  const anyAccepted = quotes.some((quote) => quote.accepted);
  return {
    quotes: quotes.map((quote) => {
      if (quote.id !== quoteId) return quote;
      return { ...quote, markedWon: true, accepted: quote.accepted || !anyAccepted };
    }),
  };
}

/** Gewonnen while at least one quote is won. The last clear returns to Offerte verstuurd. */
export function statusAfterWins(status: string | null, quotes: QuoteWinState[]): string | null {
  if (quotes.some(quoteIsWon)) return "GEWONNEN";
  if (status === "GEWONNEN") return "OFFERTE_VERSTUURD";
  return status;
}

export type RemainingQuoteWin = {
  id: string;
  won: boolean;
  priced: boolean;
};

/**
 * After a quote is removed. A won dossier stays won only while another quote
 * still has a stored gross total. Otherwise won_at and the accepted quote go.
 * A dossier that is not won does not become won because a quote disappeared.
 */
export function winsAfterQuoteRemoved(
  status: string | null,
  acceptedQuoteId: string | null,
  removedQuoteId: string,
  remaining: RemainingQuoteWin[],
): { status: string | null; acceptedQuoteId: string | null; clearWonQuoteIds: string[] } {
  const kept = remaining.filter((quote) => quote.id !== removedQuoteId);
  if (status !== "GEWONNEN") {
    return {
      status,
      acceptedQuoteId: acceptedQuoteId === removedQuoteId ? null : acceptedQuoteId,
      clearWonQuoteIds: [],
    };
  }
  const acceptedStillPriced =
    acceptedQuoteId != null &&
    acceptedQuoteId !== removedQuoteId &&
    kept.some((quote) => quote.id === acceptedQuoteId && quote.priced);
  const pricedWon = kept.filter((quote) => quote.priced && (quote.won || quote.id === acceptedQuoteId));
  const nextAccepted = acceptedStillPriced ? acceptedQuoteId : (pricedWon[0]?.id ?? null);
  const states: QuoteWinState[] = kept.map((quote) => ({
    id: quote.id,
    sent: true,
    priced: quote.priced,
    accepted: quote.id === nextAccepted,
    markedWon: Boolean(quote.priced && quote.won && quote.id !== nextAccepted),
  }));
  const nextStatus = statusAfterWins(status, states);
  const stillWon = nextStatus === "GEWONNEN";
  return {
    status: nextStatus,
    acceptedQuoteId: stillWon ? nextAccepted : null,
    clearWonQuoteIds: kept.filter((quote) => quote.won && (!stillWon || !quote.priced)).map((quote) => quote.id),
  };
}
