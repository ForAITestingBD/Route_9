"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { signOutAction } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

function Submit({ compact }: { compact?: boolean }) {
  const t = useTranslations("common");
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="ghost"
      size={compact ? "icon" : "sm"}
      disabled={pending}
      title={t("signOut")}
      aria-label={t("signOut")}
    >
      <LogOut className="h-4 w-4" aria-hidden />
      {!compact ? <span>{t("signOut")}</span> : null}
    </Button>
  );
}

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  return (
    <form action={signOutAction}>
      <input type="hidden" name="locale" value={locale} />
      <Submit compact={compact} />
    </form>
  );
}
