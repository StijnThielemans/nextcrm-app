"use client";

import { ColumnDef } from "@tanstack/react-table";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { CrmListTable } from "@/components/crm/CrmListTable";
import type { ProjectListRow } from "@/lib/sales/projects";
import { projectMatchesSearch } from "../projecten/ProjectList";

function show(value: string | null | undefined) {
  return value?.trim() ? value : "—";
}

export function WerffotoProjectList({ rows }: { rows: ProjectListRow[] }) {
  const t = useTranslations("Sales");
  const columns: ColumnDef<ProjectListRow>[] = [
    {
      id: "projectNumber",
      accessorFn: (row) => row.projectNumber,
      header: t("executionProjectNumber"),
      cell: ({ row }) => (
        <Link className="font-medium underline-offset-4 hover:underline" href={`/projectleiding/werffotos/${row.original.id}`}>
          {row.original.projectNumber}
        </Link>
      ),
      enableHiding: false,
    },
    {
      id: "dossierNumber",
      accessorFn: (row) => row.dossierNumber ?? "",
      header: t("projectNumber"),
      cell: ({ row }) => show(row.original.dossierNumber),
    },
    {
      id: "name",
      accessorFn: (row) => row.name ?? "",
      header: t("projectDescription"),
      cell: ({ row }) => show(row.original.name),
    },
    {
      id: "customer",
      accessorFn: (row) => row.customer ?? "",
      header: t("customer"),
      cell: ({ row }) => show(row.original.customer),
    },
    {
      id: "seller",
      accessorFn: (row) => row.seller ?? "",
      header: t("seller"),
      cell: ({ row }) => show(row.original.seller),
    },
  ];
  return (
    <CrmListTable
      tableId="werffotos"
      columns={columns}
      data={rows}
      globalFilterFn={(row, _columnId, filterValue) => projectMatchesSearch(row.original, filterValue)}
      searchTestId="werffoto-project-search"
      tableTestId="werffoto-projects"
      emptyMessage={rows.length === 0 ? t("noProjects") : t("noProjectsFound")}
    />
  );
}
