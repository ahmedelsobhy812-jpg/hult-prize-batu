"use server";

import { revalidatePath } from "next/cache";
import { requireProject } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export async function markReadAction(ids: string[]) {
  await requireProject();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mark_messages_read", { p_ids: ids.slice(0, 200) });
  revalidatePath("/project", "layout");
  return { ok: !error };
}

export async function markNotificationsReadAction() {
  await requireProject();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mark_notifications_read");
  revalidatePath("/project", "layout");
  return { ok: !error };
}

export async function setOptInAction(value: boolean) {
  await requireProject();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("set_whatsapp_opt_in", { p_value: value });
  revalidatePath("/project", "layout");
  return { ok: !error };
}
