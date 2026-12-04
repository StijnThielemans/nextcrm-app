"use client";

import { useRouter } from "@/i18n/navigation";
import { NewAccountForm } from "../components/NewAccountForm";

export function NewCustomerScreen() {
  const router = useRouter();

  return (
    <NewAccountForm
      layout="dossier"
      onCancel={() => router.push("/crm/accounts")}
      onFinish={() => router.push("/crm/accounts")}
    />
  );
}
