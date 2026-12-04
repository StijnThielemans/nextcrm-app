"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { createServiceDossierAction, searchServiceCustomersAction, searchServiceProjectsAction, suggestServiceCustomersAction } from "@/actions/service/actions";
import { ACCOUNT_ROLE_LABELS, ACCOUNT_ROLES, VAT_CHOICE_LABELS, VAT_CHOICES } from "@/lib/sales/aanvraag-fields";
import type { CustomerHit, ProjectHit } from "@/lib/service/data";
import { ORIGIN_LABEL, PRIORITY_LABEL, SERVICE_MAILBOX, SERVICE_ORIGINS, SERVICE_PRIORITIES, type ServiceOrigin } from "@/lib/service/labels";
import { brusselsToday } from "@/lib/service/rules";

const field = "h-9 w-full rounded border bg-background px-2 text-sm";

export function DossierForm({
  initial,
  assignees,
}: {
  initial: {
    origin: ServiceOrigin;
    account: CustomerHit | null;
    project: ProjectHit | null;
    email: { id: string; subject: string; fromName: string | null; fromEmail: string | null; body: string | null } | null;
  };
  assignees: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState<ServiceOrigin>(initial.origin);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [account, setAccount] = useState<CustomerHit | null>(initial.account);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerHits, setCustomerHits] = useState<CustomerHit[]>([]);
  const [project, setProject] = useState<ProjectHit | null>(initial.project);
  const [projectQuery, setProjectQuery] = useState("");
  const [projectHits, setProjectHits] = useState<ProjectHit[]>([]);
  const [street, setStreet] = useState(initial.project?.street ?? "");
  const [postalCode, setPostalCode] = useState(initial.project?.postalCode ?? "");
  const [city, setCity] = useState(initial.project?.city ?? "");
  const [country, setCountry] = useState(initial.project?.country ?? "BE");
  const [title, setTitle] = useState(initial.email?.subject ?? "");
  const [description, setDescription] = useState(initial.email?.body ?? "");
  const [reportedAt, setReportedAt] = useState(brusselsToday());
  const [assigneeId, setAssigneeId] = useState("");
  const [priority, setPriority] = useState("NORMAAL");
  const [nextAction, setNextAction] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [contactName, setContactName] = useState(initial.email?.fromName ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState(initial.email?.fromEmail ?? "");
  const [customer, setCustomer] = useState({
    name: "",
    email: "",
    phone: "",
    mobile: "",
    street: "",
    postalCode: "",
    city: "",
    country: "BE",
    vat: "",
    vatChoice: "EXCL_21",
    role: "CUSTOMER",
  });
  const [suggestions, setSuggestions] = useState<CustomerHit[]>([]);

  useEffect(() => {
    if (customerQuery.trim().length < 2) return;
    const timer = window.setTimeout(() => {
      searchServiceCustomersAction(customerQuery).then(setCustomerHits).catch(() => setCustomerHits([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [customerQuery]);

  useEffect(() => {
    if (projectQuery.trim().length < 2) return;
    const timer = window.setTimeout(() => {
      searchServiceProjectsAction(projectQuery).then(setProjectHits).catch(() => setProjectHits([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [projectQuery]);

  useEffect(() => {
    if (!creatingCustomer) return;
    const timer = window.setTimeout(() => {
      suggestServiceCustomersAction(customer.email, customer.phone || customer.mobile).then(setSuggestions).catch(() => setSuggestions([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [creatingCustomer, customer.email, customer.phone, customer.mobile]);

  function applyProject(hit: ProjectHit) {
    setProject(hit);
    setProjectHits([]);
    setProjectQuery("");
    if (hit.customerId) {
      setCreatingCustomer(false);
      setAccount({
        id: hit.customerId,
        name: hit.customerName ?? "Klant",
        number: null,
        email: null,
        phone: null,
        street: null,
        postalCode: null,
        city: null,
      });
    }
    setStreet((value) => value || hit.street || "");
    setPostalCode((value) => value || hit.postalCode || "");
    setCity((value) => value || hit.city || "");
    setCountry((value) => value || hit.country || "BE");
  }

  function useSuggestion(hit: CustomerHit) {
    setCreatingCustomer(false);
    setAccount(hit);
    setSuggestions([]);
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await createServiceDossierAction({
        reportedAt,
        accountId: creatingCustomer ? undefined : account?.id,
        customer: creatingCustomer ? customer : undefined,
        projectId: project?.id ?? null,
        origin,
        title,
        description,
        street,
        postalCode,
        city,
        country,
        assigneeId: assigneeId || null,
        priority,
        nextAction,
        followUpDate: followUpDate || null,
        contactName,
        contactPhone,
        contactEmail,
        emailId: initial.email?.id ?? null,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      router.push(`/dienst-na-verkoop/dossiers/${result.id}`);
    });
  }

  return (
    <form
      className="tilo-frame space-y-4 p-4"
      data-testid="service-new-dossier"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {error && <p className="rounded border border-destructive/40 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Herkomst</legend>
        <div className="flex flex-wrap gap-3 text-sm">
          {SERVICE_ORIGINS.map((item) => (
            <label key={item} className="flex items-center gap-2">
              <input type="radio" name="origin" checked={origin === item} onChange={() => setOrigin(item)} />
              {ORIGIN_LABEL[item]}
            </label>
          ))}
        </div>
        {origin === "EMAIL" && <p className="text-xs text-muted-foreground">Bus {SERVICE_MAILBOX}</p>}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Klant</h2>
            <button type="button" className="text-sm underline" onClick={() => setCreatingCustomer((value) => !value)}>
              {creatingCustomer ? "Bestaande klant" : "Nieuwe klant"}
            </button>
          </div>
          {creatingCustomer ? (
            <div className="grid gap-2">
              <input className={field} placeholder="Naam" value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} required />
              <input className={field} placeholder="E-mail" value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} required />
              <input className={field} placeholder="Telefoon" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} />
              <input className={field} placeholder="Gsm" value={customer.mobile} onChange={(event) => setCustomer({ ...customer, mobile: event.target.value })} />
              <input className={field} placeholder="Straat" value={customer.street} onChange={(event) => setCustomer({ ...customer, street: event.target.value })} required />
              <div className="grid grid-cols-2 gap-2">
                <input className={field} placeholder="Postcode" value={customer.postalCode} onChange={(event) => setCustomer({ ...customer, postalCode: event.target.value })} required />
                <input className={field} placeholder="Gemeente" value={customer.city} onChange={(event) => setCustomer({ ...customer, city: event.target.value })} required />
              </div>
              <input className={field} placeholder="Btw-nummer" value={customer.vat} onChange={(event) => setCustomer({ ...customer, vat: event.target.value })} />
              <select className={field} value={customer.role} onChange={(event) => setCustomer({ ...customer, role: event.target.value })}>
                {ACCOUNT_ROLES.map((role) => <option key={role} value={role}>{ACCOUNT_ROLE_LABELS[role]}</option>)}
              </select>
              <select className={field} value={customer.vatChoice} onChange={(event) => setCustomer({ ...customer, vatChoice: event.target.value })}>
                {VAT_CHOICES.map((choice) => <option key={choice} value={choice}>{VAT_CHOICE_LABELS[choice]}</option>)}
              </select>
              {suggestions.length > 0 && (
                <div className="rounded border p-2 text-sm" data-testid="service-customer-suggestion">
                  <p className="mb-1 text-muted-foreground">Zelfde telefoon of e-mail</p>
                  {suggestions.map((hit) => (
                    <button key={hit.id} type="button" className="block underline" onClick={() => useSuggestion(hit)}>
                      Gebruik {hit.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <input className={field} placeholder="Naam, klantnummer, e-mail of telefoon" value={customerQuery} onChange={(event) => setCustomerQuery(event.target.value)} />
              {account && <p className="text-sm">Gekozen: <strong>{account.name}</strong>{account.number ? ` · ${account.number}` : ""}</p>}
              {customerHits.map((hit) => (
                <button key={hit.id} type="button" className="block w-full rounded border px-2 py-1 text-left text-sm" onClick={() => { setAccount(hit); setCustomerHits([]); setCustomerQuery(""); }}>
                  {hit.name}{hit.number ? ` · ${hit.number}` : ""}{hit.email ? ` · ${hit.email}` : ""}{hit.phone ? ` · ${hit.phone}` : ""}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-medium">Project</h2>
          <input className={field} placeholder="Projectnummer, ook afgesloten" value={projectQuery} onChange={(event) => setProjectQuery(event.target.value)} />
          {project && (
            <p className="text-sm">
              {project.number} · {project.name || "Project"} · {project.customerName || "Klant"} · {[project.street, project.postalCode, project.city].filter(Boolean).join(", ") || "Geen werfadres"}
              {project.closed ? " · afgesloten" : ""}
              <button type="button" className="ml-2 underline" onClick={() => setProject(null)}>Loskoppelen</button>
            </p>
          )}
          {projectHits.map((hit) => (
            <button key={hit.id} type="button" className="block w-full rounded border px-2 py-1 text-left text-sm" onClick={() => applyProject(hit)}>
              {hit.number} · {hit.name || "Project"} · {hit.customerName || "Klant"} · {[hit.postalCode, hit.city].filter(Boolean).join(" ")}
              {hit.closed ? " · afgesloten" : ""}
            </button>
          ))}
        </section>
      </div>

      <section className="grid gap-2 md:grid-cols-4">
        <h2 className="text-sm font-medium md:col-span-4">Interventieadres</h2>
        <input className={`${field} md:col-span-2`} placeholder="Straat" value={street} onChange={(event) => setStreet(event.target.value)} />
        <input className={field} placeholder="Postcode" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
        <input className={field} placeholder="Gemeente" value={city} onChange={(event) => setCity(event.target.value)} />
      </section>

      <section className="grid gap-2 md:grid-cols-2">
        <label className="text-sm">Dossiernummer
          <input className={field} value="Wordt gegeven bij opslaan" readOnly />
        </label>
        <label className="text-sm">Meldingsdatum
          <input className={field} type="date" value={reportedAt} onChange={(event) => setReportedAt(event.target.value)} required />
        </label>
        <label className="text-sm md:col-span-2">Titel
          <input className={field} value={title} onChange={(event) => setTitle(event.target.value)} required />
        </label>
        <label className="text-sm md:col-span-2">Omschrijving
          <textarea className="min-h-24 w-full rounded border bg-background px-2 py-1 text-sm" value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label className="text-sm">Status
          <input className={field} value="Te beoordelen" readOnly />
        </label>
        <label className="text-sm">Verantwoordelijke
          <select className={field} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Niemand</option>
            {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Prioriteit
          <select className={field} value={priority} onChange={(event) => setPriority(event.target.value)}>
            {SERVICE_PRIORITIES.map((item) => <option key={item} value={item}>{PRIORITY_LABEL[item]}</option>)}
          </select>
        </label>
        <label className="text-sm">Volgende actie
          <input className={field} value={nextAction} onChange={(event) => setNextAction(event.target.value)} />
        </label>
        <label className="text-sm">Opvolgdatum
          <input className={field} type="date" value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} />
        </label>
        <label className="text-sm">Klantcontact
          <input className={field} value={contactName} onChange={(event) => setContactName(event.target.value)} />
        </label>
        <label className="text-sm">Telefoon contact
          <input className={field} value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} />
        </label>
        <label className="text-sm">E-mail contact
          <input className={field} value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} />
        </label>
      </section>
      <button type="submit" disabled={pending} className="h-9 rounded bg-[#008080] px-4 text-sm text-white">
        {pending ? "Bewaren…" : "Dossier bewaren"}
      </button>
    </form>
  );
}
