import type { PhotoAnnotation } from "../werffoto-numbering";
import { renovationDraft, renovationRecords } from "../renovation-calculatie";

const annotation: PhotoAnnotation = {
  number: "0.1",
  rect: [10, 20, 40, 80],
  points: [[10, 20], [40, 20], [40, 80], [10, 80]],
  label_x: 25,
  label_y: 50,
  label_centered: true,
};

describe("calculatie renovatie save", () => {
  it("keeps an empty size empty and stores the typed size and the placed label", () => {
    const saved = renovationRecords({
      photos: [
        { name: "calc.jpg", annotations: [annotation] },
        { name: "leeg.jpg", annotations: [] },
      ],
      measures: [
        { number: "0.1", windowType: "Deur", widthMm: "1000", heightMm: "", note: "" },
        { number: "9.9", windowType: "Anders", widthMm: "1", heightMm: "1", note: "niet op een foto" },
      ],
      labels: [
        { photoName: "calc.jpg", text: "Renodorpel", category: "Onderaansluiting", x: 12, y: 40 },
        { photoName: "calc.jpg", text: "   ", category: "Extra", x: 1, y: 1 },
      ],
    });

    expect(saved.project_type).toBe("Renovatie");
    expect(saved.renovation_photos.map((photo) => photo.name)).toEqual(["calc.jpg"]);
    expect(saved.renovation_windows).toEqual([
      { number: "0.1", photo_name: "calc.jpg", renovation: true, annotation },
    ]);
    expect(saved.renovation_measurements).toEqual([
      {
        number: "0.1",
        window_type: "Deur",
        width_mm: "1000",
        height_mm: "",
        note: "",
        complete: false,
        manual: false,
      },
    ]);
    expect(saved.renovation_photos[0]?.info_labels).toEqual([
      { text: "Renodorpel", category: "Onderaansluiting", x: 12, y: 40 },
    ]);
    expect(renovationDraft({
      renovation_measurements: saved.renovation_measurements,
      renovation_photos: saved.renovation_photos,
    }).measures[0]).toMatchObject({ number: "0.1", widthMm: "1000", heightMm: "" });
  });
});
