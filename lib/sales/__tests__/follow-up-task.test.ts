import { SalesError } from "../errors";
import {
  followUpTags,
  isFollowUpTask,
  parseFollowUpQuoteId,
  parseFollowUpStatus,
  parseFollowUpTitle,
  quoteIdFromTags,
} from "../follow-up-task";

const QUOTE = "11111111-1111-4111-8111-111111111111";

describe("follow-up task fields", () => {
  it("keeps a trimmed title and rejects an empty or oversized one", () => {
    expect(parseFollowUpTitle("  Bel de klant  ")).toBe("Bel de klant");
    expect(() => parseFollowUpTitle("  ")).toThrow(SalesError);
    expect(() => parseFollowUpTitle("a".repeat(201))).toThrow(SalesError);
  });

  it("accepts only the existing task statuses", () => {
    expect(parseFollowUpStatus("ACTIVE")).toBe("ACTIVE");
    expect(parseFollowUpStatus("PENDING")).toBe("PENDING");
    expect(parseFollowUpStatus("COMPLETE")).toBe("COMPLETE");
    expect(() => parseFollowUpStatus("GEWONNEN")).toThrow(SalesError);
    expect(() => parseFollowUpStatus("VERLOREN")).toThrow(SalesError);
    expect(() => parseFollowUpStatus("")).toThrow(SalesError);
  });

  it("links a quote by its id and leaves a dossier task without one", () => {
    expect(parseFollowUpQuoteId("")).toBeNull();
    expect(parseFollowUpQuoteId(QUOTE)).toBe(QUOTE);
    expect(() => parseFollowUpQuoteId("OFF-2026-0014")).toThrow(SalesError);
  });

  it("ignores tasks that are not a sales follow-up", () => {
    expect(isFollowUpTask(null)).toBe(false);
    expect(isFollowUpTask(["sales-follow-up"])).toBe(false);
    expect(isFollowUpTask({ kind: "cadence" })).toBe(false);
    const tags = followUpTags(QUOTE);
    expect(isFollowUpTask(tags)).toBe(true);
    expect(quoteIdFromTags(tags)).toBe(QUOTE);
    expect(quoteIdFromTags(followUpTags(null))).toBeNull();
  });
});
