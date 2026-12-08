"use client";

import { ColumnDef } from "@tanstack/react-table";
import { useTranslations } from "next-intl";

import { DataTableColumnHeader } from "@/app/[locale]/(routes)/crm/accounts/table-components/data-table-column-header";
import { columns as dossierColumns } from "@/app/[locale]/(routes)/crm/dossiers/columns";
import { CrmListTable } from "@/components/crm/CrmListTable";
import "@/components/crm/table-column-meta";
import type { ProjectListRow } from "@/lib/sales/projects";
import { projectListMatchesSearch } from "./project-search";

function show(value: string | null | undefined) {
  return value?.trim() ? value : "—";
}

/** Werffotos still searches the five columns that list shows. */
export function projectMatchesSearch(row: ProjectListRow, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [row.projectNumber, row.dossierNumber, row.name, row.customer, row.seller]
    .some((value) => (value ?? "").toLowerCase().includes(needle));
}

export function ProjectList({ rows }: { rows: ProjectListRow[] }) {
  const t = useTranslations("Sales");
  const columns: ColumnDef<ProjectListRow>[] = [
    ...(dossierColumns as ColumnDef<ProjectListRow>[]),
    {
      id: "projectLeader",
      accessorFn: (row) => row.projectLeader?.trim() ?? "",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("projectScreen.projectLeader")} />
      ),
      cell: ({ row }) => show(row.original.projectLeader),
      meta: { labelKey: "projectScreen.projectLeader" },
    },
  ];
  return (
    <CrmListTable
      tableId="projects"
      columns={columns}
      data={rows}
      title={t("projects")}
      globalFilterFn={(row, _columnId, filterValue) => projectListMatchesSearch(row.original, filterValue)}
      searchTestId="projects-search"
      tableTestId="projects-table"
      emptyMessage={rows.length === 0 ? t("noProjects") : t("noProjectsFound")}
    />
  );
}
