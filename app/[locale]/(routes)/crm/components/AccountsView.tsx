"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";

import { columns } from "../accounts/table-components/columns";
import { NewAccountForm } from "../accounts/components/NewAccountForm";
import { AccountDataTable } from "../accounts/table-components/data-table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ListPageTitle } from "../accounts/table-components/data-table-toolbar";

import type { getAllCrmData } from "@/actions/crm/get-crm-data";

type CrmData = Awaited<ReturnType<typeof getAllCrmData>>;

interface AccountsViewProps {
  data: any[];
  crmData: CrmData;
  title?: string;
}

const AccountsView = ({ data, crmData, title }: AccountsViewProps) => {
  const [open, setOpen] = useState(false);
  const t = useTranslations("CrmPage");
  const sales = useTranslations("Sales");

  const { industries } = crmData;

  const addButton = (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="sm" className="h-8 rounded-full px-3 text-xs" aria-label={t("accounts.addNew")} data-testid="add-account-btn">+ {sales("newCustomer")}</Button>
      </SheetTrigger>
      <SheetContent
        data-testid="new-customer-screen"
        className="!inset-0 !h-dvh !w-screen !max-w-none overflow-y-auto border-0 bg-[hsl(210_16%_97%)] p-0 dark:bg-[hsl(210_12%_7%)] sm:!max-w-none"
      >
        <div className="px-3 py-4 pr-12 md:px-6 md:py-8 lg:px-10 lg:py-10">
          <SheetTitle className="sr-only">{sales("newCustomer")}</SheetTitle>
          <SheetDescription className="sr-only">{sales("customerFieldsDescription")}</SheetDescription>
          <NewAccountForm onFinish={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );

  if (!data || data.length === 0) {
    return (
      <div className="tilo-frame flex items-center gap-2 px-3 py-2">
        {title ? <ListPageTitle title={title} /> : null}
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{t("accounts.empty")}</p>
        {addButton}
      </div>
    );
  }

  return (
    <AccountDataTable
      data={data}
      columns={columns}
      industries={industries}
      title={title}
      actions={addButton}
    />
  );
};

export default AccountsView;
