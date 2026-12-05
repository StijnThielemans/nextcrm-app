import React from "react";

import { getAccounts } from "@/actions/crm/get-accounts";
import { getContacts } from "@/actions/crm/get-contacts";
import { getAllCrmData } from "@/actions/crm/get-crm-data";
import { getContractsWithIncludes } from "@/actions/crm/get-contracts";

import AccountsView from "./AccountsView";
import ContactsView from "./ContactsView";
import ContractsView from "./ContractsView";

const MainPageView = async () => {
  const [crmData, accounts, contacts, contracts] = await Promise.all([
    getAllCrmData(),
    getAccounts(),
    getContacts(),
    getContractsWithIncludes(),
  ]);
  return (
    <>
      <AccountsView crmData={crmData} data={accounts} />
      <ContactsView crmData={crmData} data={contacts} />
      <ContractsView crmData={crmData} data={contracts} />
    </>
  );
};

export default MainPageView;
