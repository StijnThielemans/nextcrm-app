"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

import { columns } from "../accounts/table-components/columns";
import { AccountDataTable } from "../accounts/table-components/data-table";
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
  const t = useTranslations("CrmPage");
  const sales = useTranslations("Sales");

  const { industries } = crmData;

  const addButton = (
    <Button size="sm" className="h-8 rounded-full px-3 text-xs" aria-label={t("accounts.addNew")} data-testid="add-account-btn" asChild>
      <Link href="/crm/accounts/new">+ {sales("newCustomer")}</Link>
    </Button>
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
