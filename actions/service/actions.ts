"use server";

import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated, type AuthzUser } from "@/lib/authz";
import { ServiceError } from "@/lib/service/errors";
import { SERVICE_ERROR_TEXT } from "@/lib/service/labels";
import {
  addServiceFile,
  addServicePosition,
  approveServiceForPlanning,
  createServiceDossier,
  linkMailboxEmail,
  listAssignees,
  registerServiceEmail,
  registerServiceWork,
  returnServiceToQueue,
  scheduleServiceIntervention,
  saveServiceFlow,
  listServiceDossiers,
  searchCustomers,
  searchProjects,
  suggestCustomers,
  updateServiceDossier,
  type CustomerHit,
  type NewServiceCustomer,
  type ProjectHit,
  type ServiceFileInput,
} from "@/lib/service/data";
import type { FlowInput } from "@/lib/service/flow";

function refresh(dossierId?: string) {
  revalidatePath("/[locale]/(routes)/dienst-na-verkoop", "page");
  revalidatePath("/[locale]/(routes)/dienst-na-verkoop/dossiers", "page");
  revalidatePath("/[locale]/(routes)/dienst-na-verkoop/wachtlijst", "page");
  revalidatePath("/[locale]/(routes)/planning/dienst-na-verkoop", "page");
  revalidatePath("/[locale]/(routes)/dienst-na-verkoop/kaart", "page");
  revalidatePath("/[locale]/(routes)/facturatie", "page");
  revalidatePath("/[locale]/(routes)/facturatie/aanmaken", "page");
  if (dossierId) revalidatePath(`/[locale]/(routes)/dienst-na-verkoop/dossiers/${dossierId}`, "page");
}

async function userOrError(): Promise<{ user: AuthzUser } | { error: string }> {
  try {
    return { user: await requireAuthenticated() };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: SERVICE_ERROR_TEXT.forbidden };
    throw error;
  }
}

function fail(error: unknown): { error: string } {
  if (error instanceof ServiceError) return { error: SERVICE_ERROR_TEXT[error.code] ?? "Opslaan is mislukt." };
  console.error("[service]", error);
  return { error: "Opslaan is mislukt." };
}

export async function searchServiceCustomersAction(query: string): Promise<CustomerHit[]> {
  const auth = await userOrError();
  if ("error" in auth) return [];
  try {
    return await searchCustomers(auth.user, query);
  } catch (error) {
    console.error("[service]", error);
    return [];
  }
}

export async function suggestServiceCustomersAction(email: string, phone: string): Promise<CustomerHit[]> {
  const auth = await userOrError();
  if ("error" in auth) return [];
  try {
    return await suggestCustomers(auth.user, email, phone);
  } catch (error) {
    console.error("[service]", error);
    return [];
  }
}

export async function searchServiceDossierHitsAction(query: string): Promise<{ id: string; number: string; title: string; customer: string }[]> {
  const auth = await userOrError();
  if ("error" in auth) return [];
  try {
    const rows = await listServiceDossiers(auth.user, { q: query });
    return rows.slice(0, 8).map((row) => ({ id: row.id, number: row.number, title: row.title, customer: row.customer }));
  } catch (error) {
    console.error("[service]", error);
    return [];
  }
}

export async function searchServiceProjectsAction(query: string): Promise<ProjectHit[]> {
  const auth = await userOrError();
  if ("error" in auth) return [];
  try {
    return await searchProjects(auth.user, query);
  } catch (error) {
    console.error("[service]", error);
    return [];
  }
}

export async function listServiceAssigneesAction(): Promise<{ id: string; name: string }[]> {
  const auth = await userOrError();
  if ("error" in auth) return [];
  try {
    return await listAssignees(auth.user);
  } catch {
    return [];
  }
}

export async function createServiceDossierAction(input: {
  reportedAt?: string;
  accountId?: string;
  customer?: NewServiceCustomer;
  projectId?: string | null;
  origin: string;
  title: string;
  description?: string;
  street?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  assigneeId?: string | null;
  priority?: string;
  nextAction?: string;
  followUpDate?: string | null;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  emailId?: string | null;
}): Promise<{ id: string; number: string } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    const created = await createServiceDossier(auth.user, input);
    refresh(created.id);
    return created;
  } catch (error) {
    return fail(error);
  }
}

export async function updateServiceDossierAction(dossierId: string, input: {
  title: string;
  description?: string;
  origin: string;
  status: string;
  priority: string;
  warranty: string;
  assigneeId?: string | null;
  nextAction?: string;
  followUpDate?: string | null;
  reportedAt: string;
  street?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  projectId?: string | null;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  internalNotes?: string;
}): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    await updateServiceDossier(auth.user, dossierId, input);
    refresh(dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function addServicePositionAction(dossierId: string, input: {
  positionNumber?: string;
  location?: string;
  component?: string;
  note?: string;
}): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    await addServicePosition(auth.user, dossierId, input);
    refresh(dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function registerServiceEmailAction(dossierId: string, input: {
  subject: string;
  fromName?: string;
  fromEmail: string;
  files?: ServiceFileInput[];
}): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    await registerServiceEmail(auth.user, dossierId, input);
    refresh(dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function linkServiceEmailAction(dossierId: string, emailId: string): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    await linkMailboxEmail(auth.user, dossierId, emailId);
    refresh(dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function addServiceFileAction(dossierId: string, input: {
  file: ServiceFileInput;
  kind: "PHOTO" | "DOCUMENT";
  positionId?: string | null;
  interventionId?: string | null;
}): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    await addServiceFile(auth.user, dossierId, input);
    refresh(dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function approveServiceAction(dossierId: string, input: {
  assignment: string;
  durationMinutes: number;
  street: string;
  postalCode?: string;
  city: string;
  country?: string;
}): Promise<{ id: string; created: boolean } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    const result = await approveServiceForPlanning(auth.user, dossierId, input);
    refresh(dossierId);
    return result;
  } catch (error) {
    return fail(error);
  }
}

export async function scheduleServiceAction(input: {
  interventionId: string;
  technicianId: string;
  day: string;
  startMinutes: number;
}): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    const saved = await scheduleServiceIntervention(auth.user, input.interventionId, input);
    refresh(saved.dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function returnServiceToQueueAction(jobOrId: string): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  const interventionId = jobOrId.startsWith("service:") ? jobOrId.slice("service:".length) : jobOrId;
  try {
    await returnServiceToQueue(auth.user, interventionId);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function registerServiceWorkAction(interventionId: string, input: {
  workDone?: string;
  report?: string;
  parts?: { name: string; quantity?: string }[];
  done?: boolean;
  dossierId: string;
}): Promise<{ ok: true } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    await registerServiceWork(auth.user, interventionId, input);
    refresh(input.dossierId);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function saveServiceFlowAction(
  dossierId: string,
  input: FlowInput,
): Promise<{ ok: true; invoiceNumber: string | null; noAmount: boolean } | { error: string }> {
  const auth = await userOrError();
  if ("error" in auth) return auth;
  try {
    const saved = await saveServiceFlow(auth.user, dossierId, input);
    refresh(dossierId);
    return { ok: true, ...saved };
  } catch (error) {
    return fail(error);
  }
}
