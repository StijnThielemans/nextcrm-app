import {
  addOpening,
  annotationCenter,
  applyNumber,
  calculationWindowNumbers,
  checklistLines,
  fitZoom,
  isHeicWerffotoName,
  isWerffotoFileName,
  parseWerffotoNumberingPayload,
  sitePhotoWindowNumbers,
  werffotoDisplayQuery,
  werffotoPdfPayload,
  wheelZoom,
  labelRadius,
  photoNumberPercent,
  placePhotoBadges,
  moveLabel,
  moveOpeningCorner,
  nextNumber,
  photoPoint,
  mergeWerffotoPhotos,
  scopeNumbered,
  numberingToSave,
  parseAnnotation,
  photosFromDocuments,
  werffotoVisibleInScope,
  WERFFOTO_NUMBER_RE,
  ZOOM_MAX,
  ZOOM_MIN,
} from "../werffoto-numbering";

describe("werffoto file names", () => {
  it("keeps the desktop image extensions and skips other Bestanden", () => {
    expect(isWerffotoFileName("werf.JPG")).toBe(true);
    expect(isWerffotoFileName("werf.jpeg")).toBe(true);
    expect(isWerffotoFileName("werf.png")).toBe(true);
    expect(isWerffotoFileName("werf.bmp")).toBe(true);
    expect(isWerffotoFileName("werf.tif")).toBe(true);
    expect(isWerffotoFileName("werf.tiff")).toBe(true);
    expect(isWerffotoFileName("werf.webp")).toBe(true);
    expect(isWerffotoFileName("20260112_IOS.HEIC")).toBe(true);
    expect(isWerffotoFileName("foto.heif")).toBe(true);
    expect(isHeicWerffotoName("20260112_IOS.HEIC")).toBe(true);
    expect(isHeicWerffotoName("werf.jpg")).toBe(false);
    expect(werffotoDisplayQuery("20260112_IOS.heic")).toBe("?display=jpeg");
    expect(werffotoDisplayQuery("werf.jpg")).toBe("");
    expect(isWerffotoFileName("plan.pdf")).toBe(false);
    expect(isWerffotoFileName("foto.gif")).toBe(false);
    expect(isWerffotoFileName("RaamStudio.tc-raam")).toBe(false);
  });
});

describe("next raamnummer", () => {
  it("follows MainWindow.next_number", () => {
    expect(nextNumber("", "0")).toBe("0.1");
    expect(nextNumber("0.1", "0")).toBe("0.2");
    expect(nextNumber("0.2a", "0")).toBe("0.2b");
    expect(nextNumber("0.2A", "0")).toBe("0.2b");
    expect(nextNumber("0.2z", "0")).toBe("0.3");
    expect(nextNumber("0.2Z", "0")).toBe("0.3");
    expect(nextNumber("-1.3b", "-1")).toBe("-1.3c");
    expect(nextNumber("P0.1", "0")).toBe("P0.2");
    expect(nextNumber("0.9", "0")).toBe("0.10");
    expect(nextNumber("0.01", "0")).toBe("0.2");
    expect(nextNumber("abc", "1")).toBe("1.1");
    expect(nextNumber("", "2")).toBe("2.1");
    expect(nextNumber("", "-1")).toBe("-1.1");
  });

  it("accepts the same numbers as NUMBER_RE", () => {
    for (const number of ["0.1", "0.2a", "-1.3b", "P0.1", "A-1.3"]) {
      expect(WERFFOTO_NUMBER_RE.test(number)).toBe(true);
    }
    expect(WERFFOTO_NUMBER_RE.test("1")).toBe(false);
    expect(WERFFOTO_NUMBER_RE.test("0.1ab")).toBe(false);
    expect(applyNumber(" 0.2a ")).toEqual({ ok: true, number: "0.2a" });
    expect(applyNumber("raam")).toEqual({ ok: false });
  });
});

describe("fotozoom", () => {
  it("zooms in when the wheel moves up and out when it moves down", () => {
    expect(wheelZoom(1, -1)).toBeCloseTo(1.2);
    expect(wheelZoom(1.2, 1)).toBeCloseTo(1);
    expect(wheelZoom(0.01, 1)).toBe(0.08);
    expect(wheelZoom(3, -1)).toBe(3);
  });
});

describe("opening annotation", () => {
  const points: [number, number][] = [
    [10, 20],
    [110, 20],
    [110, 80],
    [10, 80],
  ];

  it("puts the label in the centre and steps the next number", () => {
    const added = addOpening({ number: "0.1", floor: "", width: 400, height: 300, points });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.annotation.rect).toEqual([10, 20, 110, 80]);
    expect(added.annotation.number).toBe("0.1");
    expect(added.annotation.label_centered).toBe(true);
    expect(added.annotation.label_x).toBe(60);
    expect(added.annotation.label_y).toBe(50);
    expect(added.nextNumber).toBe("0.2");
    expect(annotationCenter({ rect: [0, 0, 10, 20] })).toEqual([5, 10]);
  });

  it("rejects a number outside the desktop pattern and a short polygon", () => {
    expect(addOpening({ number: "1", floor: "0", width: 10, height: 10, points }).ok).toBe(false);
    expect(addOpening({ number: "0.1", floor: "0", width: 10, height: 10, points: [[0, 0], [1, 1]] }).ok).toBe(false);
  });

  it("clamps a new label to the photo and a dragged label to the far edge", () => {
    const added = addOpening({
      number: "0.1",
      floor: "0",
      width: 30,
      height: 30,
      points: [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.annotation.label_x).toBe(29);
    expect(added.annotation.label_y).toBe(29);
    const moved = moveLabel(added.annotation, 50, -10, 30, 30);
    expect(moved.label_centered).toBe(false);
    expect(moved.label_x).toBe(30);
    expect(moved.label_y).toBe(19);
  });

  it("centres a stored label that has no label_centered flag", () => {
    const parsed = parseAnnotation({
      rect: [0, 0, 10, 10],
      number: "0.1",
      points: [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
    });
    expect(parsed?.label_centered).toBe(true);
    expect(parsed?.label_x).toBe(5);
    expect(parsed?.label_y).toBe(5);
  });
});

describe("opening corner drag", () => {
  const annotation = {
    rect: [10, 20, 110, 80] as [number, number, number, number],
    number: "0.1",
    points: [
      [10, 20],
      [110, 20],
      [110, 80],
      [10, 80],
    ] as [number, number][],
    label_x: 60,
    label_y: 50,
    label_centered: true,
  };

  it("moves one corner in photo pixels and refreshes the bounds", () => {
    const moved = moveOpeningCorner(annotation, 2, 150, 90, 400, 300);
    expect(moved.points).toEqual([
      [10, 20],
      [110, 20],
      [150, 90],
      [10, 80],
    ]);
    expect(moved.rect).toEqual([10, 20, 150, 90]);
    expect(moved.number).toBe("0.1");
    const [cx, cy] = annotationCenter(moved);
    expect(moved.label_x).toBeCloseTo(cx);
    expect(moved.label_y).toBeCloseTo(cy);
    expect(moved.label_centered).toBe(true);
    expect(annotation.points?.[2]).toEqual([110, 80]);
  });

  it("keeps each corner index when a drag crosses another corner", () => {
    const moved = moveOpeningCorner(annotation, 0, 130, 90, 400, 300);
    expect(moved.points).toEqual([
      [130, 90],
      [110, 20],
      [110, 80],
      [10, 80],
    ]);
  });

  it("shrinks the bounds without swapping the dragged corner", () => {
    const moved = moveOpeningCorner(annotation, 0, 40, 30, 400, 300);
    expect(moved.points?.[0]).toEqual([40, 30]);
    expect(moved.points?.[3]).toEqual([10, 80]);
    expect(moved.rect).toEqual([10, 20, 110, 80]);
  });

  it("keeps a corner inside the photo", () => {
    const moved = moveOpeningCorner(annotation, 1, 999, -40, 400, 300);
    expect(moved.points?.[1]).toEqual([400, 0]);
    expect(moved.rect).toEqual([10, 0, 400, 80]);
    expect(moveOpeningCorner(annotation, 2, 50, 40, 400, 300).points?.[2]).toEqual([50, 40]);
  });

  it("leaves the annotation alone when the corner or the point is unusable", () => {
    expect(moveOpeningCorner(annotation, 4, 1, 1, 400, 300)).toBe(annotation);
    expect(moveOpeningCorner(annotation, -1, 1, 1, 400, 300)).toBe(annotation);
    expect(moveOpeningCorner(annotation, 0, Number.NaN, 1, 400, 300)).toBe(annotation);
    expect(moveOpeningCorner(annotation, 0, 10, 20, 400, 300)).toBe(annotation);
    const short = { ...annotation, points: annotation.points.slice(0, 3) };
    expect(moveOpeningCorner(short, 0, 1, 1, 400, 300)).toBe(short);
  });

  it("stores the dragged corners through the save parser", () => {
    const moved = moveOpeningCorner(annotation, 3, 12, 70, 400, 300);
    const saved = numberingToSave(
      {
        floorCode: "0",
        nextNumber: "0.2",
        photos: [{ documentId: "a", annotations: [moved] }],
      },
      ["a"],
    );
    const stored = saved?.photos[0]?.annotations[0];
    expect(stored?.points).toEqual(moved.points);
    expect(stored?.rect).toEqual(moved.rect);
    expect(stored?.number).toBe("0.1");
    const [cx, cy] = annotationCenter(moved);
    expect(stored?.label_x).toBeCloseTo(cx);
    expect(stored?.label_y).toBeCloseTo(cy);
    expect(parseAnnotation(stored)?.points).toEqual([
      [10, 20],
      [110, 20],
      [110, 80],
      [12, 70],
    ]);
  });

  it("maps a zoomed canvas point with the same scale as a click", () => {
    expect(photoPoint(120, 48, 1.2, 1.2)).toEqual([100, 40]);
    expect(photoPoint(50, 25, 0.5, 0.5)).toEqual([100, 50]);
  });
});

describe("label size and zoom", () => {
  it("uses the compact radius from ProjectPhotoCanvas", () => {
    expect(labelRadius("0.1")).toBe(12);
    expect(labelRadius("0.2a")).toBe(13);
    expect(labelRadius("0.12345678901234567890")).toBe(17);
  });

  it("fits inside 8% to 300%", () => {
    expect(fitZoom(120, 120, 1000, 1000)).toBeCloseTo(0.1);
    expect(fitZoom(20, 20, 10, 10)).toBe(ZOOM_MIN);
    expect(fitZoom(5000, 5000, 10, 10)).toBe(ZOOM_MAX);
  });
});

describe("calculatie checklist", () => {
  it("reads the same number lists, in that order, once each", () => {
    expect(calculationWindowNumbers({
      window_markers: [{ number: "0.1" }, { number: "0.2" }],
      windows: [{ raamnummer: "0.3" }, { number: "", raamnummer: "9.9" }, { number: "0.1" }],
      renovation_measurements: [{ number: "0.4" }],
      renovation_windows: [{ raamnummer: "0.5" }, { number: "0.4" }],
    })).toEqual(["0.1", "0.2", "0.3", "0.4", "0.5"]);
  });

  it("marks a number only when a photo annotation uses it", () => {
    expect(checklistLines([], [])).toEqual(["Geen raamnummers gevonden in Calculatie"]);
    expect(checklistLines(["0.1", "0.2"], [{ annotations: [{ number: "0.2" }] }])).toEqual([
      "☐ 0.1",
      "☑ 0.2",
    ]);
  });
});

describe("folder button", () => {
  const ann = {
    number: "0.1",
    rect: [0, 0, 4, 4] as [number, number, number, number],
    label_x: 2,
    label_y: 2,
    label_centered: true,
  };
  const documents = [
    { id: "offerte", name: "calc.jpg", category: "FOTOS_OFFERTE" },
    { id: "project", name: "werf.jpg", category: "FOTOS_PROJECTLEIDING" },
    { id: "old", name: "oud.jpg", category: "FOTOS" },
  ];

  it("turns the dossier green only when a Fotos offerte photo has a number", () => {
    const stored = [{ documentId: "project", annotations: [ann] }];
    expect(scopeNumbered(stored, documents, "offerte")).toBe(false);
    expect(scopeNumbered(stored, documents, "projectleiding")).toBe(true);
    expect(scopeNumbered([{ documentId: "offerte", annotations: [ann] }], documents, "offerte")).toBe(true);
    expect(scopeNumbered([{ documentId: "old", annotations: [ann] }], documents, "offerte")).toBe(true);
    expect(scopeNumbered([{ documentId: "old", annotations: [ann] }], documents, "projectleiding")).toBe(true);
    expect(scopeNumbered(null, documents, "offerte")).toBe(false);
  });
});

describe("photo folders", () => {
  it("shows Fotos offerte on the dossier and Fotos projectleiding on the project", () => {
    expect(werffotoVisibleInScope("FOTOS_OFFERTE", "offerte")).toBe(true);
    expect(werffotoVisibleInScope("FOTOS_OFFERTE", "projectleiding")).toBe(false);
    expect(werffotoVisibleInScope("FOTOS_PROJECTLEIDING", "projectleiding")).toBe(true);
    expect(werffotoVisibleInScope("FOTOS_PROJECTLEIDING", "offerte")).toBe(false);
  });

  it("keeps a photo with no folder, or the old Fotos folder, on both screens", () => {
    for (const category of [null, undefined, "", "FOTOS", "PHOTO"]) {
      expect(werffotoVisibleInScope(category, "offerte")).toBe(true);
      expect(werffotoVisibleInScope(category, "projectleiding")).toBe(true);
    }
  });

  it("keeps numbers on the photos this screen does not show", () => {
    const previous = [
      { documentId: "offerte", annotations: [] },
      { documentId: "project", annotations: [{ rect: [0, 0, 1, 1] as [number, number, number, number], number: "0.1", label_x: 0, label_y: 0, label_centered: true }] },
    ];
    const saved = [{ documentId: "offerte", annotations: [] }];
    expect(mergeWerffotoPhotos(previous, saved).map((photo) => photo.documentId)).toEqual(["project", "offerte"]);
  });
});

describe("bestanden photos", () => {
  it("numbers only the image documents and keeps their annotations", () => {
    const photos = photosFromDocuments(
      [
        { id: "pdf", name: "plan.pdf" },
        { id: "a", name: "voor.jpg" },
        { id: "b", name: "zij.PNG" },
      ],
      [{ documentId: "a", annotations: [] }, { documentId: "gone", annotations: [] }],
    );
    expect(photos.map((photo) => photo.id)).toEqual(["a", "b"]);
  });

  it("refuses a number on a document that is not a current photo", () => {
    const saved = numberingToSave(
      {
        floorCode: "0",
        nextNumber: "0.2",
        photos: [{ documentId: "pdf", annotations: [] }],
      },
      ["a"],
    );
    expect(saved).toBeNull();
    const ok = numberingToSave(
      {
        floorCode: " 1 ",
        nextNumber: "0.3a",
        photos: [{
          documentId: "a",
          annotations: [{
            rect: [0, 0, 4, 4],
            number: "0.1",
            points: [[0, 0], [4, 0], [4, 4], [0, 4]],
            label_x: 2,
            label_y: 2,
            label_centered: true,
          }],
        }],
      },
      ["a", "b"],
    );
    expect(ok?.floorCode).toBe("1");
    expect(ok?.photos.map((photo) => photo.documentId)).toEqual(["a", "b"]);
    expect(ok?.photos[1]?.annotations).toEqual([]);
  });

  it("reads the save payload from one JSON string on an object", () => {
    const parsed = parseWerffotoNumberingPayload({
      payload: JSON.stringify({
        floorCode: " 1 ",
        nextNumber: "0.3a",
        photos: [{
          documentId: "a",
          annotations: [{
            rect: [0, 0, 4, 4],
            number: "0.1",
            points: [[0, 0], [4, 0], [4, 4], [0, 4]],
            label_x: 2,
            label_y: 2,
            label_centered: true,
          }],
        }],
      }),
    });
    const saved = numberingToSave(parsed, ["a"]);
    expect(saved?.floorCode).toBe("1");
    expect(saved?.nextNumber).toBe("0.3a");
    expect(saved?.photos[0]?.annotations[0]?.points).toEqual([[0, 0], [4, 0], [4, 4], [0, 4]]);
    expect(parseWerffotoNumberingPayload({ payload: "not-json" })).toBeNull();
    expect(parseWerffotoNumberingPayload("{\"floorCode\":\"0\"}")).toBeNull();
    expect(werffotoPdfPayload({ payload: "JVBERi0" })).toBe("JVBERi0");
    expect(werffotoPdfPayload("JVBERi0")).toBeNull();
  });

  it("lists only numbers that already stand on a site photo", () => {
    const stored = [{
      documentId: "photo-1",
      annotations: [
        { number: "0.1", rect: [0, 0, 8, 8] },
        { number: "geen-nummer", rect: [0, 0, 8, 8] },
      ],
    }, {
      documentId: "missing",
      annotations: [{ number: "0.4", rect: [0, 0, 8, 8] }],
    }, {
      documentId: "plan",
      annotations: [{ number: "0.5", rect: [0, 0, 8, 8] }],
    }];
    expect(sitePhotoWindowNumbers(stored, [
      { id: "photo-1", name: "werf.jpg" },
      { id: "plan", name: "grondplan.pdf" },
    ])).toEqual([{ number: "0.1", photoName: "werf.jpg" }]);
    expect(sitePhotoWindowNumbers([], [{ id: "photo-1", name: "werf.jpg" }])).toEqual([]);
  });
});

describe("photo number badge", () => {
  it("places the stored pixel on the rendered photo", () => {
    expect(photoNumberPercent(100, 40, 200, 80)).toEqual({ left: "50%", top: "50%" });
    expect(photoNumberPercent(0, 0, 0, 100)).toBeNull();
  });

  it("keeps a single number on its saved pixel and separates numbers that would cover each other", () => {
    const alone = placePhotoBadges([{ number: "0.1", x: 200, y: 80 }], 400, 200, 400, 200);
    expect(alone[0]).toMatchObject({ anchorX: 200, anchorY: 80, badgeX: 200, badgeY: 80, moved: false });
    const piled = placePhotoBadges(
      [{ number: "0.1", x: 100, y: 100 }, { number: "1.1", x: 100, y: 100 }, { number: "1.2", x: 100, y: 100 }],
      1000,
      800,
      1000,
      800,
    );
    expect(piled.map((badge) => badge.anchorX)).toEqual([100, 100, 100]);
    const centers = piled.map((badge) => ({ x: badge.badgeX, y: badge.badgeY }));
    for (let i = 0; i < centers.length; i += 1) {
      for (let j = i + 1; j < centers.length; j += 1) {
        const gapX = Math.abs((centers[i]?.x ?? 0) - (centers[j]?.x ?? 0));
        const gapY = Math.abs((centers[i]?.y ?? 0) - (centers[j]?.y ?? 0));
        expect(gapX > 20 || gapY > 16).toBe(true);
      }
    }
  });
});
