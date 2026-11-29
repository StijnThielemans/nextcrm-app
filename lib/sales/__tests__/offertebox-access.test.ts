import { canSeeSharedOffertebox, offerteboxRowVisible } from "../offertebox-access";

const seller = { id: "s", role: "user", name: "Haegeman Robbe" };
const leader = { id: "p", role: "user", name: "Van Holder Jens" };
const admin = { id: "a", role: "admin", name: "Admin" };

describe("offertebox visibility", () => {
  it("keeps the shared box for sellers and admins", () => {
    expect(canSeeSharedOffertebox(seller)).toBe(true);
    expect(canSeeSharedOffertebox(admin)).toBe(true);
    expect(canSeeSharedOffertebox(leader)).toBe(false);
    expect(canSeeSharedOffertebox({ id: "x", role: "partner" })).toBe(false);
  });

  it("shows a linked mail only when the dossier is readable", () => {
    const readable = new Set(["own"]);
    expect(offerteboxRowVisible(seller, { dossierId: "own" }, readable)).toBe(true);
    expect(offerteboxRowVisible(seller, { dossierId: "other" }, readable)).toBe(false);
    expect(offerteboxRowVisible(leader, { dossierId: null }, readable)).toBe(false);
    expect(offerteboxRowVisible(seller, { dossierId: null }, readable)).toBe(true);
  });
});
