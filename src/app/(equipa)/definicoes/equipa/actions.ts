"use server";

import { refresh, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/supabase/env";
import { isUuid } from "@/lib/agenda/booking";
import { SITE_CACHE_TAG } from "@/lib/site/data";
import {
  parseStaffForm,
  type StaffFormErrors,
  type StaffFormInput,
} from "@/lib/settings/staff";
import {
  parseTimeOff,
  parseWeeklyHours,
  type HoursInterval,
  type TimeOffInput,
} from "@/lib/settings/hours";

export type SaveStaffResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: StaffFormErrors };

const NO_PERMISSION = "Não tens permissão para gerir a equipa.";

async function canManageStaff() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_permissions");
  return { supabase, ok: (data ?? []).includes("staff.manage") };
}

function dbMessage(error: { code?: string; hint?: string | null }): string {
  if (error.code === "23505")
    return "Já existe alguém da equipa com este email.";
  if (error.hint === "last_admin")
    return "Tem de ficar pelo menos um administrador ativo com conta.";
  if (error.code === "42501") return NO_PERMISSION;
  return "Não foi possível guardar.";
}

/** Criar (sem id) ou atualizar um membro da equipa e as suas especialidades. */
export async function saveStaff(input: {
  id?: string;
  values: StaffFormInput;
}): Promise<SaveStaffResult> {
  if (input.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const { supabase, ok } = await canManageStaff();
  if (!ok) return { ok: false, message: NO_PERMISSION };

  const [roles, disciplines] = await Promise.all([
    supabase.from("roles").select("id"),
    supabase.from("disciplines").select("id"),
  ]);
  const v = input.values;
  const parsed = parseStaffForm(
    {
      fullName: String(v?.fullName ?? ""),
      displayName: String(v?.displayName ?? ""),
      email: String(v?.email ?? ""),
      roleId: String(v?.roleId ?? ""),
      color: String(v?.color ?? ""),
      disciplines: Array.isArray(v?.disciplines)
        ? v.disciplines.map(String)
        : [],
      isActive: v?.isActive !== false,
      hasAgenda: v?.hasAgenda !== false,
      onlineBooking: v?.onlineBooking !== false,
      agendaSort: String(v?.agendaSort ?? ""),
      professionalId: String(v?.professionalId ?? ""),
    },
    {
      roles: (roles.data ?? []).map((r) => r.id),
      disciplines: (disciplines.data ?? []).map((d) => d.id),
    },
  );
  if (!parsed.ok)
    return {
      ok: false,
      message: "Corrige os campos assinalados.",
      errors: parsed.errors,
    };

  let id = input.id;
  if (id) {
    // Quem já tem conta mantém o email (é o email com que entra).
    const { data: cur } = await supabase
      .from("staff_members")
      .select("email, user_id")
      .eq("id", id)
      .maybeSingle();
    if (!cur) return { ok: false, message: "Pessoa não encontrada." };
    if (cur.user_id && cur.email.toLowerCase() !== parsed.row.email) {
      return {
        ok: false,
        message: "Corrige os campos assinalados.",
        errors: {
          email:
            "Esta pessoa já tem conta: o email de entrada não se muda aqui.",
        },
      };
    }
    const { data, error } = await supabase
      .from("staff_members")
      .update(parsed.row)
      .eq("id", id)
      .select("id");
    if (error) return { ok: false, message: dbMessage(error) };
    if (!data?.length) return { ok: false, message: NO_PERMISSION };
  } else {
    const { data, error } = await supabase
      .from("staff_members")
      .insert(parsed.row)
      .select("id")
      .single();
    if (error) return { ok: false, message: dbMessage(error) };
    id = data.id;
  }

  // Especialidades: tirar as que saíram, juntar as novas.
  const { data: current } = await supabase
    .from("staff_disciplines")
    .select("discipline_id")
    .eq("staff_id", id);
  const have = new Set((current ?? []).map((d) => d.discipline_id));
  const want = new Set(parsed.disciplines);
  const remove = [...have].filter((d) => !want.has(d));
  const add = [...want].filter((d) => !have.has(d));
  if (remove.length) {
    const { error } = await supabase
      .from("staff_disciplines")
      .delete()
      .eq("staff_id", id)
      .in("discipline_id", remove);
    if (error) return { ok: false, message: dbMessage(error) };
  }
  if (add.length) {
    const { error } = await supabase
      .from("staff_disciplines")
      .insert(add.map((discipline_id) => ({ staff_id: id, discipline_id })));
    if (error) return { ok: false, message: dbMessage(error) };
  }
  // Nome, estado e especialidades aparecem na equipa do site.
  updateTag(SITE_CACHE_TAG);
  return { ok: true, id };
}

/**
 * Enviar o convite por email (ou, se a conta já existir, um link para definir
 * a palavra-passe). Usa a chave secreta: só depois de confirmar a permissão.
 */
export async function inviteStaff(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const { supabase, ok } = await canManageStaff();
  if (!ok) return { ok: false, message: NO_PERMISSION };

  const { data: staff } = await supabase
    .from("staff_members")
    .select("id, email, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!staff) return { ok: false, message: "Pessoa não encontrada." };
  if (!staff.is_active)
    return { ok: false, message: "Ativa a pessoa antes de enviar o convite." };

  const admin = createAdminClient();
  if (!admin)
    return {
      ok: false,
      message:
        "O servidor não tem a chave secreta configurada (SUPABASE_SECRET_KEY).",
    };

  const redirectTo = `${siteUrl()}/auth/confirm`;
  const invite = await admin.auth.admin.inviteUserByEmail(staff.email, {
    redirectTo,
  });
  let sent = !invite.error;
  if (invite.error) {
    // A conta já existe (convite antigo ou criada à mão): mandar link de palavra-passe.
    const { error } = await admin.auth.resetPasswordForEmail(staff.email, {
      redirectTo,
    });
    if (error) {
      return {
        ok: false,
        message:
          error.status === 429
            ? "Foram enviados muitos emails há pouco. Tenta daqui a uns minutos."
            : "Não foi possível enviar o email.",
      };
    }
    sent = true;
  }

  const { error: linkErr } = await admin.rpc("link_staff_account", {
    p_staff_id: id,
  });
  if (linkErr)
    return {
      ok: false,
      message: "Email enviado, mas a conta não ficou ligada.",
    };
  refresh();
  return {
    ok: sent,
    message: `Enviámos um email para ${staff.email} com o link para definir a palavra-passe.`,
  };
}

// ---------------------------------------------------------------------------
// Horário, ausências, serviços/salas e permissões
// ---------------------------------------------------------------------------
type Simple = { ok: boolean; message: string };

export async function saveWorkingHours(
  id: string,
  rows: HoursInterval[],
): Promise<Simple> {
  if (!isUuid(id) || !Array.isArray(rows))
    return { ok: false, message: "Pedido inválido." };
  const parsed = parseWeeklyHours(rows);
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_working_hours", {
    p_staff_id: id,
    p_hours: parsed.hours,
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501"
          ? NO_PERMISSION
          : "Não foi possível guardar o horário.",
    };
  refresh();
  return { ok: true, message: "Horário guardado." };
}

export async function addTimeOff(
  id: string,
  input: TimeOffInput,
): Promise<Simple> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const parsed = parseTimeOff({
    fromDay: String(input?.fromDay ?? ""),
    toDay: String(input?.toDay ?? ""),
    fromTime: String(input?.fromTime ?? ""),
    toTime: String(input?.toTime ?? ""),
    reason: String(input?.reason ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.from("time_off").insert({
    staff_id: id,
    period: `[${parsed.from.toISOString()},${parsed.to.toISOString()})`,
    reason: parsed.reason,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "23P01"
          ? "Já há marcações nesse período. Muda-as ou cancela-as primeiro."
          : error.code === "42501"
            ? NO_PERMISSION
            : "Não foi possível guardar a ausência.",
    };
  }
  refresh();
  return { ok: true, message: "Ausência marcada." };
}

export async function removeTimeOff(
  staffId: string,
  timeOffId: string,
): Promise<Simple> {
  if (!isUuid(staffId) || !isUuid(timeOffId))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("time_off")
    .delete()
    .eq("id", timeOffId)
    .eq("staff_id", staffId)
    .select("id");
  if (error || !data?.length)
    return { ok: false, message: "Não foi possível apagar a ausência." };
  refresh();
  return { ok: true, message: "Ausência apagada." };
}

export async function saveServicesRooms(
  id: string,
  services: string[],
  rooms: string[],
): Promise<Simple> {
  if (
    !isUuid(id) ||
    !Array.isArray(services) ||
    !Array.isArray(rooms) ||
    !services.every(isUuid) ||
    !rooms.every(isUuid) ||
    rooms.length > 20
  )
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_staff_services_rooms", {
    p_staff_id: id,
    p_services: [...new Set(services)],
    p_rooms: [...new Set(rooms)],
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501" ? NO_PERMISSION : "Não foi possível guardar.",
    };
  refresh();
  return { ok: true, message: "Serviços e salas guardados." };
}

export async function saveOverrides(
  id: string,
  overrides: Record<string, boolean>,
): Promise<Simple> {
  if (!isUuid(id) || typeof overrides !== "object" || overrides === null)
    return { ok: false, message: "Pedido inválido." };
  const clean: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(overrides)) {
    if (!/^[a-z_]+\.[a-z_]+$/.test(k) || typeof v !== "boolean")
      return { ok: false, message: "Pedido inválido." };
    clean[k] = v;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_staff_overrides", {
    p_staff_id: id,
    p_overrides: clean,
  });
  if (error)
    return {
      ok: false,
      message:
        error.hint === "admin_no_overrides"
          ? "O administrador já tem todas as permissões."
          : error.code === "42501"
            ? NO_PERMISSION
            : "Não foi possível guardar as permissões.",
    };
  refresh();
  return { ok: true, message: "Permissões guardadas." };
}

/** Alteração rápida na lista da equipa: nível de acesso, agenda, marcações online, ordem. */
export async function saveStaffQuick(
  id: string,
  values: {
    roleId: string;
    hasAgenda: boolean;
    onlineBooking: boolean;
    agendaSort: number;
  },
): Promise<Simple> {
  if (
    !isUuid(id) ||
    typeof values?.roleId !== "string" ||
    typeof values.hasAgenda !== "boolean" ||
    typeof values.onlineBooking !== "boolean" ||
    !Number.isInteger(values.agendaSort) ||
    values.agendaSort < 0 ||
    values.agendaSort > 999
  )
    return { ok: false, message: "Pedido inválido." };
  const { supabase, ok } = await canManageStaff();
  if (!ok) return { ok: false, message: NO_PERMISSION };
  const { data, error } = await supabase
    .from("staff_members")
    .update({
      role_id: values.roleId,
      has_agenda: values.hasAgenda,
      online_booking: values.hasAgenda && values.onlineBooking,
      agenda_sort: values.agendaSort,
    })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, message: dbMessage(error) };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return { ok: true, message: "Guardado." };
}
