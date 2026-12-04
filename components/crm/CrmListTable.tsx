"use client";

import { useState, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, PanelTopClose, PanelTopOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type ColumnDef,
  type ColumnFiltersState,
  type Row,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTablePagination } from "@/app/[locale]/(routes)/crm/accounts/table-components/data-table-pagination";
import { DataTableToolbar } from "@/app/[locale]/(routes)/crm/accounts/table-components/data-table-toolbar";
import { useTableLayout } from "@/components/crm/use-table-layout";
import type { TableId } from "@/lib/sales/table-layout";

function columnLabel(
  labelKey: string | undefined,
  header: unknown,
  t: { (key: string): string; has: (key: string) => boolean },
) {
  if (labelKey && t.has(labelKey)) return t(labelKey);
  return typeof header === "string" ? header : "";
}

function SortableHead({ id, children }: { id: string; children: React.ReactNode }) {
  const t = useTranslations("Sales");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <TableHead
      ref={setNodeRef}
      className="h-12 px-3 text-base md:h-8 md:px-2 md:text-sm"
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="relative z-10 cursor-grab text-muted-foreground"
          aria-label={t("moveColumn")}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        {children}
      </div>
    </TableHead>
  );
}

export function CrmListTable<TData>({
  tableId,
  columns,
  data,
  globalFilterFn,
  title,
  searchTestId,
  tableTestId,
  emptyMessage,
  actions,
}: {
  tableId: TableId;
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  globalFilterFn: (row: Row<TData>, columnId: string, filterValue: string) => boolean;
  title?: string;
  searchTestId: string;
  tableTestId: string;
  emptyMessage: string;
  actions?: ReactNode;
}) {
  const t = useTranslations("Sales");
  const layout = useTableLayout(tableId);
  const [rowSelection, setRowSelection] = useState({});
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [hide, setHide] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnVisibility: layout.columnVisibility,
      columnOrder: layout.columnOrder,
      rowSelection,
      columnFilters,
      globalFilter,
    },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: layout.setColumnVisibility,
    onColumnOrderChange: layout.setColumnOrder,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: (row, columnId, filterValue) => globalFilterFn(row, columnId, String(filterValue ?? "")),
    getColumnCanGlobalFilter: () => true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const order = table.getState().columnOrder.length ? table.getState().columnOrder : layout.columnOrder;
    if (!over || active.id === over.id) return;
    const from = order.indexOf(String(active.id));
    const to = order.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    layout.setColumnOrder(arrayMove(order, from, to));
  }

  const panelToggle = (
    <button
      type="button"
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
      onClick={() => setHide((current) => !current)}
      aria-label={hide ? "Show table" : "Hide table"}
    >
      {hide ? <PanelTopOpen className="h-4 w-4" /> : <PanelTopClose className="h-4 w-4" />}
    </button>
  );

  return (
    <div className="space-y-2">
      {hide ? (
        <div className="tilo-frame flex items-center justify-end gap-2 px-4 py-3 text-sm text-muted-foreground">
          <span>This content is hidden now.</span>
          {panelToggle}
        </div>
      ) : (
        <>
          <div className="tilo-frame px-3 py-2">
            <DataTableToolbar
              table={table}
              title={title}
              searchTestId={searchTestId}
              onResetColumns={layout.reset}
              actions={actions}
              trailing={panelToggle}
            />
          </div>
          <div className="tilo-frame overflow-hidden">
            <div className="overflow-x-auto">
            <DndContext id={`${tableId}-columns`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <Table className="tilo-grid tilo-stack" data-testid={tableTestId}>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      <SortableContext items={headerGroup.headers.map((header) => header.column.id)} strategy={horizontalListSortingStrategy}>
                        {headerGroup.headers.map((header) => (
                          <SortableHead key={header.id} id={header.column.id}>
                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                          </SortableHead>
                        ))}
                      </SortableContext>
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows?.length ? (
                    table.getRowModel().rows.map((row) => (
                      <TableRow
                        key={row.id}
                        data-state={row.getIsSelected() && "selected"}
                        data-testid={tableId === "dossiers" ? "dossier-row" : tableId === "quotes" ? "offerte-row" : tableId === "projects" || tableId === "werffotos" ? "project-row" : undefined}
                        data-dossier-number={tableId === "dossiers" ? String((row.original as { number?: string | null }).number ?? "") : undefined}
                        data-offerte-name={tableId === "quotes" ? String((row.original as { name?: string }).name ?? "") : undefined}
                        data-project-number={tableId === "projects" || tableId === "werffotos" ? String((row.original as { projectNumber?: string }).projectNumber ?? "") : undefined}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id} data-label={columnLabel(cell.column.columnDef.meta?.labelKey, cell.column.columnDef.header, t)} className="px-3 py-3 text-base md:whitespace-nowrap md:px-2.5 md:py-1.5 md:text-[0.8125rem]">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="h-24 text-center">
                        {emptyMessage}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </DndContext>
            </div>
            <div className="border-t border-[hsl(215_14%_84%)] px-4 py-3">
              <DataTablePagination table={table} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
