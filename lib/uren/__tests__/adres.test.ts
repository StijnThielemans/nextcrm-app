import { pickClockLocation, placeForClockIn, readableAddress, reverseGeocode, shownAddress } from "@/lib/uren/address";

const GROTE_MARKT = { latitude: 50.84673, longitude: 4.35247 };

describe("inklokadres", () => {
  it("zet coördinaten om naar een leesbaar adres", async () => {
    const address = await reverseGeocode(GROTE_MARKT, async () =>
      Response.json({
        address: {
          house_number: "29",
          road: "Grote Markt",
          city: "Brussel",
          postcode: "1000",
          country: "België",
        },
      }),
    );
    expect(address).toBe("Grote Markt 29, 1000 Brussel");
    expect(shownAddress("in", address)).toBe("Grote Markt 29, 1000 Brussel");
    expect(shownAddress("out", address)).toBeNull();
  });

  it("gebruikt de inkloklocatie en anders de browserlocatie", async () => {
    const seen: { latitude: number; longitude: number }[] = [];
    const lookup = async (point: { latitude: number; longitude: number }) => {
      seen.push(point);
      return readableAddress({ road: "Korenmarkt", house_number: "1", postcode: "9000", city: "Gent" });
    };
    const fromClock = await placeForClockIn("in", { latitude: 51.0543, longitude: 3.7174 }, GROTE_MARKT, lookup);
    expect(fromClock).toEqual({ latitude: 51.0543, longitude: 3.7174, address: "Korenmarkt 1, 9000 Gent" });

    const fromBrowser = await placeForClockIn("in", null, GROTE_MARKT, lookup);
    expect(fromBrowser?.address).toBe("Korenmarkt 1, 9000 Gent");
    expect(fromBrowser?.latitude).toBe(GROTE_MARKT.latitude);
    expect(seen.map((point) => point.latitude)).toEqual([51.0543, GROTE_MARKT.latitude]);
    expect(pickClockLocation(null, null)).toBeNull();
  });

  it("verzint geen adres zonder locatie", async () => {
    expect(readableAddress(null)).toBeNull();
    expect(readableAddress({})).toBeNull();
    let called = false;
    const place = await placeForClockIn("in", { latitude: Number.NaN, longitude: 4 }, null, async () => {
      called = true;
      return "Verzonnenstraat 1";
    });
    expect(place).toBeNull();
    expect(called).toBe(false);
    const failed = await placeForClockIn("in", GROTE_MARKT, null, async () => null);
    expect(failed).toEqual({ ...GROTE_MARKT, address: null });
    expect(shownAddress("in", failed?.address)).toBeNull();
  });
});
