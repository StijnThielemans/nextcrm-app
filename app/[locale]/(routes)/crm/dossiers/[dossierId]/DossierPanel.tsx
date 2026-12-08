"use client";

import { useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, Plus } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FOLLOW_UP_CHANNELS,
  followUpChannelLabel,
  type RequestChannel,
} from "@/lib/sales/labels";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import { DossierPlanningAppointments } from "@/components/sales/DossierPlanningAppointments";
import { FollowUpTasks } from "@/components/sales/FollowUpTasks";
import type { FollowUpAssignee, FollowUpTaskRow } from "@/lib/sales/follow-up-tasks";
import type { DossierPlanningAppointment } from "@/lib/sales/planning";
import { DOSSIER_FOLLOW_UP_AFTER_DAYS, stepperForDossier } from "@/lib/sales/dossier-step";
import { raamstudioDossierHref } from "@/lib/raamstudio/workspace-model";
import { MISSING_QUOTE_PRICE, quoteCanWin, quotePriceLabel, wonQuotesTotal } from "@/lib/sales/quote-choice";
import type { DossierDetail } from "@/lib/sales/service";
import {
  addChannelAction,
  attachOffertePdfAction,
  changeStatusAction,
  createProjectAction,
  reopenDossierAction,
  setProjectleidingActionAction,
  setDossierRemarkAction,
  deleteOfferteAction,
  markSentAction,
  setQuoteWonAction,
} from "@/actions/crm/sales/actions";
import { uploadPdf } from "../../sales/upload-pdf";
import type { PendingOfferteboxAttachment } from "@/lib/sales/offertebox-filing";
import { NacalculatieBlok } from "@/components/projectleiding/Nacalculatie";
import { bestellingenUitDocumenten, bouwNacalculatie, type CalculatieMetBestand } from "@/lib/projectleiding/nacalculatie";
import { DossierFiles } from "./DossierFiles";
import { QuotePositionsSection } from "./QuotePositionsSection";
import { DossierProjectDialog } from "./DossierProjectDialog";
import { CollapsibleBlock } from "@/components/sales/CollapsibleBlock";
import { DOSSIER_REMARK_MAX } from "@/lib/sales/project-overview";
import { playLostCry } from "@/components/crm/lost-cry";
import { playWinConfetti } from "@/components/crm/win-confetti";
import { googleMapsSearchUrl } from "@/lib/sales/maps-link";

const today = new Date().toISOString().slice(0, 10);

function AcceptedQuoteName({ dossier }: { dossier: DossierDetail }) {
  const t = useTranslations("Sales");
  const quotes = dossier.wonQuotes.length > 0
    ? dossier.wonQuotes
    : dossier.acceptedQuote
      ? [dossier.acceptedQuote]
      : [];
  if (quotes.length === 0) return null;
  const pdfById = new Map(dossier.families.flatMap((family) => family.quotes).map((item) => [item.id, item.pdfId]));
  return (
    <>
      {quotes.map((quote) => {
        const pdfId = pdfById.get(quote.id);
        const sentence = t("wonQuote", { name: quote.name });
        const at = sentence.indexOf(quote.name);
        const name = pdfId
          ? <OpenStoredFile kind="document" id={pdfId} name={quote.name} mimeType="application/pdf" className="underline break-words">{quote.name}</OpenStoredFile>
          : quote.name;
        return (
          <p key={quote.id} className="sr-only" data-accepted-quote={quote.id} data-won-quote={quote.id}>
            {at < 0 ? sentence : sentence.slice(0, at)}
            {at < 0 ? " " : null}
            {name}
            {at < 0 ? null : sentence.slice(at + quote.name.length)}
          </p>
        );
      })}
    </>
  );
}

function clean(value: string | null | undefined) {
  return value?.trim() ?? "";
}

type PartyLine = {
  label: string;
  field: string;
  value?: string | null;
  node?: ReactNode;
  testId?: string;
  status?: string;
};

type Place = {
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
};

/** Street opens Google Maps. An empty street stays a dash, the same as on the project. */
function streetLink(place: Place) {
  const street = clean(place.street);
  if (!street) return null;
  const full = [place.street, place.postalCode, place.city, place.country].map((part) => clean(part)).filter(Boolean).join(", ");
  const href = googleMapsSearchUrl(full);
  if (!href) return street;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-[hsl(var(--tilo))] underline-offset-2">
      {street}
    </a>
  );
}

function PartyLines({ lines, wide = false }: { lines: PartyLine[]; wide?: boolean }) {
  const row = wide
    ? "grid grid-cols-1 gap-0.5 border-t border-[hsl(215_14%_90%)] py-2 md:grid-cols-[11rem_minmax(0,1fr)] md:items-baseline md:gap-4"
    : "grid grid-cols-1 gap-0.5 md:grid-cols-[6.75rem_minmax(0,1fr)] md:items-baseline md:gap-2";
  return (
    <dl className={wide ? undefined : "space-y-1"}>
      {lines.map((line) => {
        const shown = clean(line.value);
        const empty = !line.node && !shown;
        return (
          <div
            key={line.field}
            className={row}
            data-field={line.field}
            data-empty={empty ? "true" : "false"}
            data-testid={line.testId}
            data-dossier-status={line.status}
          >
            <dt className="text-sm text-muted-foreground md:text-[11px]">{line.label}</dt>
            <dd className="min-w-0 text-base leading-snug md:text-[13px]">
              {empty ? <span className="text-muted-foreground">—</span> : line.node ?? shown}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const partyCell = "min-w-0 bg-white p-3 dark:bg-card";

function PartyCard({
  title,
  testId,
  className,
  titleClassName = "text-xs font-medium",
  heading = "h2",
  actions,
  children,
}: {
  title: ReactNode;
  testId?: string;
  className?: string;
  titleClassName?: string;
  heading?: "h2" | "h3";
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <CollapsibleBlock
        title={title}
        testId={testId}
        heading={heading}
        titleClassName={titleClassName}
        className="space-y-2"
        actions={actions}
      >
        {children}
      </CollapsibleBlock>
    </div>
  );
}

function shownPrice(gross: number | null, missing: string) {
  const label = quotePriceLabel(gross);
  return label === MISSING_QUOTE_PRICE ? missing : label;
}

function asPdf(file: File): File | null {
  const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksPdf || file.size === 0) return null;
  if (file.type === "application/pdf") return file;
  return new File([file], file.name, { type: "application/pdf" });
}

function followUpInDays(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function DossierRemarkField({
  dossierId,
  value,
  locked,
}: {
  dossierId: string;
  value: string | null;
  locked: boolean;
}) {
  const t = useTranslations("Sales");
  const router = useRouter();
  const [text, setText] = useState(value ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const latest = useRef(value ?? "");
  const saved = useRef(value ?? "");
  const empty = !text.trim();

  async function persist() {
    const next = latest.current;
    if (next.trim() === saved.current.trim()) {
      setText(saved.current);
      latest.current = saved.current;
      setError(null);
      return;
    }
    setPending(true);
    const result = await setDossierRemarkAction(dossierId, next);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    const shown = next.trim();
    saved.current = shown;
    latest.current = shown;
    setText(shown);
    setError(null);
    router.refresh();
  }

  return (
    <div
      className="grid grid-cols-1 gap-0.5 border-t border-[hsl(215_14%_90%)] py-2 md:grid-cols-[11rem_minmax(0,1fr)] md:items-baseline md:gap-4"
      data-field="remark"
      data-empty={empty ? "true" : "false"}
      data-testid="dossier-remark"
    >
      <label className="text-sm text-muted-foreground md:text-[11px]" htmlFor={`dossier-remark-${dossierId}`}>
        {t("remark")}
      </label>
      <div className="min-w-0">
        {locked ? (
          <p className="whitespace-pre-wrap break-words text-base leading-snug md:text-[13px]">
            {empty ? <span className="text-muted-foreground">—</span> : text}
          </p>
        ) : (
          <textarea
            id={`dossier-remark-${dossierId}`}
            value={text}
            maxLength={DOSSIER_REMARK_MAX}
            rows={3}
            disabled={pending}
            aria-label={t("remark")}
            onChange={(event) => {
              latest.current = event.target.value;
              setText(event.target.value);
              setError(null);
            }}
            onBlur={() => {
              void persist();
            }}
            className="min-h-11 w-full max-w-full resize-y break-words rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 py-2 text-base leading-snug outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60 md:min-h-16 md:py-1 md:text-[13px]"
          />
        )}
        {error ? (
          <p className="mt-1 text-base text-destructive md:text-[13px]" role="alert">{error}</p>
        ) : null}
      </div>
    </div>
  );
}

function WinningQuoteChoices({ quotes }: { quotes: DossierDetail["families"][number]["quotes"] }) {
  const t = useTranslations("Sales");
  const priced = quotes.filter((quote) => quoteCanWin(quote.gross));
  const defaultId = priced.length === 1 ? priced[0]?.id : "";

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t("whichQuoteWon")}</legend>
      {quotes.length === 0 && <p className="text-sm text-muted-foreground">{t("noQuotes")}</p>}
      <ul className="space-y-2">
        {quotes.map((quote) => {
          const enabled = quoteCanWin(quote.gross);
          return (
            <li key={quote.id}>
              <label
                className={cn("flex items-start gap-2 rounded-md border p-2 text-sm", !enabled && "text-muted-foreground")}
                data-winning-quote={quote.id}
                data-can-win={enabled ? "yes" : "no"}
              >
                <input
                  type="radio"
                  name="accepted"
                  value={quote.id}
                  disabled={!enabled}
                  required={enabled && quote.id === priced[0]?.id}
                  defaultChecked={quote.id === defaultId}
                  className="mt-1"
                />
                <OpenStoredFile kind="document" id={quote.pdfId} name={quote.pdfName} mimeType="application/pdf" className="min-w-0 flex-1 break-all underline">{quote.pdfName}</OpenStoredFile>
                <span className="shrink-0 tabular-nums" data-winning-price={quote.id}>{shownPrice(quote.gross, t("noPrice"))}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {quotes.length > 0 && priced.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("noPricedQuote")}</p>
      )}
    </fieldset>
  );
}


export function DossierPanel({
  dossier,
  pendingAttachments = [],
  promptAttachments = false,
  surface = "sales",
  lockSeller = false,
  tasks = [],
  assignees = [],
  currentUserId,
  appointments = [],
  calculatie = null,
}: {
  dossier: DossierDetail;
  pendingAttachments?: PendingOfferteboxAttachment[];
  promptAttachments?: boolean;
  /** The project page shows the same tab, with the project number in front. */
  surface?: "sales" | "project";
  /** A seller cannot assign the dossier to someone else. */
  lockSeller?: boolean;
  tasks?: FollowUpTaskRow[];
  assignees?: FollowUpAssignee[];
  currentUserId?: string;
  appointments?: DossierPlanningAppointment[];
  calculatie?: CalculatieMetBestand | null;
}) {
  const t = useTranslations("Sales");
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const quoteInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [quoteDragging, setQuoteDragging] = useState(false);
  const [priceFile, setPriceFile] = useState<{ key: string; size: number; mimeType: string; fileName: string } | null>(null);
  const [price, setPrice] = useState("");
  const [closeMode, setCloseMode] = useState<"won" | "lost" | null>(null);
  const [quoteToDelete, setQuoteToDelete] = useState<{ id: string; name: string } | null>(null);
  const [editingProject, setEditingProject] = useState(false);
  const [actionOn, setActionOn] = useState(dossier.projectleidingAction);
  const [seenAction, setSeenAction] = useState(dossier.projectleidingAction);
  const [taskQuoteId, setTaskQuoteId] = useState<string | null>(null);
  if (seenAction !== dossier.projectleidingAction) {
    setSeenAction(dossier.projectleidingAction);
    setActionOn(dossier.projectleidingAction);
  }
  const versions = dossier.families.flatMap((family) => family.quotes);
  const canChooseWinner = versions.some((quote) => quoteCanWin(quote.gross));

  async function run(work: () => Promise<{ error?: string; ok?: boolean; id?: string }>) {
    setBusy(true);
    setError(null);
    const result = await work();
    setBusy(false);
    if (result.error) setError(result.error);
    else router.refresh();
  }

  async function storeOfferte(file: File | undefined) {
    if (!file) return;
    const pdf = asPdf(file);
    if (!pdf) {
      setError(t("pdfOnly"));
      return;
    }
    await run(async () => {
      const uploaded = await uploadPdf(pdf);
      if ("error" in uploaded) return uploaded;
      const saved = await attachOffertePdfAction(dossier.id, uploaded);
      if ("code" in saved && saved.code === "priceRequired") {
        setPrice("");
        setPriceFile(uploaded);
        return { ok: true };
      }
      return saved;
    });
  }

  async function storeOffertePrice() {
    const file = priceFile;
    const grossTotal = price.trim();
    if (!file || !grossTotal) return;
    await run(async () => {
      const saved = await attachOffertePdfAction(dossier.id, { ...file, grossTotal });
      if (!saved.error) {
        setPriceFile(null);
        setPrice("");
      }
      return saved;
    });
  }

  function sendQuote(quoteId: string, documentId: string) {
    void run(() => markSentAction(dossier.id, {
      quoteId,
      documentId,
      followUpDate: followUpInDays(DOSSIER_FOLLOW_UP_AFTER_DAYS),
    }));
  }

  const sentOn = new Map<string, string>();
  for (const send of dossier.sends) {
    if (!sentOn.has(send.quoteId)) sentOn.set(send.quoteId, send.sentAt.slice(0, 10));
  }
  const quoteRows = dossier.families.flatMap((family) => family.quotes.map((quote) => ({
    id: quote.id,
    pdfId: quote.pdfId,
    pdfName: quote.pdfName,
    date: quote.date,
    addedAt: quote.addedAt,
    sentAt: sentOn.get(quote.id) ?? null,
    gross: quote.gross,
    won: quote.won,
  })));
  const stepper = stepperForDossier(dossier);
  const wonGrosses = (dossier.wonQuotes.length > 0 ? dossier.wonQuotes : dossier.acceptedQuote ? [dossier.acceptedQuote] : [])
    .map((quote) => quote.gross);
  const wonTotal = wonQuotesTotal(wonGrosses);
  const acceptedPrice = wonTotal == null ? null : shownPrice(wonTotal, t("noPrice"));
  const choice = (value: string | null | undefined, prefix: string) => (
    value && t.has(`${prefix}.${value}`) ? t(`${prefix}.${value}`) : ""
  );
  const customerPlace: Place = {
    street: dossier.customer.street,
    postalCode: dossier.customer.postalCode,
    city: dossier.customer.city,
    country: dossier.customer.country,
  };
  const sitePlace: Place = {
    street: dossier.projectStreet,
    postalCode: dossier.projectPostalCode,
    city: dossier.projectCity,
    country: dossier.projectCountry,
  };
  const currentStep = stepper.steps.find((step) => step.state === "current");
  const statusLabel = currentStep ? t(`steps.${currentStep.id}`) : stepper.currentLabel;
  const architect = dossier.architectName
    ? `${dossier.architectName}${dossier.architectExternalId ? ` (${dossier.architectExternalId})` : ""}`
    : "";
  const addressLines = (prefix: string, place: Place): PartyLine[] => [
    { label: t("address"), field: `${prefix}-street`, value: place.street, node: streetLink(place) ?? undefined },
    { label: t("postalCode"), field: `${prefix}-postal`, value: place.postalCode },
    { label: t("city"), field: `${prefix}-city`, value: place.city },
    { label: t("country"), field: `${prefix}-country`, value: place.country },
  ];

  return (
    <div className="space-y-3">
      <section className="tilo-frame" aria-label={t("status")} data-testid="dossier-bar">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-base font-medium md:text-sm">
          <span aria-hidden className="h-3 w-[3px] shrink-0 self-center rounded-full bg-[hsl(var(--tilo))]" />
          {surface === "project" && dossier.executionProjectNumber ? (
            <span className="whitespace-nowrap font-semibold" data-execution-project-number={dossier.executionProjectNumber}>
              {dossier.executionProjectNumber}
            </span>
          ) : null}
          <span className="min-w-0 break-words">{dossier.name || t("fallbackDossier")}</span>
          {dossier.number && (
            <span className="font-normal text-muted-foreground">{dossier.number}</span>
          )}
          {surface !== "project" && dossier.executionProjectNumber && (
            <Link
              href={`/projectleiding/projecten/${dossier.id}`}
              className="font-medium underline-offset-4 hover:underline"
              data-execution-project-number={dossier.executionProjectNumber}
            >
              {dossier.executionProjectNumber}
            </Link>
          )}
        </h2>
        {dossier.status === "GEWONNEN" && (dossier.wonQuotes.length > 0 || dossier.acceptedQuote) && (
          <AcceptedQuoteName dossier={dossier} />
        )}
        <div className="flex w-full flex-wrap items-center gap-2 md:ml-auto md:w-auto">
          <Button
            size="sm"
            asChild
            data-testid="dossier-raamstudio"
            data-raamstudio={dossier.raamstudioUsed ? "saved" : "missing"}
            className={cn(
              "h-11 px-3 text-base text-white md:h-8 md:text-sm",
              dossier.raamstudioUsed
                ? "bg-green-600 hover:bg-green-700"
                : "bg-red-600 hover:bg-red-700",
            )}
          >
            <Link href={raamstudioDossierHref(dossier.id)}>RaamStudio</Link>
          </Button>
          <Button
            size="sm"
            asChild
            data-testid="dossier-werffotos"
            data-werffotos={dossier.werffotoOfferteUsed ? "used" : "empty"}
            className={cn(
              "h-11 px-3 text-base text-white md:h-8 md:text-sm",
              dossier.werffotoOfferteUsed ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700",
            )}
          >
            <Link href={`/crm/dossiers/${dossier.id}/werffotos`}>{"Werffoto's offerte"}</Link>
          </Button>
          {acceptedPrice && (
            <span className="whitespace-nowrap text-sm font-semibold tabular-nums" data-accepted-price="">{acceptedPrice}</span>
          )}
          {dossier.status === "VERLOREN" && (
            <Button type="button" size="sm" className="h-11 px-3 text-base md:h-8 md:text-sm" disabled={busy} data-testid="reopen-dossier" onClick={() => { void run(() => reopenDossierAction(dossier.id)); }}>{t("reopenDossier")}</Button>
          )}
          {dossier.status === "GEWONNEN" && !dossier.executionProjectNumber && (
            <Button
              type="button"
              size="sm"
              className="h-11 px-3 text-base md:h-8 md:text-sm"
              disabled={busy}
              data-testid="make-project"
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  setError(null);
                  const saved = await createProjectAction(dossier.id);
                  setBusy(false);
                  if (saved.error) {
                    setError(saved.error);
                    return;
                  }
                  router.push(`/projectleiding/projecten/${dossier.id}`);
                })();
              }}
            >
              {t("makeProject")}
            </Button>
          )}
          {surface !== "project" && dossier.executionProjectNumber && (
            <Button size="sm" variant="outline" className="h-11 px-3 text-base md:h-8 md:text-sm" asChild>
              <Link href={`/projectleiding/projecten/${dossier.id}`}>{t("openProject")}</Link>
            </Button>
          )}
          {!dossier.terminal && (
            <>
              <Button type="button" size="sm" className="h-11 px-3 text-base md:h-8 md:text-sm" disabled={busy} onClick={() => setCloseMode("won")}>{t("won")}</Button>
              <Button type="button" size="sm" variant="outline" className="h-11 px-3 text-base md:h-8 md:text-sm" disabled={busy} onClick={() => setCloseMode("lost")}>{t("lost")}</Button>
            </>
          )}
        </div>
        </div>
        <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-[hsl(12_14%_88%)] px-3 py-2">
          {stepper.steps.map((step, index) => (
            <li key={step.id} className="flex items-center">
              {index > 0 && <span aria-hidden className="mx-1.5 h-px w-4 shrink-0 bg-[hsl(var(--tilo)/0.35)]" />}
              <span
                data-step={step.id}
                data-state={step.state}
                aria-current={step.state === "current" ? "step" : undefined}
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 text-base leading-snug md:text-sm md:leading-none",
                  step.state === "current" && "font-semibold",
                  step.state === "upcoming" && "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs",
                    step.state === "current" && "border-transparent bg-[hsl(var(--tilo-deep))] text-white",
                    step.state === "complete" && "border-[hsl(var(--tilo)/0.45)] bg-[hsl(var(--tilo-wash))] text-[hsl(var(--tilo-ink))]",
                    step.state === "upcoming" && "border-dashed",
                  )}
                >
                  {step.state === "complete" ? <Check className="size-3" aria-hidden /> : index + 1}
                </span>
                {t(`steps.${step.id}`)}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <Dialog open={closeMode != null} onOpenChange={(open) => { if (!open) setCloseMode(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{closeMode === "lost" ? t("lost") : t("won")}</DialogTitle>
            <DialogDescription>
              {closeMode === "lost" ? t("lostPrompt") : t("wonPrompt")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const mode = closeMode;
              if (!mode) return;
              void run(async () => {
                const saved = await changeStatusAction(dossier.id, mode === "lost"
                  ? { status: "VERLOREN", lostReason: String(data.get("lostReason") ?? "") }
                  : { status: "GEWONNEN", acceptedQuoteId: String(data.get("accepted") ?? "") });
                if (!saved.error) {
                  setCloseMode(null);
                  if (mode === "won") playWinConfetti();
                  if (mode === "lost") playLostCry();
                }
                return saved;
              });
            }}
          >
            {closeMode === "lost" ? (
              <label className="space-y-1 text-sm">
                <span>{t("lostReason")}</span>
                <Input name="lostReason" required maxLength={500} />
              </label>
            ) : (
              <WinningQuoteChoices quotes={versions} />
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCloseMode(null)}>{t("cancel")}</Button>
              <Button type="submit" disabled={busy || (closeMode === "won" && !canChooseWinner)}>{t("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <section className="tilo-frame overflow-hidden" data-testid="dossier-parties">
        <div className="grid grid-cols-1 gap-px bg-[hsl(215_14%_84%)] md:grid-cols-2 xl:grid-cols-3 dark:bg-[hsl(210_8%_26%)]">
          <PartyCard
            title={p("groupProject")}
            testId="dossier-project"
            heading="h3"
            titleClassName="text-sm font-medium md:text-[13px]"
            className={`${partyCell} md:col-span-2 xl:col-span-1 xl:row-span-2`}
            actions={!dossier.terminal ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                data-testid="edit-dossier-project"
                onClick={() => setEditingProject(true)}
              >
                {t("editDossier")}
              </Button>
            ) : null}
          >
            <PartyLines
              wide
              lines={[
                { label: t("name"), field: "name", value: dossier.name, testId: "dossier-project-description" },
                {
                  label: t("customer"),
                  field: "customer",
                  value: dossier.customer.name,
                  node: (
                    <Link className="underline-offset-4 hover:underline" href={`/crm/accounts/${dossier.customer.id}`}>
                      {dossier.customer.name}
                    </Link>
                  ),
                },
                { label: t("seller"), field: "seller", value: dossier.seller, testId: "dossier-seller" },
                { label: p("type"), field: "type", value: choice(dossier.projectGroup, "groups"), testId: "dossier-project-group" },
                { label: t("priceRequestDate"), field: "price-request-date", value: dossier.priceRequestDate ?? dossier.requestDate },
                { label: t("projectNumber"), field: "project-number", value: dossier.number },
                {
                  label: t("executionProjectNumber"),
                  field: "execution-project-number",
                  value: dossier.executionProjectNumber,
                  testId: "execution-project-number",
                  node: dossier.executionProjectNumber ? (
                    <Link className="underline-offset-4 hover:underline" href={`/projectleiding/projecten/${dossier.id}`}>
                      {dossier.executionProjectNumber}
                    </Link>
                  ) : undefined,
                },
                { label: t("architect"), field: "architect", value: architect },
                { label: t("status"), field: "status", value: statusLabel, status: stepper.currentLabel },
              ]}
            />
            <DossierRemarkField dossierId={dossier.id} value={dossier.remark} locked={dossier.terminal} />
            <label className="flex items-center gap-2 pt-1 text-[13px]" data-testid="projectleiding-action">
              <input
                type="checkbox"
                className="size-3.5 accent-[hsl(var(--tilo))]"
                checked={actionOn}
                disabled={busy}
                onChange={(event) => {
                  const next = event.target.checked;
                  setActionOn(next);
                  void (async () => {
                    setBusy(true);
                    setError(null);
                    const saved = await setProjectleidingActionAction(dossier.id, next);
                    setBusy(false);
                    if (saved.error) {
                      setActionOn(!next);
                      setError(saved.error);
                      return;
                    }
                    router.refresh();
                  })();
                }}
              />
              <span>{t("projectleidingAction")}</span>
            </label>
            {dossier.lostReason && <p>{t("lostReasonLine", { reason: dossier.lostReason })}</p>}
            {editingProject && (
              <DossierProjectDialog
                dossier={dossier}
                lockSeller={lockSeller}
                onClose={() => setEditingProject(false)}
                onSaved={() => {
                  setEditingProject(false);
                  router.refresh();
                }}
              />
            )}
          </PartyCard>
          <PartyCard title={p("customerAddress")} testId="customer-address" className={partyCell}>
            <PartyLines
              lines={[
                ...addressLines("customer", customerPlace),
                { label: t("phone"), field: "customer-phone", value: dossier.customer.phone },
                { label: t("gsm"), field: "customer-mobile", value: dossier.customer.mobile },
              ]}
            />
          </PartyCard>
          <PartyCard title={t("siteAddress")} testId="site-address" className={partyCell}>
            <PartyLines lines={addressLines("site", sitePlace)} />
          </PartyCard>
          <PartyCard title={p("tabs.facturatie")} testId="billing-address" className={partyCell}>
            <PartyLines
              lines={[
                { label: t("name"), field: "billing-name", value: dossier.customer.name },
                ...addressLines("billing", customerPlace),
              ]}
            />
          </PartyCard>
          <PartyCard title={p("tabs.contact")} testId="project-contact" className={partyCell}>
            <PartyLines
              lines={[
                { label: t("email"), field: "customer-email", value: dossier.customer.email },
                { label: t("vatNumber"), field: "customer-vat", value: dossier.customer.vat, testId: "dossier-vat-number" },
                { label: t("vat"), field: "customer-vat-choice", value: choice(dossier.customer.vatChoice, "vatChoice"), testId: "dossier-vat-choice" },
                { label: t("contactType"), field: "customer-role", value: choice(dossier.customer.role, "roles") },
              ]}
            />
          </PartyCard>
          <PartyCard title={t("followUp")} testId="dossier-follow-up" className={partyCell}>
            <ul className="tilo-rows text-sm">
              {dossier.channels.map((event) => (
                <li key={event.id} className="py-2">
                  {event.at} · {(event.channel === "EMAIL_OFFERTE" || event.channel === "EMAIL_SELLER") ? t("followUpChannels.EMAIL_SELLER") : t.has(`followUpChannels.${event.channel}`) ? t(`followUpChannels.${event.channel}`) : followUpChannelLabel(event.channel)} · {event.seller}
                  {event.original ? ` · ${t("original")}` : ""}
                  {event.note ? ` · ${event.note}` : ""}
                </li>
              ))}
            </ul>
            {!dossier.terminal && (
              <form
                className="mt-2 grid gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const data = new FormData(form);
                  void run(async () => {
                    const saved = await addChannelAction(dossier.id, {
                      channel: String(data.get("channel")) as RequestChannel,
                      date: String(data.get("date")),
                      note: String(data.get("note") ?? ""),
                    });
                    if (!saved.error) form.reset();
                    return saved;
                  });
                }}
              >
                <select name="channel" aria-label={t("channel")} className="h-9 w-full rounded-md border bg-transparent px-2 text-sm" defaultValue="PHONE">
                  {FOLLOW_UP_CHANNELS.map((item) => <option key={item} value={item}>{t(`followUpChannels.${item}`)}</option>)}
                </select>
                <Input name="date" type="date" defaultValue={today} required className="w-full" />
                <Input name="note" placeholder={t("note")} className="w-full" />
                <Button type="submit" variant="secondary" disabled={busy} className="w-fit">{t("addFollowUp")}</Button>
              </form>
            )}
          </PartyCard>
          {currentUserId && (
            <PartyCard title={t("followUpTasks")} testId="dossier-tasks" className={partyCell}>
              <FollowUpTasks
                embed
                key={taskQuoteId ?? "dossier"}
                dossierId={dossier.id}
                tasks={tasks}
                assignees={assignees}
                quotes={versions.map((quote) => ({ id: quote.id, name: quote.pdfName }))}
                currentUserId={currentUserId}
                canWrite={!dossier.terminal}
                presetQuoteId={taskQuoteId}
              />
            </PartyCard>
          )}
          <PartyCard title="Afspraken" testId="dossier-appointments-card" className={partyCell}>
            <DossierPlanningAppointments bare appointments={appointments} testId="dossier-appointments" />
          </PartyCard>
        </div>
      </section>
      <section className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 [&>*]:min-w-0" data-testid="dossier-lower">
        <CollapsibleBlock
          title={t("quotes")}
          titleClassName="text-sm font-medium"
          className={`tilo-frame min-w-0 space-y-3 p-3 text-sm md:col-span-2 ${quoteDragging ? "bg-[hsl(var(--tilo-wash))]" : ""}`}
          bodyClassName="space-y-4"
          onDragOver={(event) => {
            if (dossier.terminal) return;
            event.preventDefault();
            setQuoteDragging(true);
          }}
          onDragLeave={() => setQuoteDragging(false)}
          onDrop={(event) => {
            if (dossier.terminal) return;
            event.preventDefault();
            event.stopPropagation();
            setQuoteDragging(false);
            void storeOfferte(event.dataTransfer.files[0]);
          }}
          actions={!dossier.terminal ? (
            <>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                aria-label={t("addQuote")}
                disabled={busy}
                onClick={() => quoteInput.current?.click()}
              >
                <Plus />
              </Button>
              <input
                ref={quoteInput}
                className="sr-only"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => {
                  void storeOfferte(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </>
          ) : null}
        >
          {quoteRows.length === 0 && <p className="text-muted-foreground">{t("noQuotes")}</p>}
          {quoteRows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tilo-grid tilo-stack w-full text-base md:text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">{t("quote")}</th>
                    <th className="pb-2 pr-3 font-medium">{t("date")}</th>
                    <th className="pb-2 pr-3 font-medium">{t("grossTotal")}</th>
                    <th className="pb-2 font-medium">{t("sent")}</th>
                  </tr>
                </thead>
                <tbody>
                  {quoteRows.map((quote) => (
                    <tr key={quote.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3" data-label={t("quote")}>
                        <OpenStoredFile kind="document" id={quote.pdfId} name={quote.pdfName} mimeType="application/pdf" className="font-medium underline break-all">{quote.pdfName}</OpenStoredFile>
                        {quote.won && (
                          <span className="ml-2 text-xs font-medium" data-quote-won={quote.id}>{t("won")}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3" data-label={t("date")}>{quote.date}</td>
                      <td className="py-2.5 pr-3" data-label={t("grossTotal")}>
                        <span
                          className={cn("tabular-nums", quote.gross == null && "text-muted-foreground")}
                          data-quote-gross={quote.id}
                          data-total-bruto=""
                        >
                          {shownPrice(quote.gross, t("noPrice"))}
                        </span>
                      </td>
                      <td className="py-2.5" data-label={t("sent")}>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {quote.sentAt ? (
                            <p>{t("sentOn", { date: quote.sentAt })}</p>
                          ) : !dossier.terminal ? (
                            <Button type="button" size="sm" disabled={busy} onClick={() => sendQuote(quote.id, quote.pdfId)}>{t("send")}</Button>
                          ) : null}
                          {quote.sentAt && !quote.won && !dossier.terminal && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy}
                              data-mark-won={quote.id}
                              onClick={() => void run(async () => {
                                const saved = await setQuoteWonAction(dossier.id, quote.id, true);
                                if (!saved.error) playWinConfetti();
                                return saved;
                              })}
                            >
                              {t("markWon")}
                            </Button>
                          )}
                          {quote.won && !dossier.terminal && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              data-unmark-won={quote.id}
                              onClick={() => void run(() => setQuoteWonAction(dossier.id, quote.id, false))}
                            >
                              {t("unmarkWon")}
                            </Button>
                          )}
                          {!dossier.terminal && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              data-task-quote={quote.id}
                              onClick={() => setTaskQuoteId(quote.id)}
                            >
                              {t("followUpTaskOnQuote")}
                            </Button>
                          )}
                          {!dossier.terminal && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              data-delete-quote={quote.id}
                              onClick={() => setQuoteToDelete({ id: quote.id, name: quote.pdfName })}
                            >
                              {t("deleteQuote")}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Dialog open={quoteToDelete != null} onOpenChange={(open) => { if (!open) setQuoteToDelete(null); }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("deleteQuoteTitle")}</DialogTitle>
                <DialogDescription>
                  {t("deleteQuotePrompt", { name: quoteToDelete?.name ?? "" })}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" data-cancel-delete-quote onClick={() => setQuoteToDelete(null)}>{t("cancel")}</Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  data-confirm-delete-quote
                  onClick={() => {
                    const target = quoteToDelete;
                    if (!target) return;
                    void run(async () => {
                      const saved = await deleteOfferteAction(dossier.id, target.id);
                      if (!saved.error) setQuoteToDelete(null);
                      return saved;
                    });
                  }}
                >
                  {t("deleteQuoteConfirm")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog
            open={priceFile != null}
            onOpenChange={(open) => {
              if (!open) {
                setPriceFile(null);
                setPrice("");
              }
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("grossTotal")}</DialogTitle>
                <DialogDescription>
                  {priceFile
                    ? t("grossMissingFile", { file: priceFile.fileName })
                    : t("grossMissing")}
                </DialogDescription>
              </DialogHeader>
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void storeOffertePrice();
                }}
              >
                <label className="space-y-1 text-sm">
                  <span>{t("grossTotal")}</span>
                  <Input
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    inputMode="decimal"
                    placeholder="0,00"
                    required
                    autoFocus
                  />
                </label>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setPriceFile(null);
                      setPrice("");
                    }}
                  >
                    {t("cancel")}
                  </Button>
                  <Button type="submit" disabled={busy || price.trim() === ""}>{t("save")}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CollapsibleBlock>

        <div className="space-y-3">
          <NacalculatieBlok
            dossierId={dossier.id}
            locked={dossier.terminal}
            modus="offerte"
            view={bouwNacalculatie({
              overzicht: calculatie,
              bevestigingen: [],
              bestellingen: bestellingenUitDocumenten(dossier.documents),
              minuten: null,
              openInklok: false,
            })}
          />
          <DossierFiles
            dossierId={dossier.id}
            documents={dossier.documents}
            locked={dossier.terminal}
            pendingAttachments={pendingAttachments}
            promptAttachments={promptAttachments}
          />
        </div>

        {/* Out of flow from md up, so this column stays as tall as documentbeheer and the windows scroll inside it. */}
        <div className="relative min-w-0 self-stretch" data-testid="dossier-positions-pane">
          <div className="md:absolute md:inset-0 md:overflow-y-auto">
            <QuotePositionsSection
              dossierId={dossier.id}
              quotes={quoteRows.map((quote) => ({ pdfId: quote.pdfId, pdfName: quote.pdfName, date: quote.date, addedAt: quote.addedAt }))}
            />
          </div>
        </div>
      </section>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
