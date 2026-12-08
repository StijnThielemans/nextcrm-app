"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import {
  addServiceFileAction,
  addServicePositionAction,
  approveServiceAction,
  registerServiceEmailAction,
  registerServiceWorkAction,
  updateServiceDossierAction,
} from "@/actions/service/actions";
import { ServiceFlows } from "@/components/service/ServiceFlows";
import { DoelUrenBlok } from "@/components/uren/DoelUren";
import { uploadServiceFile } from "@/components/service/upload-file";
import type { ServiceDetail } from "@/lib/service/data";
import type { DoelUren } from "@/lib/uren/types";
import {
  SERVICE_COMPONENTS,
  SERVICE_ORIGINS,
  SERVICE_PRIORITIES,
  SERVICE_STATUSES,
  SERVICE_WARRANTIES,
} from "@/lib/service/labels";
import { formatWaitingSince } from "@/lib/service/rules";

const field = "h-9 w-full rounded border bg-background px-2 text-sm";

export function DossierScreen({
  dossier,
  assignees,
  uren = { spans: [], open: [], totalMinutes: null, totalLabel: null },
}: {
  dossier: ServiceDetail;
  assignees: { id: string; name: string }[];
  uren?: DoelUren;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function run(work: () => Promise<{ error?: string; ok?: true; created?: boolean } | void>): Promise<boolean> {
    setError(null);
    setNotice(null);
    return new Promise((resolve) => {
      startTransition(async () => {
        const result = await work();
        if (result && "error" in result && result.error) {
          setError(result.error);
          resolve(false);
          return;
        }
        if (result && "created" in result && result.created === false) setNotice("Deze goedkeuring stond al op de wachtlijst.");
        router.refresh();
        resolve(true);
      });
    });
  }

  return (
    <div className="space-y-4" data-testid="service-dossier">
      <header className="tilo-frame space-y-2 p-4">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <span aria-hidden className="h-4 w-[3px] rounded-full bg-[#008080]" />
          {dossier.number}
        </h1>
        <p className="text-sm">{dossier.title}</p>
        <p className="text-sm text-muted-foreground">
          <Link className="underline" href={`/crm/accounts/${dossier.customerId}`}>{dossier.customer}</Link>
          {dossier.projectId && dossier.projectNumber && (
            <>
              {" · "}
              <Link className="underline" href={`/projectleiding/projecten/${dossier.projectId}`}>{dossier.projectNumber}</Link>
            </>
          )}
        </p>
      </header>
      <DoelUrenBlok uren={uren} testId="service-uren" />
      <ServiceFlows
        dossierId={dossier.id}
        projectId={dossier.projectId}
        projectNumber={dossier.projectNumber}
        postalCode={dossier.postalCode}
        city={dossier.city}
        sheet={dossier.sheet}
        orders={dossier.orders}
        quotes={dossier.quotes}
        assignees={assignees}
        costs={dossier.costs}
      />
      {error && <p className="rounded border border-destructive/40 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
      {notice && <p className="rounded border px-3 py-2 text-sm">{notice}</p>}

      <DossierFields dossier={dossier} assignees={assignees} pending={pending} onSave={(input) => run(() => updateServiceDossierAction(dossier.id, input))} />
      <Positions dossier={dossier} pending={pending} onAdd={(input) => run(() => addServicePositionAction(dossier.id, input))} onFile={(positionId, file) => run(async () => addServiceFileAction(dossier.id, { file, kind: "PHOTO", positionId }))} />
      <Emails dossier={dossier} pending={pending} onSave={(input) => run(() => registerServiceEmailAction(dossier.id, input))} />
      <Files dossier={dossier} pending={pending} onFile={(file, kind) => run(() => addServiceFileAction(dossier.id, { file, kind }))} />
      <Interventions dossier={dossier} pending={pending} onApprove={(input) => run(() => approveServiceAction(dossier.id, input))} onWork={(id, input) => run(() => registerServiceWorkAction(id, { ...input, dossierId: dossier.id }))} onPhoto={(interventionId, file) => run(() => addServiceFileAction(dossier.id, { file, kind: "PHOTO", interventionId }))} />
      <section className="tilo-frame p-4">
        <h2 className="mb-2 text-sm font-medium">Historiek</h2>
        <ul className="space-y-1 text-sm">
          {dossier.history.map((line) => (
            <li key={line.id}>{formatWaitingSince(line.at)} · {line.message}</li>
          ))}
          {dossier.history.length === 0 && <li className="text-muted-foreground">Nog geen historiek.</li>}
        </ul>
      </section>
    </div>
  );
}

function DossierFields({
  dossier,
  assignees,
  pending,
  onSave,
}: {
  dossier: ServiceDetail;
  assignees: { id: string; name: string }[];
  pending: boolean;
  onSave: (input: Parameters<typeof updateServiceDossierAction>[1]) => void;
}) {
  const t = useTranslations("Service");
  const [title, setTitle] = useState(dossier.title);
  const [description, setDescription] = useState(dossier.description ?? "");
  const [origin, setOrigin] = useState(dossier.origin);
  const [status, setStatus] = useState(dossier.status);
  const [warranty, setWarranty] = useState(dossier.warranty);
  const [priority, setPriority] = useState(dossier.priority);
  const [assigneeId, setAssigneeId] = useState(dossier.assigneeId ?? "");
  const [nextAction, setNextAction] = useState(dossier.nextAction ?? "");
  const [followUpDate, setFollowUpDate] = useState(dossier.followUpDate ?? "");
  const [reportedAt, setReportedAt] = useState(dossier.reportedAt);
  const [street, setStreet] = useState(dossier.street ?? "");
  const [postalCode, setPostalCode] = useState(dossier.postalCode ?? "");
  const [city, setCity] = useState(dossier.city ?? "");
  const [country, setCountry] = useState(dossier.country ?? "");
  const [contactName, setContactName] = useState(dossier.contactName ?? "");
  const [contactPhone, setContactPhone] = useState(dossier.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState(dossier.contactEmail ?? "");
  const [notes, setNotes] = useState(dossier.internalNotes ?? "");

  return (
    <form
      className="tilo-frame grid gap-2 p-4 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          title,
          description,
          origin,
          status,
          warranty,
          priority,
          assigneeId: assigneeId || null,
          nextAction,
          followUpDate: followUpDate || null,
          reportedAt,
          street,
          postalCode,
          city,
          country,
          projectId: dossier.projectId,
          contactName,
          contactPhone,
          contactEmail,
          internalNotes: notes,
        });
      }}
    >
      <label className="text-sm">Titel<input className={field} value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <label className="text-sm">Meldingsdatum<input className={field} type="date" value={reportedAt} onChange={(event) => setReportedAt(event.target.value)} required /></label>
      <label className="text-sm">Herkomst
        <select className={field} value={origin} onChange={(event) => setOrigin(event.target.value as typeof origin)}>
          {SERVICE_ORIGINS.map((item) => <option key={item} value={item}>{t(`origin.${item}`)}</option>)}
        </select>
      </label>
      <label className="text-sm">Status
        <select className={field} value={status} onChange={(event) => setStatus(event.target.value as typeof status)} data-testid="service-status">
          {SERVICE_STATUSES.map((item) => <option key={item} value={item}>{t(`status.${item}`)}</option>)}
        </select>
      </label>
      <label className="text-sm">Garantiebeoordeling
        <select className={field} value={warranty} onChange={(event) => setWarranty(event.target.value as typeof warranty)} data-testid="service-warranty">
          {SERVICE_WARRANTIES.map((item) => <option key={item} value={item}>{t(`warranty.${item}`)}</option>)}
        </select>
      </label>
      <label className="text-sm">Prioriteit
        <select className={field} value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)}>
          {SERVICE_PRIORITIES.map((item) => <option key={item} value={item}>{t(`priority.${item}`)}</option>)}
        </select>
      </label>
      <label className="text-sm">Verantwoordelijke
        <select className={field} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
          <option value="">Niemand</option>
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </label>
      <label className="text-sm">Volgende actie<input className={field} value={nextAction} onChange={(event) => setNextAction(event.target.value)} /></label>
      <label className="text-sm">Opvolgdatum<input className={field} type="date" value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} /></label>
      <label className="text-sm">Afspraak
        <input className={field} value={dossier.appointment || "Nog geen afspraak"} readOnly />
      </label>
      <label className="text-sm md:col-span-2">Omschrijving
        <textarea className="min-h-20 w-full rounded border bg-background px-2 py-1 text-sm" value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      <h2 className="text-sm font-medium md:col-span-2">Interventieadres</h2>
      <input className={field} placeholder="Straat" value={street} onChange={(event) => setStreet(event.target.value)} />
      <input className={field} placeholder="Postcode" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
      <input className={field} placeholder="Gemeente" value={city} onChange={(event) => setCity(event.target.value)} />
      <input className={field} placeholder="Land" value={country} onChange={(event) => setCountry(event.target.value)} />
      <h2 className="text-sm font-medium md:col-span-2">Klantcontact</h2>
      <input className={field} placeholder="Naam" value={contactName} onChange={(event) => setContactName(event.target.value)} />
      <input className={field} placeholder="Telefoon" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} />
      <input className={`${field} md:col-span-2`} placeholder="E-mail" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} />
      <label className="text-sm md:col-span-2">Interne notities
        <textarea className="min-h-20 w-full rounded border bg-background px-2 py-1 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <button type="submit" disabled={pending} className="h-9 rounded bg-[#008080] px-4 text-sm text-white md:col-span-2">Bewaren</button>
    </form>
  );
}

function Positions({
  dossier,
  pending,
  onAdd,
  onFile,
}: {
  dossier: ServiceDetail;
  pending: boolean;
  onAdd: (input: { positionNumber?: string; location?: string; component?: string; note?: string }) => Promise<boolean>;
  onFile: (positionId: string, file: { key: string; size: number; mimeType: string; fileName: string }) => void;
}) {
  const t = useTranslations("Service");
  const [number, setNumber] = useState(dossier.projectPositions[0] ?? "");
  const [location, setLocation] = useState("");
  const [component, setComponent] = useState("");
  const [note, setNote] = useState("");
  return (
    <section className="tilo-frame space-y-3 p-4">
      <h2 className="text-sm font-medium">Ramen en deuren</h2>
      <ul className="space-y-2 text-sm">
        {dossier.positions.map((position) => (
          <li key={position.id} className="rounded border px-2 py-2">
            {[position.number, position.location, position.componentLabel].filter(Boolean).join(" · ") || "Positie"}
            {position.note ? ` — ${position.note}` : ""}
            <div className="mt-1">
              {dossier.files.filter((file) => file.positionId === position.id).map((file) => (
                <a key={file.id} className="mr-2 underline" href={file.href}>{file.name}</a>
              ))}
            </div>
            <input
              type="file"
              accept="image/*"
              disabled={pending}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                onFile(position.id, await uploadServiceFile(file));
              }}
            />
          </li>
        ))}
      </ul>
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const saved = await onAdd({ positionNumber: number, location, component, note });
          if (!saved) return;
          setLocation("");
          setNote("");
        }}
      >
        {dossier.projectPositions.length > 0 ? (
          <select className={field} value={dossier.projectPositions.includes(number) ? number : ""} onChange={(event) => setNumber(event.target.value)}>
            <option value="">Positie uit het project</option>
            {dossier.projectPositions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        ) : null}
        <input className={field} placeholder="Positienummer of referentie" value={dossier.projectPositions.includes(number) ? "" : number} onChange={(event) => setNumber(event.target.value)} />
        <input className={field} placeholder="Locatie" value={location} onChange={(event) => setLocation(event.target.value)} />
        <select className={field} value={component} onChange={(event) => setComponent(event.target.value)}>
          <option value="">Onderdeel</option>
          {SERVICE_COMPONENTS.map((item) => <option key={item} value={item}>{t(`component.${item}`)}</option>)}
        </select>
        <input className={field} placeholder="Notitie" value={note} onChange={(event) => setNote(event.target.value)} />
        <button type="submit" disabled={pending} className="h-9 rounded border px-3 text-sm">Positie toevoegen</button>
      </form>
    </section>
  );
}

function Emails({
  dossier,
  pending,
  onSave,
}: {
  dossier: ServiceDetail;
  pending: boolean;
  onSave: (input: { subject: string; fromName?: string; fromEmail: string; files?: { key: string; size: number; mimeType: string; fileName: string }[] }) => Promise<boolean>;
}) {
  const [subject, setSubject] = useState("");
  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  return (
    <section className="tilo-frame space-y-2 p-4">
      <h2 className="text-sm font-medium">E-mail</h2>
      <ul className="text-sm">
        {dossier.emails.map((email) => (
          <li key={email.id}>{email.subject} · {email.fromName || email.fromEmail}{email.linked ? " · uit de mailbox" : ""}</li>
        ))}
      </ul>
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const uploaded = [];
          for (const file of files) uploaded.push(await uploadServiceFile(file));
          const saved = await onSave({ subject, fromName, fromEmail, files: uploaded });
          if (!saved) return;
          setSubject("");
          setFromName("");
          setFromEmail("");
          setFiles([]);
        }}
      >
        <input className={field} placeholder="Onderwerp" value={subject} onChange={(event) => setSubject(event.target.value)} required />
        <input className={field} placeholder="Afzender" value={fromEmail} onChange={(event) => setFromEmail(event.target.value)} required />
        <input className={field} placeholder="Naam afzender" value={fromName} onChange={(event) => setFromName(event.target.value)} />
        <input type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
        <button type="submit" disabled={pending} className="h-9 rounded border px-3 text-sm">E-mail registreren</button>
      </form>
    </section>
  );
}

function Files({
  dossier,
  pending,
  onFile,
}: {
  dossier: ServiceDetail;
  pending: boolean;
  onFile: (file: { key: string; size: number; mimeType: string; fileName: string }, kind: "PHOTO" | "DOCUMENT") => void;
}) {
  const loose = dossier.files.filter((file) => !file.positionId && !file.interventionId);
  return (
    <section className="tilo-frame space-y-2 p-4">
      <h2 className="text-sm font-medium">Bijlagen</h2>
      <ul className="text-sm">
        {loose.map((file) => (
          <li key={file.id}><a className="underline" href={file.href}>{file.name}</a></li>
        ))}
      </ul>
      <input
        type="file"
        disabled={pending}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          const stored = await uploadServiceFile(file);
          onFile(stored, stored.mimeType.startsWith("image/") ? "PHOTO" : "DOCUMENT");
        }}
      />
    </section>
  );
}

function Interventions({
  dossier,
  pending,
  onApprove,
  onWork,
  onPhoto,
}: {
  dossier: ServiceDetail;
  pending: boolean;
  onApprove: (input: { assignment: string; durationMinutes: number; street: string; postalCode?: string; city: string; country?: string }) => void;
  onWork: (id: string, input: { workDone?: string; report?: string; parts?: { name: string; quantity?: string }[]; done?: boolean }) => Promise<boolean>;
  onPhoto: (id: string, file: { key: string; size: number; mimeType: string; fileName: string }) => void;
}) {
  const [assignment, setAssignment] = useState("");
  const [duration, setDuration] = useState("90");
  const [street, setStreet] = useState(dossier.street ?? "");
  const [postalCode, setPostalCode] = useState(dossier.postalCode ?? "");
  const [city, setCity] = useState(dossier.city ?? "");
  return (
    <section className="tilo-frame space-y-3 p-4" data-testid="service-interventions">
      <h2 className="text-sm font-medium">Interventies</h2>
      {dossier.interventions.map((visit) => (
        <InterventionCard key={visit.id} visit={visit} files={dossier.files.filter((file) => file.interventionId === visit.id)} pending={pending} onWork={onWork} onPhoto={onPhoto} />
      ))}
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          onApprove({
            assignment,
            durationMinutes: Number(duration),
            street,
            postalCode,
            city,
            country: dossier.country ?? undefined,
          });
        }}
      >
        <h3 className="text-sm font-medium md:col-span-2">Goedkeuren voor planning</h3>
        <input className={field} placeholder="Opdracht" value={assignment} onChange={(event) => setAssignment(event.target.value)} required />
        <input className={field} type="number" min={15} max={720} step={15} value={duration} onChange={(event) => setDuration(event.target.value)} aria-label="Geschatte duur in minuten" required />
        <input className={field} placeholder="Straat" value={street} onChange={(event) => setStreet(event.target.value)} required />
        <input className={field} placeholder="Postcode" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
        <input className={field} placeholder="Gemeente" value={city} onChange={(event) => setCity(event.target.value)} required />
        <button type="submit" disabled={pending} className="h-9 rounded bg-[#008080] px-3 text-sm text-white">Op de wachtlijst</button>
      </form>
    </section>
  );
}

function InterventionCard({
  visit,
  files,
  pending,
  onWork,
  onPhoto,
}: {
  visit: ServiceDetail["interventions"][number];
  files: ServiceDetail["files"];
  pending: boolean;
  onWork: (id: string, input: { workDone?: string; report?: string; parts?: { name: string; quantity?: string }[]; done?: boolean }) => Promise<boolean>;
  onPhoto: (id: string, file: { key: string; size: number; mimeType: string; fileName: string }) => void;
}) {
  const [workDone, setWorkDone] = useState(visit.workDone ?? "");
  const [report, setReport] = useState(visit.report ?? "");
  const [part, setPart] = useState("");
  const [quantity, setQuantity] = useState("");
  const [done, setDone] = useState(visit.status === "AFGEROND");
  return (
    <article className="rounded border p-3 text-sm" data-testid={`service-visit-${visit.id}`}>
      <p className="font-medium">{visit.assignment}</p>
      <p>{visit.durationLabel} · {visit.statusLabel}{visit.city ? ` · ${visit.city}` : ""}</p>
      <p>Afspraak: {visit.appointment || "nog niet gepland"}{visit.technician ? ` · ${visit.technician}` : ""}</p>
      <ul>
        {visit.parts.map((item) => <li key={item.id}>{item.name}{item.quantity ? ` · ${item.quantity}` : ""}</li>)}
      </ul>
      <div>
        {files.map((file) => <a key={file.id} className="mr-2 underline" href={file.href}>{file.name}</a>)}
      </div>
      {visit.status !== "WACHTLIJST" && (
        <form
          className="mt-2 grid gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const saved = await onWork(visit.id, {
              workDone,
              report,
              done,
              parts: part.trim() ? [{ name: part, quantity }] : [],
            });
            if (!saved) return;
            setPart("");
            setQuantity("");
          }}
        >
          <textarea className="min-h-16 rounded border bg-background px-2 py-1" placeholder="Uitgevoerde werken" value={workDone} onChange={(event) => setWorkDone(event.target.value)} />
          <textarea className="min-h-16 rounded border bg-background px-2 py-1" placeholder="Verslag" value={report} onChange={(event) => setReport(event.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <input className={field} placeholder="Onderdeel" value={part} onChange={(event) => setPart(event.target.value)} />
            <input className={field} placeholder="Aantal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={done} onChange={(event) => setDone(event.target.checked)} />
            Interventie afronden
          </label>
          <input
            type="file"
            accept="image/*"
            disabled={pending}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              onPhoto(visit.id, await uploadServiceFile(file));
            }}
          />
          <button type="submit" disabled={pending} className="h-9 rounded border px-3">Werken bewaren</button>
        </form>
      )}
    </article>
  );
}
