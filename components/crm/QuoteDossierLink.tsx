"use client";

import type { MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const unsafeId = /[/?#\\]/;

/**
 * Way back to one quote dossier. The id sits in the path, so the link opens
 * that dossier and not the dossier list or an empty RaamStudio page.
 */
export function QuoteDossierLink({
  dossierId,
  number,
  numberTestId,
  note,
  onClick,
  testId = "quote-dossier-link",
  pin = false,
  className,
}: {
  dossierId: string;
  number?: string | null;
  numberTestId?: string;
  note?: string | null;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  testId?: string;
  /** Keep the link on screen while a step scrolls, on a phone under 768px. */
  pin?: boolean;
  className?: string;
}) {
  const t = useTranslations("Sales");
  const id = dossierId.trim();
  if (!id || unsafeId.test(id)) return null;
  const link = (
    <Link
      href={`/crm/dossiers/${id}`}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 w-full min-w-0 max-w-full basis-full items-center gap-x-1.5 rounded-md px-2 text-base font-medium underline decoration-[hsl(var(--tilo))] underline-offset-4",
        "md:min-h-8 md:w-auto md:basis-auto md:px-1 md:text-sm",
        className,
      )}
    >
      <span className="shrink-0">{t("backToDossier")}</span>
      {number ? (
        <span className="shrink-0 font-semibold" {...(numberTestId ? { "data-testid": numberTestId } : {})}>
          {number}
        </span>
      ) : null}
      {note ? <span className="min-w-0 truncate font-normal text-muted-foreground">· {note}</span> : null}
    </Link>
  );
  if (!pin) return link;
  return (
    <div className="max-md:sticky max-md:top-0 max-md:z-30 max-md:bg-[hsl(var(--canvas))] max-md:py-1">
      {link}
    </div>
  );
}
