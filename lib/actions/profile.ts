"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile, localePath, safeLocale } from "@/lib/auth/session";
import { profileUpdateSchema } from "@/lib/validation/auth";
import { homePathForRole } from "@/lib/permissions/roles";

export type ProfileState = {
  ok?: boolean;
  error?: "invalid" | "generic" | "config";
};

export async function updateProfileAction(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const session = await getSessionProfile();
  if (!session.configured) return { error: "config" };
  if (!session.userId || !session.profile || !session.supabase) return { error: "generic" };

  const locale = safeLocale(String(formData.get("locale") ?? "en"));
  const parsed = profileUpdateSchema.safeParse({
    phone: String(formData.get("phone") ?? "").trim(),
    preferred_language: String(formData.get("preferred_language") ?? "en"),
  });
  if (!parsed.success) return { error: "invalid" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      phone: parsed.data.phone ? parsed.data.phone : null,
      preferred_language: parsed.data.preferred_language,
    })
    .eq("id", session.userId);

  if (error) return { error: "generic" };

  revalidatePath(localePath(locale, `${homePathForRole(session.profile.role)}/profile`));
  redirect(
    localePath(parsed.data.preferred_language, `${homePathForRole(session.profile.role)}/profile`),
  );
}
