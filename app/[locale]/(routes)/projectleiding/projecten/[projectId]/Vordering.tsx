"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import {
  createVorderingFactuurAction,
  saveVorderingMeerwerkAction,
  saveVorderingPercentAction,
  saveVorderingPercentsAction,
} from "@/actions/crm/projectleiding/vordering";
import { euro } from "@/lib/sales/labels";
import {
  factuurKnop,
  leesBedrag,
  leesProcent,
  percentagesIngevuld,
  staatBouwen,
  type MeerwerkInvoer,
  type StaatLijn,
  type VorderingView,
} from "@/lib/projectleiding/vordering";

const veld =
  "h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-white px-2 text-base outline-none focus:border-[hsl(var(--tilo))] md:h-8 md:text-sm";
const veldKlein =
  "h-8 w-14 rounded-md border border-[hsl(215_16%_76%)] bg-white px-1 text-xs outline-none focus:border-[hsl(var(--tilo))]";

function euroVanCent(cent: number) {
  return euro(cent / 100);
}

function prijsTekst(bedrag: number | null) {
  if (bedrag == null) return "";
  return bedrag.toFixed(2).replace(".", ",");
}

export function VorderingWerkblad({
  view,
  samen,
  kleinFiguur = false,
}: {
  view: VorderingView;
  samen?: (parts: {
    lijn: (line: StaatLijn) => ReactNode;
    contract: StaatLijn[];
    leeg: ReactNode;
    meerwerk: ReactNode;
    voet: ReactNode;
    kop: ReactNode;
  }) => ReactNode;
  kleinFiguur?: boolean;
}) {
  const t = useTranslations("Sales.projectScreen.vordering");
  const router = useRouter();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [procentTekst, setProcentTekst] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const [key, percent] of Object.entries(view.percents)) initial[key] = String(percent);
    for (const row of view.meerwerk) {
      if (row.percent != null) initial[`meerwerk:${row.id}`] = String(row.percent);
    }
    return initial;
  });
  const [rijen, setRijen] = useState<MeerwerkInvoer[]>(view.meerwerk);
  const [omschrijving, setOmschrijving] = useState<Record<string, string>>(() =>
    Object.fromEntries(view.meerwerk.map((row) => [row.id, row.omschrijving])),
  );
  const [prijzen, setPrijzen] = useState<Record<string, string>>(() =>
    Object.fromEntries(view.meerwerk.map((row) => [row.id, prijsTekst(row.bedrag)])),
  );
  const [melding, setMelding] = useState<string | null>(view.factuur ? t("invoiceReady") : null);
  const [factuur, setFactuur] = useState(view.factuur ? { id: view.factuur.id, nummer: view.factuur.nummer } : null);
  const [bezig, setBezig] = useState(false);
  const [kapot, setKapot] = useState<Record<string, boolean>>({});
  const [alleProcent, setAlleProcent] = useState("");

  const staat = useMemo(() => {
    const percents: Record<string, number | null> = {};
    for (const [key, raw] of Object.entries(procentTekst)) {
      if (key.startsWith("meerwerk:")) continue;
      percents[key] = leesProcent(raw);
    }
    const meerwerk = rijen.map((row) => ({
      id: row.id,
      omschrijving: omschrijving[row.id] ?? "",
      bedrag: leesBedrag(prijzen[row.id] ?? ""),
      percent: leesProcent(procentTekst[`meerwerk:${row.id}`] ?? ""),
    }));
    return staatBouwen(view.status, view.quotes, percents, meerwerk);
  }, [omschrijving, prijzen, procentTekst, rijen, view.quotes, view.status]);

  const toonKnop = factuurKnop(staat) && !view.locked;
  const contract = staat.contract;

  async function zetAlle() {
    if (view.locked || bezig) return;
    const percent = leesProcent(alleProcent);
    if (percent == null) {
      setMelding(t("percentInvalid"));
      return;
    }
    const vorige = procentTekst;
    const next = { ...procentTekst };
    for (const line of contract) next[line.key] = String(percent);
    setProcentTekst(next);
    setBezig(true);
    setMelding(null);
    const result = await saveVorderingPercentsAction(view.projectId, percent);
    setBezig(false);
    if ("error" in result) {
      setProcentTekst(vorige);
      setMelding(result.error);
      return;
    }
    router.refresh();
  }

  async function bewaarProcent(key: string, raw: string) {
    if (view.locked) return;
    if (raw.trim() !== "" && leesProcent(raw) == null) {
      setMelding(t("percentInvalid"));
      return;
    }
    const result = await saveVorderingPercentAction(view.projectId, key, leesProcent(raw));
    if ("error" in result) setMelding(result.error);
  }

  async function bewaarMeerwerk(next = rijen, tekst = omschrijving, prijs = prijzen, procent = procentTekst) {
    if (view.locked) return;
    const rows = next.map((row) => ({
      id: row.id,
      omschrijving: tekst[row.id] ?? "",
      bedrag: prijs[row.id] ?? "",
      percent: procent[`meerwerk:${row.id}`] ?? "",
    }));
    const result = await saveVorderingMeerwerkAction(view.projectId, rows);
    if ("error" in result) setMelding(result.error);
  }

  async function factureer() {
    if (!toonKnop || bezig) return;
    setBezig(true);
    setMelding(null);
    const result = await createVorderingFactuurAction(view.projectId, {
      percents: contract.map((line) => ({ key: line.key, percent: line.percent })),
      meerwerk: staat.meerwerk.map((line) => ({
        id: line.key.slice("meerwerk:".length),
        omschrijving: line.titel,
        bedrag: line.bronEuro,
        percent: line.percent,
      })),
    });
    setBezig(false);
    if ("error" in result) {
      setMelding(result.error);
      return;
    }
    if (result.factuur) setFactuur(result.factuur);
    setMelding(t("invoiceReady"));
    router.refresh();
  }

  function lijn(line: StaatLijn) {
    const open = openKey === line.key;
    const raw = procentTekst[line.key] ?? "";
    const foto = line.positionId && line.pdfId && !kapot[line.key] ? (
      // De figuur is een uitsnede van de offerte-pdf die al op het dossier staat.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/crm/dossiers/${view.projectId}/quotes/${line.pdfId}/positions/${line.positionId}/image`}
        alt={t("figure")}
        data-figuur={kleinFiguur ? "leesbaar" : undefined}
        className={kleinFiguur
          ? "block h-auto max-h-48 w-auto min-w-40 max-w-56 shrink-0 rounded border bg-white object-contain"
          : "h-auto w-auto max-w-full rounded border bg-white"}
        onError={() => setKapot((current) => ({ ...current, [line.key]: true }))}
      />
    ) : null;
    return (
      <div key={line.key} className={kleinFiguur ? "rounded-md border border-[hsl(215_14%_84%)] px-1.5 py-1" : "rounded-md border border-[hsl(215_14%_84%)] p-2"} data-testid="vordering-lijn" data-line={line.key}>
        <div className={kleinFiguur ? "flex w-max max-w-full flex-wrap items-center gap-1.5" : "flex flex-col gap-2 md:flex-row md:items-center"}>
          <button
            type="button"
            className={kleinFiguur
              ? "flex min-h-8 w-44 shrink-0 items-center gap-1.5 text-left text-xs"
              : "flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-base md:text-sm"}
            aria-expanded={open}
            onClick={() => setOpenKey(open ? null : line.key)}
          >
            <span className="font-medium">{line.nummer}</span>
            {line.quantity && <span className="text-muted-foreground">{line.quantity}</span>}
            {line.titel !== line.nummer && <span className="min-w-0 flex-1 truncate">{line.titel}</span>}
            <span className="ml-auto shrink-0 tabular-nums">
              {line.bronEuro == null ? t("noPrice") : euro(line.bronEuro)}
            </span>
            <span aria-hidden className={`inline-block size-2 shrink-0 border-b border-r border-current ${open ? "translate-y-[-1px] rotate-45" : "-translate-y-px -rotate-45"}`} />
          </button>
          {kleinFiguur ? foto : null}
          <label className={kleinFiguur ? "flex shrink-0 items-center gap-1 text-xs" : "grid gap-1 text-sm md:w-28"}>
            <span className={kleinFiguur ? "text-[10px] text-muted-foreground" : "text-xs text-muted-foreground"}>{t("percent")}</span>
            <input
              className={kleinFiguur ? veldKlein : veld}
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              disabled={view.locked}
              value={raw}
              aria-label={t("percent")}
              data-testid={`vordering-procent-${line.key}`}
              onChange={(event) => setProcentTekst((current) => ({ ...current, [line.key]: event.target.value }))}
              onBlur={(event) => {
                const value = event.currentTarget.value;
                if (line.soort === "contract") void bewaarProcent(line.key, value);
                else void bewaarMeerwerk(rijen, omschrijving, prijzen, { ...procentTekst, [line.key]: value });
              }}
            />
          </label>
        </div>
        {line.gevorderdCent != null && (
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            {t("claimed")} {euroVanCent(line.gevorderdCent)}
          </p>
        )}
        <div hidden={!open} className="mt-2 space-y-2" data-testid="vordering-detail">
          {kleinFiguur ? null : foto}
          {!foto && (
            <p className="text-base font-medium tabular-nums md:text-sm" data-testid="vordering-figuur">
              {t("figure")}: {line.bronEuro == null ? t("noPrice") : euro(line.bronEuro)}
            </p>
          )}
          <p className="whitespace-pre-wrap text-base leading-snug md:text-sm">
            <span className="text-muted-foreground">{t("text")} </span>
            {line.tekst || "—"}
          </p>
        </div>
      </div>
    );
  }

  const kop = !view.locked && contract.length > 0 ? (
    <div className="mb-2 flex flex-wrap items-end gap-2" data-testid="vordering-alle">
      <label className="grid gap-1 text-sm">
        <span className="text-xs text-muted-foreground">{t("allPercent")}</span>
        <input
          className="h-8 w-20 rounded-md border border-[hsl(215_16%_76%)] bg-white px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          step={1}
          value={alleProcent}
          aria-label={t("allPercent")}
          data-testid="vordering-alle-waarde"
          onChange={(event) => setAlleProcent(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="inline-flex h-8 items-center justify-center rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-sm font-medium text-white disabled:opacity-60"
        data-testid="vordering-alle-procenten"
        disabled={bezig}
        onClick={() => zetAlle()}
      >
        {t("setAll")}
      </button>
    </div>
  ) : null;
  const leeg = contract.length === 0 ? (
    <p className="text-base text-muted-foreground md:text-sm" data-testid="vordering-leeg">
      {view.locked ? t("locked") : t("empty")}
    </p>
  ) : null;
  const meerwerk = (
      <div className="space-y-2" data-testid="vordering-meerwerk">
        <h3 className="flex items-center gap-2 text-xs font-medium">
          <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
          {t("meerwerk")}
        </h3>
        <p className="text-sm text-muted-foreground">{t("meerwerkLead")}</p>
        <ul className="space-y-2">
          {staat.meerwerk.map((line) => {
            const id = line.key.slice("meerwerk:".length);
            return (
              <li key={line.key} className="space-y-2 rounded-md border border-[hsl(215_14%_84%)] p-2">
                <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(0,1fr)_9rem_auto]">
                  <label className="grid gap-1 text-sm">
                    <span className="text-xs text-muted-foreground">{t("description")}</span>
                    <input
                      className={veld}
                      value={omschrijving[id] ?? ""}
                      disabled={view.locked}
                      aria-label={t("description")}
                      onChange={(event) => setOmschrijving((current) => ({ ...current, [id]: event.target.value }))}
                      onBlur={() => void bewaarMeerwerk()}
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-xs text-muted-foreground">{t("price")}</span>
                    <input
                      className={veld}
                      inputMode="decimal"
                      value={prijzen[id] ?? ""}
                      disabled={view.locked}
                      placeholder="0,00"
                      aria-label={t("price")}
                      data-testid={`vordering-meerwerk-prijs-${id}`}
                      onChange={(event) => setPrijzen((current) => ({ ...current, [id]: event.target.value }))}
                      onBlur={() => void bewaarMeerwerk()}
                    />
                  </label>
                  {!view.locked && (
                    <button
                      type="button"
                      className="inline-flex h-11 items-center justify-center self-end rounded-full border border-border px-3 text-base md:h-8 md:text-sm"
                      onClick={() => {
                        const next = rijen.filter((row) => row.id !== id);
                        const tekst = { ...omschrijving };
                        const prijs = { ...prijzen };
                        const procent = { ...procentTekst };
                        delete tekst[id];
                        delete prijs[id];
                        delete procent[line.key];
                        setRijen(next);
                        setOmschrijving(tekst);
                        setPrijzen(prijs);
                        setProcentTekst(procent);
                        void bewaarMeerwerk(next, tekst, prijs, procent);
                      }}
                    >
                      {t("remove")}
                    </button>
                  )}
                </div>
                {lijn(line)}
              </li>
            );
          })}
        </ul>
        {!view.locked && (
          <button
            type="button"
            className="inline-flex h-11 items-center justify-center rounded-full border border-border px-3 text-base md:h-8 md:text-sm"
            data-testid="vordering-meerwerk-toevoegen"
            onClick={() => {
              const id = crypto.randomUUID();
              setRijen((current) => [...current, { id, omschrijving: "", bedrag: null, percent: null }]);
              setOmschrijving((current) => ({ ...current, [id]: "" }));
              setPrijzen((current) => ({ ...current, [id]: "" }));
            }}
          >
            {t("add")}
          </button>
        )}
      </div>
  );
  const voet = (
    <>
      {melding && (
        <p className="text-sm" role="status" data-testid="vordering-melding">{melding}</p>
      )}
      {factuur && (
        <Link
          href={`/facturatie/aanmaken?factuur=${factuur.id}`}
          className="inline-flex text-sm font-medium text-[hsl(var(--tilo-ink))] underline-offset-4 hover:underline"
          data-testid="vordering-factuur-link"
        >
          {factuur.nummer}
        </Link>
      )}
      {toonKnop && (
        <button
          type="button"
          className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[hsl(var(--tilo-deep))] px-4 text-base font-medium text-white disabled:opacity-60 md:w-auto"
          data-testid="vordering-facturatie"
          disabled={bezig}
          onClick={() => void factureer()}
        >
          {t("invoice")}
        </button>
      )}
      {percentagesIngevuld(staat) && !toonKnop && !view.locked && (
        <p className="text-sm text-muted-foreground">{t("noAmount")}</p>
      )}
    </>
  );
  if (samen) {
    return (
      <div className="space-y-4" data-testid="project-vordering" data-locked={view.locked ? "true" : "false"}>
        {samen({ lijn, contract, leeg, meerwerk, voet, kop })}
      </div>
    );
  }
  return (
    <div className="space-y-4" data-testid="project-vordering" data-locked={view.locked ? "true" : "false"}>
      <p className="text-sm text-muted-foreground">{t("lead")}</p>
      {kop}
      <div className="space-y-2">
        <h3 className="flex items-center gap-2 text-xs font-medium">
          <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
          {t("basis")}
        </h3>
        {leeg ?? <ul className="space-y-2">{contract.map(lijn)}</ul>}
      </div>
      {meerwerk}
      {voet}
    </div>
  );
}
