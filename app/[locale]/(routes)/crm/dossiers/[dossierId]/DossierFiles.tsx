"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, FileText, Folder, Pencil } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { CollapsibleBlock } from "@/components/sales/CollapsibleBlock";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import { ASSIGNABLE_DOCUMENT_CATEGORIES, type DossierDocumentCategory } from "@/lib/sales/labels";
import { groupDocumentsIntoFolders, type DocumentFolder } from "@/lib/sales/document-folders";
import { KOSTCATEGORIEEN } from "@/lib/projectleiding/kostcategorie";
import {
  LOS_BESTELD,
  LOS_BESTELD_LABEL,
  ORDER_SUPPLIERS,
  documentOrderPrefix,
  orderUploadDecision,
  orderUploadMessage,
} from "@/lib/projectleiding/order-suppliers";
import {
  attachDossierDocumentAction,
  changeDossierDocumentCategoryAction,
  deleteDossierDocumentAction,
} from "@/actions/crm/sales/actions";
import { uploadDocumentFile } from "../../sales/upload-pdf";
import { FileAttachmentsDialog } from "../../sales/FileAttachmentsDialog";
import type { PendingOfferteboxAttachment } from "@/lib/sales/offertebox-filing";
import { raamstudioDossierHref } from "@/lib/raamstudio/workspace-model";

type DossierFile = {
  id: string;
  name: string;
  category: string | null;
  supplier?: string | null;
  orderLink?: string | null;
};

function folderTitle(label: string, category: string | null | undefined, t: ReturnType<typeof useTranslations>) {
  if (category && t.has(`folders.${category}`)) return t(`folders.${category}`);
  return label;
}

function isRaamstudioProject(name: string) {
  return name.toLowerCase().endsWith(".tc-raam");
}

function isFilingCategory(value: string | null | undefined): value is DossierDocumentCategory {
  return !!value && (ASSIGNABLE_DOCUMENT_CATEGORIES as readonly string[]).includes(value);
}

function DocumentFileLine({
  doc,
  documents,
  dossierId,
  locked,
  busy,
  onDelete,
  onCategory,
}: {
  doc: DocumentFolder["files"][number] & { supplier?: string | null; orderLink?: string | null };
  documents: DossierFile[];
  dossierId: string;
  locked: boolean;
  busy: boolean;
  onDelete: (file: { id: string; name: string }) => void;
  onCategory: (
    documentId: string,
    category: DossierDocumentCategory,
    filing?: { supplier?: string; orderLink?: string; costCategory?: string },
  ) => void;
}) {
  const t = useTranslations("Sales");
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingCategory, setPendingCategory] = useState<DossierDocumentCategory | "">("");
  const [supplier, setSupplier] = useState("");
  const [costCategory, setCostCategory] = useState("");
  const [orderLink, setOrderLink] = useState("");
  const prefix = documentOrderPrefix(doc, documents);
  const bestellingen = documents.filter((file) => file.category === "BESTELLINGEN");
  const bevestigingen = documents.filter((file) => file.category === "ORDERBEVESTIGING");
  const filingDecision = orderUploadDecision({
    category: pendingCategory,
    supplier,
    costCategory,
    orderLink,
    bestellingIds: bestellingen.map((file) => file.id),
    confirmationIds: bevestigingen.map((file) => file.id),
  });

  return (
    <li data-file={doc.name} className="flex items-start gap-1">
      <FileText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 break-all">
        {prefix ? (
          <span
            className="font-medium"
            data-order-supplier={doc.category === "BESTELLINGEN" ? prefix : undefined}
            data-order-link={doc.category === "ORDERBEVESTIGING" || doc.category === "LEVERBONNEN" ? (doc.orderLink ?? "") : undefined}
          >
            {prefix}{" "}
          </span>
        ) : null}
        {isRaamstudioProject(doc.name) ? (
          <Link href={raamstudioDossierHref(dossierId)} className="underline" data-testid="open-raamstudio">
            {doc.name}
          </Link>
        ) : (
          <OpenStoredFile kind="document" id={doc.id} name={doc.name} className="underline">{doc.name}</OpenStoredFile>
        )}
      </span>
      {!locked && (
          <Popover open={menuOpen} onOpenChange={(open) => {
            setMenuOpen(open);
            if (!open) {
              setPendingCategory("");
              setSupplier("");
              setCostCategory("");
              setOrderLink("");
            }
          }}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 shrink-0"
              disabled={busy}
              data-edit-document={doc.name}
              aria-label={t("editDossier")}
            >
              <Pencil className="size-3.5" aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className={`${pendingCategory === "BESTELLINGEN" ? "w-80" : "w-56"} space-y-2 p-3`}>
            <label className="block space-y-1 text-sm">
              <span>{t("category")}</span>
              <select
                aria-label={t("category")}
                data-document-category={doc.name}
                className="flex h-8 w-full rounded-md border bg-transparent px-2 text-xs"
                value={pendingCategory || (isFilingCategory(doc.category) ? doc.category : "")}
                disabled={busy}
                onChange={(event) => {
                  const next = event.target.value as DossierDocumentCategory;
                  if (!isFilingCategory(next) || next === doc.category) {
                    setPendingCategory("");
                    return;
                  }
                  if (next === "BESTELLINGEN" || next === "ORDERBEVESTIGING" || next === "LEVERBONNEN") {
                    setPendingCategory(next);
                    setSupplier("");
                    setCostCategory("");
                    setOrderLink("");
                    return;
                  }
                  setMenuOpen(false);
                  onCategory(doc.id, next);
                }}
              >
                {!isFilingCategory(doc.category) && <option value="">{t("chooseCategory")}</option>}
                {ASSIGNABLE_DOCUMENT_CATEGORIES.map((item) => (
                  <option key={item} value={item}>{t(`folders.${item}`)}</option>
                ))}
              </select>
            </label>
            {pendingCategory === "BESTELLINGEN" ? (
              <div className="grid grid-cols-2 gap-2" data-testid="order-cost-fields">
                <label className="block space-y-1 text-sm">
                  <span>Leverancier</span>
                  <select
                    aria-label="Leverancier"
                    data-testid="order-supplier"
                    className="flex h-8 w-full rounded-md border bg-transparent px-2 text-xs"
                    value={supplier}
                    disabled={busy}
                    onChange={(event) => setSupplier(event.target.value)}
                  >
                    <option value="">Kies een leverancier</option>
                    {ORDER_SUPPLIERS.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Kostcategorie</span>
                  <select
                    aria-label="Kostcategorie"
                    data-testid="order-cost-category"
                    className="flex h-8 w-full rounded-md border bg-transparent px-2 text-xs"
                    value={costCategory}
                    disabled={busy}
                    onChange={(event) => setCostCategory(event.target.value)}
                  >
                    <option value="">Kies een kostcategorie</option>
                    {KOSTCATEGORIEEN.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            {pendingCategory === "ORDERBEVESTIGING" ? (
              <label className="block space-y-1 text-sm">
                <span>Bestelling</span>
                <select
                  aria-label="Bestelling"
                  data-testid="order-link"
                  className="flex h-8 w-full rounded-md border bg-transparent px-2 text-xs"
                  value={orderLink}
                  disabled={busy}
                  onChange={(event) => setOrderLink(event.target.value)}
                >
                  <option value="">Koppel aan een bestelling</option>
                  {bestellingen.map((order) => (
                    <option key={order.id} value={order.id}>{[order.supplier, order.name].filter(Boolean).join(" ")}</option>
                  ))}
                  <option value={LOS_BESTELD}>{LOS_BESTELD_LABEL}</option>
                </select>
              </label>
            ) : null}
            {pendingCategory === "LEVERBONNEN" ? (
              <label className="block space-y-1 text-sm">
                <span>Orderbevestiging</span>
                <select
                  aria-label="Orderbevestiging"
                  data-testid="delivery-note-link"
                  className="flex h-8 w-full rounded-md border bg-transparent px-2 text-xs"
                  value={orderLink}
                  disabled={busy}
                  onChange={(event) => setOrderLink(event.target.value)}
                >
                  <option value="">Koppel aan een orderbevestiging</option>
                  {bevestigingen.map((file) => (
                    <option key={file.id} value={file.id}>{file.name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {pendingCategory ? (
              <Button
                type="button"
                size="sm"
                className="h-8 w-full text-xs"
                disabled={busy || !filingDecision.upload}
                onClick={() => {
                  if (!filingDecision.upload || !pendingCategory) return;
                  setMenuOpen(false);
                  onCategory(doc.id, pendingCategory, {
                    ...(filingDecision.supplier ? { supplier: filingDecision.supplier } : {}),
                    ...(filingDecision.costCategory ? { costCategory: filingDecision.costCategory } : {}),
                    ...(filingDecision.orderLink ? { orderLink: filingDecision.orderLink } : {}),
                  });
                }}
              >
                {t("save")}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 w-full text-xs"
              disabled={busy}
              data-delete-document={doc.name}
              onClick={() => {
                setMenuOpen(false);
                onDelete({ id: doc.id, name: doc.name });
              }}
            >
              {t("deleteDocument")}
            </Button>
          </PopoverContent>
        </Popover>
      )}
    </li>
  );
}

function DocumentFolderRow({
  folder,
  documents,
  dossierId,
  locked,
  busy,
  onDelete,
  onCategory,
}: {
  folder: DocumentFolder;
  documents: DossierFile[];
  dossierId: string;
  locked: boolean;
  busy: boolean;
  onDelete: (file: { id: string; name: string }) => void;
  onCategory: (
    documentId: string,
    category: DossierDocumentCategory,
    filing?: { supplier?: string; orderLink?: string; costCategory?: string },
  ) => void;
}) {
  const t = useTranslations("Sales");
  const title = folderTitle(folder.label, folder.files[0]?.category, t);
  const [open, setOpen] = useState(true);

  return (
    <li>
      <details
        open={open}
        data-folder={folder.label}
        className="group/folder"
        onToggle={(event) => {
          const next = event.currentTarget.open;
          setOpen((current) => (current === next ? current : next));
        }}
      >
        <summary
          data-folder-toggle={folder.label}
          className="flex cursor-pointer list-none items-center gap-2 rounded-md px-1 py-1 font-medium hover:bg-muted [&::-webkit-details-marker]:hidden"
        >
          <ChevronRight className={`size-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
          <Folder className="size-4 shrink-0 text-amber-700" aria-hidden />
          <span>{title}</span>
        </summary>
        <ul className="ml-6 space-y-1 border-l py-1 pl-3">
          {folder.files.map((doc) => (
            <DocumentFileLine
              key={doc.id}
              doc={doc}
              documents={documents}
              dossierId={dossierId}
              locked={locked}
              busy={busy}
              onDelete={onDelete}
              onCategory={onCategory}
            />
          ))}
        </ul>
      </details>
    </li>
  );
}

function DocumentFolders({
  documents,
  dossierId,
  locked,
  busy,
  run,
}: {
  documents: DossierFile[];
  dossierId: string;
  locked: boolean;
  busy: boolean;
  run: (work: () => Promise<{ error?: string; ok?: boolean; id?: string }>) => Promise<void>;
}) {
  const t = useTranslations("Sales");
  const [fileToDelete, setFileToDelete] = useState<{ id: string; name: string } | null>(null);
  const folders = groupDocumentsIntoFolders(documents);
  if (folders.length === 0) {
    return <p className="text-muted-foreground">{t("noDocuments")}</p>;
  }

  return (
    <>
      <ul className="space-y-1">
        {folders.map((folder) => (
          <DocumentFolderRow
            key={folder.key}
            folder={folder}
            documents={documents}
            dossierId={dossierId}
            locked={locked}
            busy={busy}
            onDelete={setFileToDelete}
            onCategory={(documentId, category, filing) => {
              void run(() => changeDossierDocumentCategoryAction(dossierId, documentId, category, filing));
            }}
          />
        ))}
      </ul>
      <Dialog open={fileToDelete != null} onOpenChange={(open) => { if (!open) setFileToDelete(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteDocumentTitle")}</DialogTitle>
            <DialogDescription>
              {t("deleteDocumentPrompt", { name: fileToDelete?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" data-cancel-delete-document onClick={() => setFileToDelete(null)}>
              {t("deleteDocumentNo")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              data-confirm-delete-document
              onClick={() => {
                const target = fileToDelete;
                if (!target) return;
                void run(async () => {
                  const saved = await deleteDossierDocumentAction(dossierId, target.id);
                  if (!saved.error) setFileToDelete(null);
                  return saved;
                });
              }}
            >
              {t("deleteDocumentYes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Same document card as the quote dossier. Files stay on that one dossier row. */
export function DossierFiles({
  dossierId,
  documents,
  locked,
  pendingAttachments = [],
  promptAttachments = false,
  bare = false,
}: {
  dossierId: string;
  documents: DossierFile[];
  locked: boolean;
  pendingAttachments?: PendingOfferteboxAttachment[];
  promptAttachments?: boolean;
  /** Sit inside the project card instead of drawing a second frame. */
  bare?: boolean;
}) {
  const t = useTranslations("Sales");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<DossierDocumentCategory | "">("");
  const [supplier, setSupplier] = useState("");
  const [costCategory, setCostCategory] = useState("");
  const [orderLink, setOrderLink] = useState("");
  const [dragging, setDragging] = useState(false);
  const [filingOpen, setFilingOpen] = useState(promptAttachments && pendingAttachments.length > 0);

  async function run(work: () => Promise<{ error?: string; ok?: boolean; id?: string }>) {
    setBusy(true);
    setError(null);
    const result = await work();
    setBusy(false);
    if (result.error) setError(result.error);
    else router.refresh();
  }

  function queueFiles(list: FileList | readonly File[] | null | undefined) {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    setCategory("");
    setSupplier("");
    setCostCategory("");
    setOrderLink("");
    setPendingFiles(files);
  }

  const bestellingen = documents.filter((file) => file.category === "BESTELLINGEN");
  const bevestigingen = documents.filter((file) => file.category === "ORDERBEVESTIGING");
  const uploadDecision = orderUploadDecision({
    category,
    supplier,
    costCategory,
    orderLink,
    bestellingIds: bestellingen.map((file) => file.id),
    confirmationIds: bevestigingen.map((file) => file.id),
  });

  async function storeQueued() {
    const files = pendingFiles;
    const decision = orderUploadDecision({
      category,
      supplier,
      costCategory,
      orderLink,
      bestellingIds: documents.filter((file) => file.category === "BESTELLINGEN").map((file) => file.id),
      confirmationIds: documents.filter((file) => file.category === "ORDERBEVESTIGING").map((file) => file.id),
    });
    if (files.length === 0 || !category || !decision.upload) {
      if (category && !decision.upload) setError(orderUploadMessage(decision.reason));
      return;
    }
    const chosen = category;
    setPendingFiles([]);
    setBusy(true);
    setError(null);
    const rejected: string[] = [];
    let saved = 0;
    for (const file of files) {
      const uploaded = await uploadDocumentFile(file);
      if ("error" in uploaded) {
        rejected.push(`${file.name}: ${uploaded.error}`);
        continue;
      }
      const attached = await attachDossierDocumentAction(dossierId, {
        ...uploaded,
        category: chosen,
        ...(decision.supplier ? { supplier: decision.supplier } : {}),
        ...(decision.costCategory ? { costCategory: decision.costCategory } : {}),
        ...(decision.orderLink ? { orderLink: decision.orderLink } : {}),
      });
      if (attached.error) {
        rejected.push(`${file.name}: ${attached.error}`);
        continue;
      }
      saved += 1;
    }
    setBusy(false);
    if (rejected.length > 0) setError(rejected.join(" "));
    if (saved > 0) router.refresh();
  }

  const attachments = pendingAttachments.length > 0 && !locked ? (
    <Button type="button" variant="secondary" data-testid="file-attachments" onClick={() => setFilingOpen(true)}>
      {t("offertebox.fileAttachments")}
    </Button>
  ) : null;
  const files = (
    <>
      {!locked && (
        <label
          className={`flex min-h-16 cursor-pointer items-center justify-center rounded-2xl border border-dashed border-border px-4 py-4 text-center text-sm text-muted-foreground ${dragging ? "border-[hsl(var(--tilo))] bg-[hsl(var(--tilo-wash))] text-foreground" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const dropped = Array.from(event.dataTransfer.files);
            if (dropped.length === 0) {
              for (const item of Array.from(event.dataTransfer.items)) {
                if (item.kind !== "file") continue;
                const file = item.getAsFile();
                if (file) dropped.push(file);
              }
            }
            queueFiles(dropped);
          }}
        >
          {t("dropDocument")}
          <input
            className="sr-only"
            type="file"
            multiple
            accept="application/pdf,image/*,.heic,.heif,image/heic,image/heif,.doc,.docx,.txt,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.eml,.msg,message/rfc822,application/vnd.ms-outlook"
            onChange={(event) => {
              queueFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      )}
      <Dialog open={pendingFiles.length > 0} onOpenChange={(open) => { if (!open) setPendingFiles([]); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chooseCategoryTitle")}</DialogTitle>
            <DialogDescription>{pendingFiles.map((file) => file.name).join(", ")}</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm">
            <span>{t("category")}</span>
            <select
              className="flex h-9 w-full rounded-md border bg-transparent px-2"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as DossierDocumentCategory);
                setSupplier("");
                setCostCategory("");
                setOrderLink("");
              }}
            >
              <option value="">{t("chooseCategory")}</option>
              {ASSIGNABLE_DOCUMENT_CATEGORIES.map((item) => (
                <option key={item} value={item}>{t(`folders.${item}`)}</option>
              ))}
            </select>
          </label>
          {category === "BESTELLINGEN" ? (
            <div className="grid grid-cols-2 gap-2" data-testid="order-cost-fields">
              <label className="block space-y-1 text-sm">
                <span>Leverancier</span>
                <select
                  aria-label="Leverancier"
                  data-testid="order-supplier"
                  className="flex h-9 w-full rounded-md border bg-transparent px-2"
                  value={supplier}
                  onChange={(event) => setSupplier(event.target.value)}
                >
                  <option value="">Kies een leverancier</option>
                  {ORDER_SUPPLIERS.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm">
                <span>Kostcategorie</span>
                <select
                  aria-label="Kostcategorie"
                  data-testid="order-cost-category"
                  className="flex h-9 w-full rounded-md border bg-transparent px-2"
                  value={costCategory}
                  onChange={(event) => setCostCategory(event.target.value)}
                >
                  <option value="">Kies een kostcategorie</option>
                  {KOSTCATEGORIEEN.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          {category === "ORDERBEVESTIGING" ? (
            <label className="block space-y-1 text-sm">
              <span>Bestelling</span>
              <select
                aria-label="Bestelling"
                data-testid="order-link"
                className="flex h-9 w-full rounded-md border bg-transparent px-2"
                value={orderLink}
                onChange={(event) => setOrderLink(event.target.value)}
              >
                <option value="">Koppel aan een bestelling</option>
                {bestellingen.map((order) => (
                  <option key={order.id} value={order.id}>{[order.supplier, order.name].filter(Boolean).join(" ")}</option>
                ))}
                <option value={LOS_BESTELD}>{LOS_BESTELD_LABEL}</option>
              </select>
            </label>
          ) : null}
          {category === "LEVERBONNEN" ? (
            <label className="block space-y-1 text-sm">
              <span>Orderbevestiging</span>
              <select
                aria-label="Orderbevestiging"
                data-testid="delivery-note-link"
                className="flex h-9 w-full rounded-md border bg-transparent px-2"
                value={orderLink}
                onChange={(event) => setOrderLink(event.target.value)}
              >
                <option value="">Koppel aan een orderbevestiging</option>
                {bevestigingen.map((file) => (
                  <option key={file.id} value={file.id}>{file.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingFiles([])}>{t("cancel")}</Button>
            <Button type="button" disabled={!category || !uploadDecision.upload || busy} data-testid="order-upload-save" onClick={() => void storeQueued()}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DocumentFolders
        documents={documents}
        dossierId={dossierId}
        locked={locked}
        busy={busy}
        run={run}
      />
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <FileAttachmentsDialog
        dossierId={dossierId}
        attachments={pendingAttachments}
        open={filingOpen && pendingAttachments.length > 0}
        onOpenChange={setFilingOpen}
      />
    </>
  );
  if (bare) {
    return (
      <div className="space-y-3 text-sm" data-testid="dossier-files">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="mb-0 flex items-center gap-2 text-xs font-medium">
            <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
            {t("documentsTitle")}
          </h2>
          {attachments}
        </div>
        {files}
      </div>
    );
  }
  return (
    <CollapsibleBlock
      testId="dossier-files"
      title={t("documentsTitle")}
      titleClassName="text-sm font-medium"
      className="tilo-frame space-y-3 p-3 text-sm"
      bodyClassName="space-y-4"
      actions={attachments}
    >
      {files}
    </CollapsibleBlock>
  );
}
