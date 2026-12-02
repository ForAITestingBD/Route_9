"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { updateProfileAction, type ProfileState } from "@/lib/actions/profile";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import type { ProfileRow } from "@/types/database";

function Submit() {
  const t = useTranslations("employee");
  const tc = useTranslations("common");
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {pending ? tc("saving") : t("saveProfile")}
    </Button>
  );
}

export function ProfileForm({ profile, locale }: { profile: ProfileRow; locale: string }) {
  const t = useTranslations("employee");
  const tc = useTranslations("common");
  const [state, formAction] = useActionState<ProfileState, FormData>(updateProfileAction, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {state.error ? (
        <Alert variant="danger" title={state.error === "invalid" ? tc("error") : tc("error")}>
          {state.error === "invalid" ? t("phonePlaceholder") : null}
        </Alert>
      ) : null}

      <Field label={t("phoneLabel")} htmlFor="phone" hint={t("phonePlaceholder")}>
        <Input
          id="phone"
          name="phone"
          type="tel"
          defaultValue={profile.phone ?? ""}
          placeholder="+8801XXXXXXXXX"
          autoComplete="tel"
        />
      </Field>

      <Field label={t("languageLabel")} htmlFor="preferred_language">
        <Select
          id="preferred_language"
          name="preferred_language"
          defaultValue={profile.preferred_language}
        >
          <option value="en">English</option>
          <option value="bn">বাংলা</option>
        </Select>
      </Field>

      <Submit />
    </form>
  );
}
