"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AddressBox, emptyAddress, type AddressValue } from "@/components/crm/AddressBox";
import {
  ACCOUNT_ROLES,
  VAT_CHOICES,
  isVatChoice,
  visibleVatChoice,
  type AccountRole,
  type VatChoice,
} from "@/lib/sales/aanvraag-fields";

export type CustomerDraft = {
  name: string;
  role: AccountRole | "";
  address: AddressValue;
  phone: string;
  mobile: string;
  email: string;
  vatChoice: VatChoice | "";
  vat: string;
};

export function CustomerFields({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  layout = "stack",
}: {
  initial?: Partial<CustomerDraft>;
  submitLabel: string;
  onSubmit: (draft: CustomerDraft) => Promise<string | null>;
  onCancel?: () => void;
  layout?: "stack" | "overview" | "dossier";
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [role, setRole] = useState<AccountRole | "">(initial?.role ?? "");
  const [address, setAddress] = useState<AddressValue>(initial?.address ?? emptyAddress);
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [mobile, setMobile] = useState(initial?.mobile ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [vatChoice, setVatChoice] = useState<VatChoice | "">(visibleVatChoice(initial?.vatChoice));
  const [vat, setVat] = useState(initial?.vat ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const t = useTranslations("Sales");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!phone.trim() && !mobile.trim()) {
      setError(t("errors.phoneOrMobileRequired"));
      return;
    }
    if (!isVatChoice(vatChoice)) {
      setError(t("errors.vatChoiceRequired"));
      return;
    }
    setPending(true);
    const message = await onSubmit({ name, role, address, phone, mobile, email, vatChoice, vat });
    setPending(false);
    if (message) setError(message);
  }

  const card = layout === "overview" || layout === "dossier";
  const field = "space-y-1 block";
  const factControl = "h-9 text-base md:h-8 md:text-[0.95rem]";

  if (card) {
    const dossier = layout === "dossier";
    return (
      <form onSubmit={submit} className={dossier ? "space-y-4" : "max-w-3xl space-y-4"} data-testid="new-customer-form">
        <section className="tilo-frame p-3 text-sm" data-testid={dossier ? "new-customer-screen" : undefined}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
              {t("newCustomer")}
            </h2>
          </div>
          {dossier ? null : <p className="mb-3 text-sm text-muted-foreground">{t("customerFieldsDescription")}</p>}
          <div className={dossier ? "grid gap-x-12 gap-y-1 lg:grid-cols-2" : "space-y-3"}>
            <div className={dossier ? "space-y-1" : "space-y-3"}>
            <FactField label={t("customer")}>
              <Input className={factControl} value={name} onChange={(event) => setName(event.target.value)} required />
            </FactField>
            <FactField label={t("contactType")}>
              <select
                className={`flex w-full rounded-lg border border-input bg-transparent px-3 ${factControl}`}
                value={role}
                required
                onChange={(event) => setRole(event.target.value as AccountRole)}
              >
                <option value="">{t("choose")}</option>
                {ACCOUNT_ROLES.map((item) => (
                  <option key={item} value={item}>{t(`roles.${item}`)}</option>
                ))}
              </select>
            </FactField>
            <FactField label={t("email")}>
              <Input className={factControl} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </FactField>
            <FactField label={t("phone")}>
              <Input className={factControl} value={phone} onChange={(event) => setPhone(event.target.value)} />
            </FactField>
            <FactField label={t("gsm")}>
              <Input className={factControl} value={mobile} onChange={(event) => setMobile(event.target.value)} />
            </FactField>
            <FactField label={t("vatNumber")}>
              <Input className={factControl} value={vat} onChange={(event) => setVat(event.target.value)} />
            </FactField>
            <FactField label={t("vat")}>
              <select
                className={`flex w-full rounded-lg border border-input bg-transparent px-3 ${factControl}`}
                value={vatChoice}
                required
                onChange={(event) => setVatChoice(event.target.value as VatChoice)}
              >
                {VAT_CHOICES.map((item) => (
                  <option key={item} value={item}>{t(`vatChoice.${item}`)}</option>
                ))}
              </select>
            </FactField>
            <AddressBox label={t("address")} value={address} onChange={setAddress} required />
            </div>
          </div>
        </section>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="rounded-full px-5" disabled={pending}>
            {pending ? t("saving") : submitLabel}
          </Button>
          {dossier && onCancel ? (
            <Button type="button" variant="outline" className="rounded-full px-5" onClick={onCancel}>
              {t("cancel")}
            </Button>
          ) : null}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 px-4 pb-8 md:px-10">
      <label className={field}>
        <span className="text-sm">{t("name")}</span>
        <Input value={name} onChange={(event) => setName(event.target.value)} required />
      </label>
      <label className={field}>
        <span className="text-sm">{t("contactType")}</span>
        <select
          className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm"
          value={role}
          required
          onChange={(event) => setRole(event.target.value as AccountRole)}
        >
          <option value="">{t("choose")}</option>
          {ACCOUNT_ROLES.map((item) => (
            <option key={item} value={item}>{t(`roles.${item}`)}</option>
          ))}
        </select>
      </label>
      <AddressBox label={t("address")} value={address} onChange={setAddress} required />
      <label className={field}>
        <span className="text-sm">{t("phoneNumber")}</span>
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} />
      </label>
      <label className={field}>
        <span className="text-sm">{t("mobileNumber")}</span>
        <Input value={mobile} onChange={(event) => setMobile(event.target.value)} />
      </label>
      <label className={field}>
        <span className="text-sm">{t("emailAddress")}</span>
        <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
      </label>
      <label className={field}>
        <span className="text-sm">{t("vat")}</span>
        <select
          className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm"
          value={vatChoice}
          required
          onChange={(event) => setVatChoice(event.target.value as VatChoice)}
        >
          {VAT_CHOICES.map((item) => (
            <option key={item} value={item}>{t(`vatChoice.${item}`)}</option>
          ))}
        </select>
      </label>
      <label className={field}>
        <span className="text-sm">{t("vatNumber")}</span>
        <Input value={vat} onChange={(event) => setVat(event.target.value)} />
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending}>{pending ? t("saving") : submitLabel}</Button>
    </form>
  );
}

function FactField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-px leading-tight">
      <span className="text-sm leading-snug text-muted-foreground md:text-[0.72rem] md:leading-tight">{label}</span>
      {children}
    </label>
  );
}
