import {
  notesFromMeasurements,
  photoAnnotationsByName,
  planPagesToMeasure,
  raamfichesFromPayload,
  ramenNummers,
  renovationFichesFromPhotos,
  withFileAnnotations,
  withPhotoProjectNote,
  withProjectleaderNote,
} from "../raamfiches";
import type { PhotoAnnotation } from "../werffoto-numbering";

const plans = [
  { id: "plan-1", name: "plan.pdf" },
  { id: "gevel-1", name: "gevel.pdf" },
];

function photo(number: string): PhotoAnnotation {
  return {
    number,
    rect: [10, 20, 110, 160],
    points: [[10, 20], [110, 20], [110, 160], [10, 160]],
    label_x: 40,
    label_y: 70,
    label_centered: false,
  };
}

const payload = {
  format: "thielemans-raamstudio-project",
  selections: [
    {
      source: "plan.pdf",
      page_index: 0,
      rect: [0.1, 0.1, 0.9, 0.8],
      rect_unit: "normalized",
      kind: "Verdieping / grondplan",
      name: "Gelijkvloers",
    },
    {
      source: "gevel.pdf",
      page_index: 0,
      rect: [0.2, 0.2, 0.7, 0.9],
      rect_unit: "normalized",
      kind: "Gevel",
      name: "Voorgevel",
    },
  ],
  window_markers: [
    {
      number: "0.1",
      source: "C:/tekeningen/plan.pdf",
      page_index: 0,
      floor: "0",
      x: 0.3,
      y: 0.4,
      label_x: 0.3,
      label_y: 0.4,
      coord: "normalized",
      projectleader_note: "dorpel nazien",
    },
    {
      number: "0.2",
      source: "plan.pdf",
      page_index: 0,
      floor: "0",
      x: 0.6,
      y: 0.5,
      label_x: 0.6,
      label_y: 0.5,
      coord: "normalized",
    },
  ],
  facade_markers: [
    { number: "0.1", source: "gevel.pdf", page_index: 0, x: 0.4, y: 0.5, coord: "normalized" },
  ],
};

describe("raamfiches from a calculatie project", () => {
  const photos = [{
    documentId: "photo-1",
    name: "werf.jpg",
    url: "/api/documents/photo-1/file",
    annotations: [photo("0.2")],
  }];

  it("lists the stored windows and keeps each drawing on the file that holds it", () => {
    const fiches = raamfichesFromPayload(payload, plans, photos);

    expect(fiches.map((fiche) => fiche.number)).toEqual(["0.1", "0.2"]);
    expect(fiches.map((fiche) => fiche.ok)).toEqual([false, false]);
    expect(fiches[0]?.place).toBe("Gelijkvloers · p.1");
    expect(fiches[0]?.note).toBe("dorpel nazien");
    expect(fiches[0]?.situering).toMatchObject({ documentId: "plan-1", page: 1 });
    expect(fiches[0]?.situering?.marks.map((mark) => mark.number).sort()).toEqual(["0.1", "0.2"]);
    expect(fiches[0]?.detail?.clip.w).toBeLessThan(fiches[0]?.situering?.clip.w ?? 1);
    expect(fiches[0]?.detail?.clip.h).toBeLessThan(fiches[0]?.situering?.clip.h ?? 1);
    expect(fiches[0]?.facade).toMatchObject({ documentId: "gevel-1", page: 1 });
    expect(fiches[0]?.facade?.marks.some((mark) => mark.number === "0.1" && mark.active)).toBe(true);
    expect(fiches[0]?.photo).toBeNull();
    expect(fiches[1]?.photo).toMatchObject({
      documentId: "photo-1",
      marks: [expect.objectContaining({ number: "0.2", labelX: 40, labelY: 70, active: true })],
    });
    expect(fiches[0]?.calculatiePhoto).toBeNull();
    expect(fiches[0]?.projectPhoto).toBeNull();
    expect(fiches[1]?.facade).toBeNull();
    expect(fiches[1]?.note).toBe("");
  });

  it("marks a window OK when the checklist says so", () => {
    const fiches = raamfichesFromPayload({
      ...payload,
      placement_bundle: { post_install_checklist: [{ number: "0.1", ok: true, notes: "klaar" }] },
    }, plans, photos);
    expect(fiches.map((fiche) => fiche.ok)).toEqual([true, false]);
  });

  it("does not invent a window, a facade or a site photo", () => {
    const fiches = raamfichesFromPayload(payload, plans, []);
    expect(fiches.some((fiche) => fiche.number === "0.3")).toBe(false);
    expect(fiches[1]?.photo).toBeNull();
    expect(fiches[1]?.facade).toBeNull();
    expect(raamfichesFromPayload({ format: "thielemans-raamstudio-project" }, plans, photos)).toEqual([]);
  });

  it("shows a renovation number where the file puts it, without a plan or a site photo", () => {
    const fiches = raamfichesFromPayload({
      format: "thielemans-raamstudio-project",
      project_type: "Renovatie",
      renovation_measurements: [{ number: "0.1", width_mm: "1200", note: "maat uit calculatie" }],
      renovation_photos: [{ name: "werf-calculatie.jpeg", annotations: [{ number: "0.1" }] }],
    }, plans, photos);

    expect(fiches).toHaveLength(1);
    expect(fiches[0]).toMatchObject({
      number: "0.1",
      place: "werf-calculatie.jpeg",
      note: "",
      situering: null,
      detail: null,
      facade: null,
      photo: null,
      calculatiePhoto: null,
      projectPhoto: null,
    });
  });

  it("keeps nieuwbouw on six drawings and puts renovation on the two stored photos", () => {
    const calc = {
      documentId: "calc",
      name: "calc.jpg",
      url: "/api/documents/calc/file",
      folder: "offerte" as const,
      annotations: [photo("0.1")],
    };
    const leader = {
      documentId: "leader",
      name: "leader.jpg",
      url: "/api/documents/leader/file",
      folder: "projectleiding" as const,
      annotations: [photo("0.1")],
    };
    const renovatie = raamfichesFromPayload({
      project_type: "Renovatie",
      renovation_measurements: [{ number: "0.1", projectleader_note: "dorpel" }],
      renovation_photos: [{ name: "calc.jpg", annotations: [photo("0.1")] }],
      report_photos: [{ name: "calc.jpg", annotations: [photo("0.1")] }],
    }, plans, [calc, leader]);

    expect(renovatie[0]?.situering).toBeNull();
    expect(renovatie[0]?.detail).toBeNull();
    expect(renovatie[0]?.facade).toBeNull();
    expect(renovatie[0]?.photo).toBeNull();
    expect(renovatie[0]?.calculatiePhoto?.documentId).toBe("calc");
    expect(renovatie[0]?.calculatiePhoto?.marks.some((mark) => mark.number === "0.1" && mark.active)).toBe(true);
    expect(renovatie[0]?.projectPhoto?.documentId).toBe("leader");
    expect(renovatie[0]?.note).toBe("dorpel");
  });

  it("places a PDF-point marker only when the page size is known", () => {
    const pointed = {
      format: "thielemans-raamstudio-project",
      window_markers: [{ number: "1.1", source: "plan.pdf", page_index: 0, x: 300, y: 400 }],
    };
    const missing = raamfichesFromPayload(pointed, plans, []);
    expect(missing[0]?.situering?.marks).toEqual([]);
    expect(missing[0]?.detail).toBeNull();

    const placed = raamfichesFromPayload(pointed, plans, [], new Map([["plan-1:0", { width: 1000, height: 1000 }]]));
    expect(placed[0]?.situering?.marks[0]).toMatchObject({ number: "1.1", x: 0.3, y: 0.4 });
    expect(placed[0]?.detail).not.toBeNull();
    expect(planPagesToMeasure(pointed, plans)).toEqual([{ documentId: "plan-1", page: 1 }]);
    expect(planPagesToMeasure(payload, plans)).toEqual([]);
  });

  it("saves a remark on the stored window and refuses an unknown number", () => {
    const saved = withProjectleaderNote(payload, "0.2", "dorpel op -40");
    expect(saved?.window_markers).toEqual([
      payload.window_markers[0],
      { ...payload.window_markers[1], projectleader_note: "dorpel op -40" },
    ]);
    expect(withProjectleaderNote(payload, "9.9", "nieuw")).toBeNull();
    expect(Array.isArray(saved?.window_markers) ? saved.window_markers : []).toHaveLength(2);

    const renovation = {
      renovation_measurements: [{ number: "0.1", note: "maat" }],
    };
    const noted = withProjectleaderNote(renovation, "0.1", "nakijken");
    expect(noted?.renovation_measurements).toEqual([
      { number: "0.1", note: "maat", projectleader_note: "nakijken" },
    ]);
    expect(withProjectleaderNote(renovation, "0.2", "ergens")).toBeNull();
  });

  it("bouwt renovatie-fiches uit de genummerde werffoto's en laat nieuwbouw op het grondplan", () => {
    const calc = {
      documentId: "calc",
      name: "calc.jpg",
      url: "/api/documents/calc/file",
      folder: "offerte" as const,
      annotations: [photo("0.1")],
    };
    const other = {
      documentId: "other",
      name: "other.jpg",
      url: "/api/documents/other/file",
      folder: "offerte" as const,
      annotations: [photo("0.2")],
    };
    const leader = {
      documentId: "leader",
      name: "leader.jpg",
      url: "/api/documents/leader/file",
      folder: "projectleiding" as const,
      annotations: [photo("0.1")],
    };
    const notes = notesFromMeasurements({
      renovation_measurements: [
        { number: "0.1", projectleader_note: "dorpel" },
        { number: "0.3", note: "maat uit calculatie" },
      ],
    });
    const renovatie = renovationFichesFromPhotos([calc, other, leader], notes, new Set(["0.1"]));

    expect(renovatie.map((fiche) => fiche.number)).toEqual(["0.1", "0.2", "0.3"]);
    expect(renovatie[0]).toMatchObject({
      place: "calc.jpg",
      note: "dorpel",
      ok: true,
      situering: null,
      detail: null,
      facade: null,
      photo: null,
    });
    expect(renovatie[0]?.calculatiePhoto?.documentId).toBe("calc");
    expect(renovatie[0]?.calculatiePhoto?.url).toBe("/api/documents/calc/file");
    expect(renovatie[0]?.projectPhoto?.documentId).toBe("leader");
    expect(renovatie[0]?.calculatiePhoto?.marks.some((mark) => mark.number === "0.2")).toBe(false);
    expect(renovatie[1]?.calculatiePhoto?.documentId).toBe("other");
    expect(renovatie[1]?.projectPhoto).toBeNull();
    expect(renovatie[2]).toMatchObject({
      note: "",
      calculatiePhoto: null,
      projectPhoto: null,
      place: "Renovatie",
    });

    const filled = withFileAnnotations(
      [{ ...calc, annotations: [] }, { ...other, documentId: "los", name: "los.jpg", annotations: [photo("0.2")] }],
      photoAnnotationsByName({ photos: [{ name: "calc.jpg", annotations: [photo("0.1")] }, { name: "verzonnen.jpg", annotations: [photo("9.9")] }] }),
    );
    expect(filled).toHaveLength(2);
    expect(filled[0]?.annotations).toEqual([photo("0.1")]);
    expect(filled[1]?.annotations).toEqual([photo("0.2")]);
    expect(filled.some((item) => item.name === "verzonnen.jpg")).toBe(false);

    const nieuwbouw = raamfichesFromPayload(payload, plans, [calc, leader]);
    expect(nieuwbouw[0]?.situering?.documentId).toBe("plan-1");
    expect(nieuwbouw[0]?.calculatiePhoto).toBeNull();
    expect(nieuwbouw[0]?.projectPhoto).toBeNull();
    expect(nieuwbouw.some((fiche) => fiche.number === "0.3")).toBe(false);
  });

  it("schrijft de opmerking in het fotoproject zonder de foto's te vervangen", () => {
    const photos = [{ name: "calc.jpg", annotations: [photo("0.1")] }];
    const stored = {
      photos,
      renovation_measurements: [{ number: "0.1", width_mm: "1200", note: "maat" }],
    };
    const saved = withPhotoProjectNote(stored, "0.1", "dorpel");
    expect(saved?.photos).toBe(photos);
    expect(saved?.renovation_measurements).toEqual([
      { number: "0.1", width_mm: "1200", note: "maat", projectleader_note: "dorpel" },
    ]);
    expect(withPhotoProjectNote(stored, "9.9", "nieuw")).toBeNull();
    const added = withPhotoProjectNote(stored, "0.2", "nakijken", ["0.2"]);
    expect(added?.photos).toBe(photos);
    expect(added?.renovation_measurements).toEqual([
      { number: "0.1", width_mm: "1200", note: "maat" },
      { number: "0.2", projectleader_note: "nakijken" },
    ]);
  });

  it("keeps fiche, checklist and vordering lines on the same number", () => {
    expect(ramenNummers(
      [{ number: "0.2" }, { number: "0.1" }],
      [{ number: "0.1" }, { number: "0.3" }],
      [{ nummer: "0.1" }, { nummer: "0.4" }],
    )).toEqual(["0.2", "0.1", "0.3", "0.4"]);
  });
});
