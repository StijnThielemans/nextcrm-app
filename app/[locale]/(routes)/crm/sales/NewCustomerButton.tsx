"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NewAccountForm } from "../accounts/components/NewAccountForm";

export function NewCustomerButton({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button className="h-9 rounded-full px-4" variant="outline" data-testid="dashboard-new-customer">{label}</Button>
      </SheetTrigger>
      <SheetContent
        data-testid="new-customer-screen"
        className="!inset-0 !h-dvh !w-screen !max-w-none overflow-y-auto border-0 bg-[hsl(210_16%_97%)] p-0 dark:bg-[hsl(210_12%_7%)] sm:!max-w-none"
      >
        <div className="px-3 py-4 pr-12 md:px-6 md:py-8 lg:px-10 lg:py-10">
          <SheetTitle className="sr-only">{title}</SheetTitle>
          <SheetDescription className="sr-only">{description}</SheetDescription>
          <NewAccountForm
            onFinish={() => {
              setOpen(false);
              router.refresh();
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
