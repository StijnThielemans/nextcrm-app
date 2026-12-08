"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { euro } from "@/lib/facturatie/voorbeelden";
import { saveServiceFlowAction, searchServiceProjectsAction } from "@/actions/service/actions";
import {
  FINISH_ORIGINS,
  SO_ORIGINS,
  originFits,
  regionFromPostal,
  reserveDay,
  type FlowOrderChoice,
  type FlowQuoteChoice,
  type FlowSheet,
  type ServiceAfter,
  type ServiceFlow,
  type ServiceQuoteRoute,
} from "@/lib/service/flow";
import type { ServiceOrigin } from "@/lib/service/labels";
function showDate(iso: string, locale: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const tag = locale === "nl" ? "nl-BE" : locale === "fr" ? "fr-BE" : "en-GB";
  return new Intl.DateTimeFormat(tag, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))),
  );
}

const control = "min-h-11 w-full rounded border bg-background px-2 text-base";

type Costs = {
  minutes: number;
  parts: { name: string; quantity: string | null }[];
  priced: { label: string; amountCent: number }[];
};

export function ServiceFlows({
  dossierId,
  projectId,
  projectNumber,
  postalCode,
  city,
  sheet,
  orders,
  quotes,
  assignees,
  costs,
}: {
  dossierId: string;
  projectId: string | null;
  projectNumber: string | null;
  postalCode: string | null;
  city: string | null;
  sheet: FlowSheet;
  orders: FlowOrderChoice[];
  quotes: FlowQuoteChoice[];
  assignees: { id: string; name: string }[];
  costs: Costs;
}) {
  const t = useTranslations("Service");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [flow, setFlow] = useState<ServiceFlow | "">(sheet.flow ?? "");
  const [origin, setOrigin] = useState<string>(sheet.flow && originFits(sheet.flow, sheet.origin) ? sheet.origin : "");
  const [problem, setProblem] = useState(sheet.problem ?? "");
  const [pickedProject, setPickedProject] = useState(projectId ?? "");
  const [projectLabel, setProjectLabel] = useState(projectNumber ?? "");
  const [partsNeeded, setPartsNeeded] = useState<boolean | null>(sheet.partsNeeded);
  const [partsDetail, setPartsDetail] = useState(sheet.partsDetail ?? "");
  const [partsToOrder, setPartsToOrder] = useState<boolean | null>(sheet.partsToOrder);
  const [orderId, setOrderId] = useState(sheet.orderId ?? "");
  const [quoteNeeded, setQuoteNeeded] = useState<boolean | null>(sheet.quoteNeeded);
  const [quoteRoute, setQuoteRoute] = useState<ServiceQuoteRoute | "">(sheet.quoteRoute ?? "");
  const [quoteId, setQuoteId] = useState(sheet.quoteId ?? "");
  const [people, setPeople] = useState(sheet.peopleCount ? String(sheet.peopleCount) : "");
  const [crew, setCrew] = useState<string[]>(sheet.crewIds);
  const [minutes, setMinutes] = useState(sheet.estimateMinutes ? String(sheet.estimateMinutes) : "");
  const [stelling, setStelling] = useState(sheet.stelling);
  const [kraan, setKraan] = useState(sheet.kraan);
  const [hoogwerker, setHoogwerker] = useState(sheet.hoogwerker);
  const [spin, setSpin] = useState(sheet.spin);
  const [tvh, setTvh] = useState(sheet.tvh);
  const [deliveries, setDeliveries] = useState(sheet.deliveriesChecked);
  const [lift, setLift] = useState(sheet.liftOrdered);
  const [cranePlan, setCranePlan] = useState(sheet.cranePlanned);
  const [regionPlan, setRegionPlan] = useState(sheet.regionPlanned);
  const [notified, setNotified] = useState(sheet.customerNotified);
  const [onOrder, setOnOrder] = useState<boolean | null>(sheet.articlesOnOrder);
  const [delivery, setDelivery] = useState(sheet.deliveryOn ?? "");
  const [planNow, setPlanNow] = useState(sheet.planImmediately);
  const [stijn, setStijn] = useState(sheet.reportToStijn);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const region = regionFromPostal(postalCode);
  const selectedOrder = orders.find((order) => order.id === orderId) ?? null;
  const reserve = onOrder === true && delivery ? reserveDay(delivery) : sheet.reserveOn;

  function choose(next: ServiceFlow) {
    setFlow(next);
    setOrigin((current) => {
      if (originFits(next, current as ServiceOrigin)) return current;
      if (originFits(next, sheet.origin)) return sheet.origin;
      return "";
    });
    setNotice(null);
  }

  function save(after: ServiceAfter = "OPEN") {
    if (!flow || !origin) {
      setError(t("flow.choose"));
      return;
    }
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await saveServiceFlowAction(dossierId, {
        flow,
        origin,
        problem,
        projectId: pickedProject || null,
        partsNeeded,
        partsDetail,
        partsToOrder,
        orderId: orderId || null,
        quoteNeeded,
        quoteRoute: quoteRoute || null,
        quoteId: quoteId || null,
        peopleCount: people.trim() ? Number(people) : null,
        crewIds: crew,
        estimateMinutes: minutes.trim() ? Number(minutes) : null,
        stelling,
        kraan,
        hoogwerker,
        spin,
        tvh,
        deliveriesChecked: deliveries,
        liftOrdered: lift,
        cranePlanned: cranePlan,
        regionPlanned: regionPlan,
        customerNotified: notified,
        articlesOnOrder: onOrder,
        deliveryOn: delivery || null,
        planImmediately: planNow,
        reportToStijn: stijn,
        after,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      if (result.noAmount) setNotice(t("flow.noAmount"));
      else if (result.invoiceNumber) setNotice(t("flow.invoiced", { number: result.invoiceNumber }));
      else if (after === "NIET_OPGELOST" || after === "TERUG_ANALYSE") setNotice(t("flow.backAnalysis"));
      else if (after === "TERUG_PROJECTLEIDER") setNotice(t("flow.backLeader"));
      else setNotice(t("flow.saved"));
      router.refresh();
    });
  }

  return (
    <section className="tilo-frame space-y-3 p-3 sm:p-4" data-testid="service-flows">
      <h2 className="text-base font-semibold">{t("flow.title")}</h2>
      <p className="text-base text-muted-foreground">{t("flow.intro")}</p>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2" data-testid="flow-choice">
        <button type="button" className={`min-h-11 rounded border px-3 text-left text-base ${flow === "SERVICEOPDRACHT" ? "border-[#008080] bg-[#008080] text-white" : ""}`} data-testid="flow-serviceopdracht" onClick={() => choose("SERVICEOPDRACHT")}>
          <span className="block font-medium">{t("flow.service")}</span>
          <span className="block text-sm opacity-80">{t("flow.serviceHint")}</span>
        </button>
        <button type="button" className={`min-h-11 rounded border px-3 text-left text-base ${flow === "AFWERKING" ? "border-[#008080] bg-[#008080] text-white" : ""}`} data-testid="flow-afwerking" onClick={() => choose("AFWERKING")}>
          <span className="block font-medium">{t("flow.finish")}</span>
          <span className="block text-sm opacity-80">{t("flow.finishHint")}</span>
        </button>
      </div>
      {error && <p className="rounded border border-destructive/40 px-3 py-2 text-base text-destructive" role="alert">{error}</p>}
      {notice && <p className="rounded border px-3 py-2 text-base" role="status">{notice}</p>}
      {sheet.reportToStijn && (
        <p className="rounded border border-[#008080] px-3 py-2 text-base" data-testid="flow-stijn-mark">{t("flow.stijnMark")}</p>
      )}
      {flow === "SERVICEOPDRACHT" && (
        <ol className="grid grid-cols-1 gap-3" data-testid="flow-steps-SERVICEOPDRACHT">
          <Step n={1} title={t("flow.so.s1")}>
            <p>{t("flow.mailbox")}</p>
            <OriginSelect value={origin} options={SO_ORIGINS} onChange={setOrigin} label={t} />
          </Step>
          <Step n={2} title={t("flow.so.s2")}>
            <label className="grid gap-1 text-base">{t("flow.problem")}
              <textarea className="min-h-24 w-full rounded border bg-background px-2 py-2 text-base" value={problem} onChange={(event) => setProblem(event.target.value)} />
            </label>
            <ProjectPick id={pickedProject} label={projectLabel} onPick={(id, number) => { setPickedProject(id); setProjectLabel(number); }} />
            <YesNo label={t("flow.partsNeeded")} value={partsNeeded} onChange={setPartsNeeded} />
            {partsNeeded === true && (
              <>
                <label className="grid gap-1 text-base">{t("flow.whichParts")}
                  <textarea className="min-h-20 w-full rounded border bg-background px-2 py-2 text-base" value={partsDetail} onChange={(event) => setPartsDetail(event.target.value)} />
                </label>
                <YesNo label={t("flow.toOrder")} value={partsToOrder} onChange={setPartsToOrder} />
                {partsToOrder === true && (
                  <OrderPick orders={orders} orderId={orderId} onChange={setOrderId} hint={t("flow.orderHint")} />
                )}
              </>
            )}
            <YesNo label={t("flow.quoteNeeded")} value={quoteNeeded} onChange={setQuoteNeeded} />
            {quoteNeeded === true && (
              <QuotePick quotes={quotes} projectId={pickedProject} route={quoteRoute} quoteId={quoteId} onRoute={setQuoteRoute} onQuote={setQuoteId} />
            )}
            <Crew people={people} setPeople={setPeople} crew={crew} setCrew={setCrew} assignees={assignees} minutes={minutes} setMinutes={setMinutes} whoLabel={t("flow.whoCan")} />
            <p className="text-base">{t("flow.gearHint")}</p>
            <Check label={t("flow.stelling")} checked={stelling} onChange={setStelling} />
            <Check label={t("flow.kraan")} checked={kraan} onChange={setKraan} />
            <Check label={t("flow.hoogwerker")} checked={hoogwerker} onChange={setHoogwerker} />
            <Check label={t("flow.spin")} checked={spin} onChange={setSpin} />
          </Step>
          <Step n={3} title={t("flow.so.s3")}>
            <Planning
              region={region}
              city={city}
              deliveries={deliveries}
              setDeliveries={setDeliveries}
              lift={lift}
              setLift={setLift}
              crane={cranePlan}
              setCrane={setCranePlan}
              regionPlan={regionPlan}
              setRegionPlan={setRegionPlan}
              notified={notified}
              setNotified={setNotified}
            />
          </Step>
          <Step n={4} title={t("flow.so.s4")}>
            <Costs costs={costs} invoiceId={sheet.invoiceId} invoiceNumber={sheet.invoiceNumber} />
            <div className="grid grid-cols-1 gap-2">
              <button type="button" disabled={pending} className="min-h-11 rounded bg-[#008080] px-3 text-base text-white" onClick={() => save("OPGELOST")}>{t("flow.resolved")}</button>
              <button type="button" disabled={pending} className="min-h-11 rounded border px-3 text-base" onClick={() => save("NIET_OPGELOST")}>{t("flow.unresolved")}</button>
            </div>
          </Step>
          <li className="list-none"><button type="button" disabled={pending} className="min-h-11 w-full rounded border px-3 text-base" onClick={() => save("OPEN")}>{t("flow.save")}</button></li>
        </ol>
      )}
      {flow === "AFWERKING" && (
        <ol className="grid grid-cols-1 gap-3" data-testid="flow-steps-AFWERKING">
          <Step n={1} title={t("flow.finishSteps.s1")}>
            <p>{t("flow.leaderSource")}</p>
            <OriginSelect value={origin} options={FINISH_ORIGINS} onChange={setOrigin} label={t} />
          </Step>
          <Step n={2} title={t("flow.finishSteps.s2")}>
            <ProjectPick id={pickedProject} label={projectLabel} onPick={(id, number) => { setPickedProject(id); setProjectLabel(number); }} />
            <Crew people={people} setPeople={setPeople} crew={crew} setCrew={setCrew} assignees={assignees} minutes={minutes} setMinutes={setMinutes} whoLabel={t("flow.whoFits")} />
            <p className="text-base">{t("flow.extraHint")}</p>
            <Check label={t("flow.stelling")} checked={stelling} onChange={setStelling} />
            <Check label={t("flow.kraan")} checked={kraan} onChange={setKraan} />
            <Check label={t("flow.tvh")} checked={tvh} onChange={setTvh} />
            <Check label={t("flow.spin")} checked={spin} onChange={setSpin} />
            <YesNo label={t("flow.articlesOnOrder")} value={onOrder} onChange={setOnOrder} />
            {onOrder === true && (
              <div className="grid gap-2">
                <OrderPick orders={orders} orderId={orderId} onChange={setOrderId} hint={t("flow.lookupDelivery")} />
                {selectedOrder && (
                  <p className="text-base">
                    {selectedOrder.delivery
                      ? t("flow.deliveryOnOrder", { date: showDate(selectedOrder.delivery, locale) })
                      : t("flow.noDelivery")}
                  </p>
                )}
                {selectedOrder?.delivery && (
                  <button type="button" className="min-h-11 rounded border px-3 text-base" onClick={() => setDelivery(selectedOrder.delivery ?? "")}>{t("flow.useDelivery")}</button>
                )}
                <label className="grid gap-1 text-base">{t("flow.deliveryDate")}
                  <input className={control} type="date" value={delivery} onChange={(event) => setDelivery(event.target.value)} />
                </label>
                <p className="text-base" data-testid="flow-reserve">
                  {reserve ? t("flow.reserve", { date: showDate(reserve, locale) }) : t("flow.reserveMissing")}
                </p>
                <p className="text-base text-muted-foreground">{t("flow.holdNote")}</p>
              </div>
            )}
            {onOrder === false && (
              <Check label={t("flow.planNow")} checked={planNow} onChange={setPlanNow} />
            )}
          </Step>
          <Step n={3} title={t("flow.finishSteps.s3")}>
            <Planning
              region={region}
              city={city}
              deliveries={deliveries}
              setDeliveries={setDeliveries}
              lift={lift}
              setLift={setLift}
              crane={cranePlan}
              setCrane={setCranePlan}
              regionPlan={regionPlan}
              setRegionPlan={setRegionPlan}
              notified={notified}
              setNotified={setNotified}
            />
          </Step>
          <Step n={4} title={t("flow.finishSteps.s4")}>
            <Check label={t("flow.stijn")} checked={stijn} onChange={setStijn} />
            <p className="text-base text-muted-foreground">{t("flow.stijnHint")}</p>
          </Step>
          <Step n={5} title={t("flow.finishSteps.s5")}>
            <Costs costs={costs} invoiceId={sheet.invoiceId} invoiceNumber={sheet.invoiceNumber} />
            <div className="grid grid-cols-1 gap-2">
              <button type="button" disabled={pending} className="min-h-11 rounded bg-[#008080] px-3 text-base text-white" onClick={() => save("ALLES_IN_ORDE")}>{t("flow.allOk")}</button>
              <button type="button" disabled={pending} className="min-h-11 rounded border px-3 text-base" onClick={() => save("TERUG_PROJECTLEIDER")}>{t("flow.backLeaderButton")}</button>
              <button type="button" disabled={pending} className="min-h-11 rounded border px-3 text-base" onClick={() => save("TERUG_ANALYSE")}>{t("flow.backAnalysisButton")}</button>
            </div>
          </Step>
          <li className="list-none"><button type="button" disabled={pending} className="min-h-11 w-full rounded border px-3 text-base" onClick={() => save("OPEN")}>{t("flow.save")}</button></li>
        </ol>
      )}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="rounded border p-3" data-testid={`flow-step-${n}`}>
      <h3 className="mb-2 text-base font-medium">{n}. {title}</h3>
      <div className="grid grid-cols-1 gap-2">{children}</div>
    </li>
  );
}

function OriginSelect({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: readonly ServiceOrigin[];
  onChange: (value: string) => void;
  label: (key: string) => string;
}) {
  return (
    <label className="grid gap-1 text-base">{label("flow.source")}
      <select className={control} value={value} onChange={(event) => onChange(event.target.value)} data-testid="flow-origin">
        <option value="">{label("flow.pick")}</option>
        {options.map((item) => <option key={item} value={item}>{label(`origin.${item}`)}</option>)}
      </select>
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-base">
      <input type="checkbox" className="size-5" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

function YesNo({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean) => void }) {
  const t = useTranslations("Service");
  return (
    <fieldset className="grid grid-cols-1 gap-2">
      <legend className="text-base">{label}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="flex min-h-11 items-center gap-2 text-base"><input type="radio" className="size-5" checked={value === true} onChange={() => onChange(true)} />{t("flow.yes")}</label>
        <label className="flex min-h-11 items-center gap-2 text-base"><input type="radio" className="size-5" checked={value === false} onChange={() => onChange(false)} />{t("flow.no")}</label>
      </div>
    </fieldset>
  );
}

function ProjectPick({ id, label, onPick }: { id: string; label: string; onPick: (id: string, number: string) => void }) {
  const t = useTranslations("Service");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ id: string; number: string; name: string | null }[]>([]);
  return (
    <div className="grid gap-2">
      <p className="text-base">{id ? <Link className="underline" href={`/projectleiding/projecten/${id}`}>{label || t("flow.project")}</Link> : t("flow.noProject")}</p>
      <label className="grid gap-1 text-base">{t("flow.findProject")}
        <input
          className={control}
          value={query}
          onChange={async (event) => {
            const next = event.target.value;
            setQuery(next);
            setHits(next.trim().length < 2 ? [] : await searchServiceProjectsAction(next));
          }}
        />
      </label>
      {hits.map((hit) => (
        <button key={hit.id} type="button" className="min-h-11 rounded border px-3 text-left text-base" onClick={() => { onPick(hit.id, hit.number); setHits([]); setQuery(""); }}>
          {hit.number}{hit.name ? ` · ${hit.name}` : ""}
        </button>
      ))}
    </div>
  );
}

function OrderPick({ orders, orderId, onChange, hint }: { orders: FlowOrderChoice[]; orderId: string; onChange: (id: string) => void; hint: string }) {
  const t = useTranslations("Service");
  return (
    <div className="grid gap-2">
      <p className="text-base">{hint}</p>
      <label className="grid gap-1 text-base">{t("flow.order")}
        <select className={control} value={orderId} onChange={(event) => onChange(event.target.value)}>
          <option value="">{t("flow.pick")}</option>
          {orders.map((order) => <option key={order.id} value={order.id}>{order.number}</option>)}
        </select>
      </label>
      <Link className="inline-flex min-h-11 items-center underline" href={orderId ? `/crm/orders/${orderId}` : "/crm/orders"}>{t("flow.openOrders")}</Link>
    </div>
  );
}

function QuotePick({
  quotes,
  projectId,
  route,
  quoteId,
  onRoute,
  onQuote,
}: {
  quotes: FlowQuoteChoice[];
  projectId: string;
  route: ServiceQuoteRoute | "";
  quoteId: string;
  onRoute: (route: ServiceQuoteRoute) => void;
  onQuote: (id: string) => void;
}) {
  const t = useTranslations("Service");
  return (
    <div className="grid gap-2">
      <label className="flex min-h-11 items-center gap-2 text-base"><input type="radio" className="size-5" checked={route === "ZELF"} onChange={() => onRoute("ZELF")} />{t("flow.quoteSelf")}</label>
      <label className="flex min-h-11 items-center gap-2 text-base"><input type="radio" className="size-5" checked={route === "CALCULATIE"} onChange={() => onRoute("CALCULATIE")} />{t("flow.quoteCalc")}</label>
      {quotes.length > 0 && (
        <label className="grid gap-1 text-base">{t("flow.existingQuote")}
          <select className={control} value={quoteId} onChange={(event) => onQuote(event.target.value)}>
            <option value="">{t("flow.pick")}</option>
            {quotes.map((quote) => <option key={quote.id} value={quote.id}>{quote.number}</option>)}
          </select>
        </label>
      )}
      <Link className="inline-flex min-h-11 items-center underline" href={projectId ? `/projectleiding/projecten/${projectId}` : "/crm/offertes"}>{t("flow.openQuote")}</Link>
    </div>
  );
}

function Crew({
  people,
  setPeople,
  crew,
  setCrew,
  assignees,
  minutes,
  setMinutes,
  whoLabel,
}: {
  people: string;
  setPeople: (value: string) => void;
  crew: string[];
  setCrew: (value: string[]) => void;
  assignees: { id: string; name: string }[];
  minutes: string;
  setMinutes: (value: string) => void;
  whoLabel: string;
}) {
  const t = useTranslations("Service");
  return (
    <>
      <label className="grid gap-1 text-base">{t("flow.people")}
        <input className={control} inputMode="numeric" value={people} onChange={(event) => setPeople(event.target.value)} />
      </label>
      <fieldset className="grid gap-1">
        <legend className="text-base">{whoLabel}</legend>
        {assignees.map((person) => (
          <label key={person.id} className="flex min-h-11 items-center gap-2 text-base">
            <input
              type="checkbox"
              className="size-5"
              checked={crew.includes(person.id)}
              onChange={(event) => setCrew(event.target.checked ? [...crew, person.id] : crew.filter((id) => id !== person.id))}
            />
            {person.name}
          </label>
        ))}
        {assignees.length === 0 && <p className="text-base text-muted-foreground">{t("flow.noPeople")}</p>}
      </fieldset>
      <label className="grid gap-1 text-base">{t("flow.duration")}
        <input className={control} inputMode="numeric" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      </label>
    </>
  );
}

function Planning({
  region,
  city,
  deliveries,
  setDeliveries,
  lift,
  setLift,
  crane,
  setCrane,
  regionPlan,
  setRegionPlan,
  notified,
  setNotified,
}: {
  region: string | null;
  city: string | null;
  deliveries: boolean;
  setDeliveries: (value: boolean) => void;
  lift: boolean;
  setLift: (value: boolean) => void;
  crane: boolean;
  setCrane: (value: boolean) => void;
  regionPlan: boolean;
  setRegionPlan: (value: boolean) => void;
  notified: boolean;
  setNotified: (value: boolean) => void;
}) {
  const t = useTranslations("Service");
  return (
    <>
      <p className="text-base" data-region={region ?? ""}>{region ? <>{t("flow.region", { region })}{city ? ` · ${city}` : ""}</> : t("flow.noRegion")}</p>
      <Check label={t("flow.deliveries")} checked={deliveries} onChange={setDeliveries} />
      <Check label={t("flow.liftOrdered")} checked={lift} onChange={setLift} />
      <p className="text-base text-muted-foreground">{t("flow.liftHint")}</p>
      <Check label={t("flow.cranePlan")} checked={crane} onChange={setCrane} />
      <Check label={t("flow.regionPlan")} checked={regionPlan} onChange={setRegionPlan} />
      <Link className="inline-flex min-h-11 items-center underline" href="/planning/dienst-na-verkoop">{t("flow.openPlanning")}</Link>
      <Check label={t("flow.notify")} checked={notified} onChange={setNotified} />
      <p className="text-base text-muted-foreground">{t("flow.notifyHint")}</p>
    </>
  );
}

function Costs({ costs, invoiceId, invoiceNumber }: { costs: Costs; invoiceId: string | null; invoiceNumber: string | null }) {
  const t = useTranslations("Service");
  const euros = costs.priced.reduce((sum, line) => sum + line.amountCent, 0);
  return (
    <div className="grid gap-2 text-base" data-testid="flow-costs">
      <p>{t("flow.hoursOnFile", { minutes: costs.minutes })}</p>
      <ul>
        {costs.parts.map((part, index) => <li key={`${part.name}-${index}`}>{part.name}{part.quantity ? ` · ${part.quantity}` : ""} · {t("flow.noPrice")}</li>)}
        {costs.priced.map((line) => <li key={line.label}>{line.label} · {euro(line.amountCent)}</li>)}
        {costs.parts.length === 0 && costs.priced.length === 0 && <li>{t("flow.noParts")}</li>}
      </ul>
      <p>{euros > 0 ? t("flow.pricedTotal", { amount: euro(euros) }) : t("flow.noAmount")}</p>
      {invoiceId && invoiceNumber && (
        <Link className="inline-flex min-h-11 items-center underline" href={`/facturatie/aanmaken?factuur=${invoiceId}`}>{invoiceNumber}</Link>
      )}
    </div>
  );
}
