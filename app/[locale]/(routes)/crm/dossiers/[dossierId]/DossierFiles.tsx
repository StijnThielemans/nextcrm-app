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
  dossierId,
  locked,
  busy,
  onDelete,
  onCategory,
}: {
  doc: DocumentFolder["files"][number];
  dossierId: string;
  locked: boolean;
  busy: boolean;
  onDelete: (file: { id: string; name: string }) => void;
  onCategory: (documentId: string, category: DossierDocumentCategory) => void;
}) {
  const t = useTranslations("Sales");
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <li data-file={doc.name} className="flex items-start gap-1">
      <FileText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      {isRaamstudioProject(doc.name) ? (
        <Link href={raamstudioDossierHref(dossierId)} className="min-w-0 flex-1 underline break-all" data-testid="open-raamstudio">
          {doc.name}
        </Link>
      ) : (
        <OpenStoredFile kind="document" id={doc.id} name={doc.name} className="min-w-0 flex-1 underline break-all">{doc.name}</OpenStoredFile>
      )}
      {!locked && (
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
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
          <PopoverContent align="end" className="w-56 space-y-2 p-3">
            <label className="block space-y-1 text-sm">
              <span>{t("category")}</span>
              <select
                aria-label={t("category")}
                data-document-category={doc.name}
                className="flex h-8 w-full rounded-md border bg-transparent px-2 text-xs"
                value={isFilingCategory(doc.category) ? doc.category : ""}
                disabled={busy}
                onChange={(event) => {
                  const next = event.target.value as DossierDocumentCategory;
                  if (!isFilingCategory(next) || next === doc.category) return;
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
  dossierId,
  locked,
  busy,
  onDelete,
  onCategory,
}: {
  folder: DocumentFolder;
  dossierId: string;
  locked: boolean;
  busy: boolean;
  onDelete: (file: { id: string; name: string }) => void;
  onCategory: (documentId: string, category: DossierDocumentCategory) => void;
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
            dossierId={dossierId}
            locked={locked}
            busy={busy}
            onDelete={setFileToDelete}
            onCategory={(documentId, category) => {
              void run(() => changeDossierDocumentCategoryAction(dossierId, documentId, category));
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
    setPendingFiles(files);
  }

  async function storeQueued() {
    const files = pendingFiles;
    if (files.length === 0 || !category) return;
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
      const attached = await attachDossierDocumentAction(dossierId, { ...uploaded, category: chosen });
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
              onChange={(event) => setCategory(event.target.value as DossierDocumentCategory)}
            >
              <option value="">{t("chooseCategory")}</option>
              {ASSIGNABLE_DOCUMENT_CATEGORIES.map((item) => (
                <option key={item} value={item}>{t(`folders.${item}`)}</option>
              ))}
            </select>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingFiles([])}>{t("cancel")}</Button>
            <Button type="button" disabled={!category || busy} onClick={() => void storeQueued()}>{t("save")}</Button>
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
