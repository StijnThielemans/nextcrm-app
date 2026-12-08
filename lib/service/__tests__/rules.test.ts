import getDienstNaVerkoopMenuItem from "@/app/[locale]/(routes)/components/menu-items/DienstNaVerkoop";
import getPlanningMenuItem from "@/app/[locale]/(routes)/components/menu-items/Planning";
import {
  approvalDecision,
  approvalKey,
  assertProjectCustomer,
  executionProjectClosed,
  formatDuration,
  isOpenStatus,
  matchesBucket,
  openCount,
  plannedAppointment,
  projectBelongsToCustomer,
  projectPositionChoices,
  queueAfterSchedule,
  sameCustomerContact,
  scheduleWindow,
  sortOpenFirst,
  statusAfterApproval,
  statusAfterReturn,
  statusAfterSchedule,
} from "../rules";
import { ServiceError } from "../errors";

describe("dienst na verkoop rules", () => {
  it("keeps warranty out of the dossier status and starts approval at te beoordelen", () => {
    expect(statusAfterApproval("TE_BEOORDELEN")).toBe("WACHT_OP_PLANNING");
    expect(statusAfterApproval("GEPLAND")).toBe("GEPLAND");
    expect(isOpenStatus("TE_BEOORDELEN")).toBe(true);
    expect(isOpenStatus("AFGEROND")).toBe(false);
  });

  it("keeps a won execution project open in the service picker", () => {
    expect(executionProjectClosed("GEWONNEN")).toBe(false);
    expect(executionProjectClosed("VERLOREN")).toBe(true);
    expect(executionProjectClosed(null)).toBe(false);
  });

  it("refuses a project that belongs to another customer", () => {
    expect(projectBelongsToCustomer("acc-1", "acc-1")).toBe(true);
    expect(projectBelongsToCustomer("acc-2", "acc-1")).toBe(false);
    expect(projectBelongsToCustomer(null, "acc-1")).toBe(false);
    expect(() => assertProjectCustomer("acc-2", "acc-1")).toThrow(ServiceError);
  });

  it("suggests an existing customer on the same phone or email", () => {
    expect(sameCustomerContact({ email: "A@Thielemans.be", phone: "0470 12 34 56" }, { email: "a@thielemans.be", phone: "" })).toBe(true);
    expect(sameCustomerContact({ phone: "0470 12 34 56", mobile: null }, { email: "", phone: "+32 470 12 34 56" })).toBe(true);
    expect(sameCustomerContact({ email: "ander@example.com", phone: "03 123 45 67" }, { email: "nieuw@example.com", phone: "0470 00 00 00" })).toBe(false);
  });

  it("does not create a second intervention for the same approval", () => {
    const key = approvalKey({
      assignment: "Slot vervangen",
      durationMinutes: 90,
      street: "Kerkstraat 1",
      postalCode: "2000",
      city: "Antwerpen",
    });
    expect(approvalKey({
      assignment: "  slot   vervangen ",
      durationMinutes: 90,
      street: "kerkstraat 1",
      postalCode: "2000",
      city: "antwerpen",
    })).toBe(key);
    expect(approvalDecision("visit-1")).toEqual({ create: false, id: "visit-1" });
    expect(approvalDecision(null)).toEqual({ create: true, id: null });
    expect(approvalKey({ assignment: "Slot vervangen", durationMinutes: 60, street: "Kerkstraat 1", postalCode: "2000", city: "Antwerpen" })).not.toBe(key);
  });

  it("keeps the queue card until the schedule is saved", () => {
    const queue = [{ id: "a" }, { id: "b" }];
    expect(queueAfterSchedule(false, "a", queue).map((card) => card.id)).toEqual(["a", "b"]);
    expect(queueAfterSchedule(true, "a", queue).map((card) => card.id)).toEqual(["b"]);
    expect(scheduleWindow(8 * 60, 90)).toEqual({ start: 480, end: 570 });
    expect(scheduleWindow(18 * 60, 120)).toBeNull();
    expect(scheduleWindow(8 * 60, 10)).toBeNull();
  });

  it("puts open dossiers first and shows the planned visit apart from the follow-up date", () => {
    const rows = sortOpenFirst([
      { id: "closed", status: "AFGEROND" as const, reportedAt: "2026-12-04" },
      { id: "open-old", status: "TE_BEOORDELEN" as const, reportedAt: "2026-12-01" },
      { id: "open-new", status: "GEPLAND" as const, reportedAt: "2026-12-03" },
    ]);
    expect(rows.map((row) => row.id)).toEqual(["open-new", "open-old", "closed"]);
    expect(openCount(rows)).toBe(2);
    expect(plannedAppointment([
      { day: "2026-12-02", startMinutes: 8 * 60, status: "GEPLAND" },
      { day: "2026-12-10", startMinutes: 10 * 60, status: "GEPLAND" },
    ], "2026-12-04")).toBe("10 dec 2026 · 10:00");
    expect(formatDuration(90)).toBe("1 u 30 min");
  });

  it("filters the dashboard cards without mixing follow-up and the visit", () => {
    const today = "2026-12-04";
    const late = { status: "IN_BEHANDELING" as const, followUpDate: "2026-12-01", waiting: false };
    const due = { status: "TE_BEOORDELEN" as const, followUpDate: today, waiting: false };
    const waiting = { status: "WACHT_OP_PLANNING" as const, followUpDate: null, waiting: true };
    expect(matchesBucket(late, "telaat", today)).toBe(true);
    expect(matchesBucket(due, "vandaag", today)).toBe(true);
    expect(matchesBucket(due, "beoordelen", today)).toBe(true);
    expect(matchesBucket(waiting, "wacht", today)).toBe(true);
    expect(matchesBucket({ status: "AFGEROND", followUpDate: "2026-12-01", waiting: false }, "telaat", today)).toBe(false);
  });

  it("reuses numbered project positions and leaves the field free when there are none", () => {
    expect(projectPositionChoices([
      { annotations: [{ number: "0.2" }, { number: "0.1" }, { number: "  " }] },
      { annotations: [{ number: "0.1" }] },
    ])).toEqual(["0.1", "0.2"]);
    expect(projectPositionChoices(null)).toEqual([]);
    expect(projectPositionChoices([])).toEqual([]);
  });

  it("moves the dossier with the intervention and can return it to the queue", () => {
    expect(statusAfterSchedule("WACHT_OP_PLANNING")).toBe("GEPLAND");
    expect(statusAfterSchedule("GESLOTEN")).toBe("GESLOTEN");
    expect(statusAfterReturn("GEPLAND", false)).toBe("WACHT_OP_PLANNING");
    expect(statusAfterReturn("GEPLAND", true)).toBe("GEPLAND");
  });
});

describe("Dienst na verkoop menu", () => {
  it("sits as its own group under Planning and keeps the existing planning calendar", () => {
    const item = getDienstNaVerkoopMenuItem();
    expect(item.title).toBe("Dienst na verkoop");
    expect(item.items?.map((entry) => [entry.title, entry.url])).toEqual([
      ["Dashboard", "/dienst-na-verkoop"],
      ["Kaart", "/dienst-na-verkoop/kaart"],
      ["Alle dossiers", "/dienst-na-verkoop/dossiers"],
      ["Wachtlijst planning", "/dienst-na-verkoop/wachtlijst"],
    ]);
    expect(getPlanningMenuItem().items?.map((entry) => entry.url)).toContain("/planning/dienst-na-verkoop");
  });
});
