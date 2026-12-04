import { belgianHolidays, easterSunday, holidayName, holidaysOnDays } from "@/lib/feestdagen/belgie";

describe("Belgische feestdagen", () => {
  it("rekent Pasen 2026 en de wettelijke dagen", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    const days = belgianHolidays(2026);
    expect(days).toHaveLength(10);
    expect(days.map((item) => `${item.day} ${item.name}`)).toEqual([
      "2026-01-01 Nieuwjaar",
      "2026-04-06 Paasmaandag",
      "2026-05-01 Dag van de Arbeid",
      "2026-05-14 Onze-Lieve-Heer-Hemelvaart",
      "2026-05-25 Pinkstermaandag",
      "2026-07-21 Nationale feestdag",
      "2026-08-15 Onze-Lieve-Vrouw-Hemelvaart",
      "2026-11-01 Allerheiligen",
      "2026-11-11 Wapenstilstand",
      "2026-12-25 Kerstmis",
    ]);
  });

  it("zet alleen de feestdagen van de zichtbare dagen bovenaan", () => {
    expect(holidaysOnDays(["2026-07-20", "2026-07-21", "2026-07-22"]).map((item) => item.name)).toEqual([
      "Nationale feestdag",
    ]);
    expect(holidayName("2026-07-20")).toBeNull();
    expect(holidaysOnDays(["2026-07-13", "2026-07-14", "2026-07-15", "2026-07-16", "2026-07-17"])).toEqual([]);
  });
});
