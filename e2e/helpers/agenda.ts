import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

/**
 * Dados de teste da agenda no Supabase LOCAL: um profissional (com cor e
 * especialidade), um serviço sem sala, um cliente e marcações num dia.
 */
function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

/** Dia de Lisboa, de segunda a sábado (se hoje for domingo, a segunda seguinte). */
export function testDay(): string {
  const now = new Date();
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
  }).format(now);
  const [y, m, d] = key.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (wd !== 0) return key;
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

/** "2026-11-25" + "10:00" (Lisboa) → ISO. */
export function lisbon(day: string, time: string): string {
  const guess = new Date(`${day}T${time}:00Z`);
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Lisbon",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(guess);
  const [lh, lm] = local.split(":").map(Number);
  const [th, tm] = time.split(":").map(Number);
  const diff = (lh * 60 + lm - (th * 60 + tm) + 1440) % 1440;
  return new Date(guess.getTime() - diff * 60000).toISOString();
}

export type AgendaFixture = {
  day: string;
  suffix: string;
  serviceId: string;
  staffId: string;
  staffName: string;
  clientName: string;
  clientId: string;
  /** Telemóvel do cliente (9 algarismos, único por teste). */
  clientPhone: string;
  appointmentIds: string[];
  /** Muda o horário de trabalho do profissional (todos os dias). */
  setHours: (start: string, end: string) => Promise<void>;
  cleanup: () => Promise<void>;
};

export async function createAgendaFixture(): Promise<AgendaFixture> {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const day = testDay();
  const staffName = `Prof ${suffix}`;
  const clientName = `Cliente ${suffix}`;
  // Telemóvel único por teste (os testes correm em paralelo).
  const clientPhone = `91${String(parseInt(suffix, 16) % 10_000_000).padStart(7, "0")}`;

  const { data: staff, error: e1 } = await sb
    .from("staff_members")
    .insert({
      full_name: staffName,
      display_name: staffName,
      email: `prof-${suffix}@teste.pt`,
      role_id: "clinician",
      calendar_color: "#2f7d5b",
    })
    .select("id")
    .single();
  if (e1) throw e1;
  await sb
    .from("staff_disciplines")
    .insert({ staff_id: staff.id, discipline_id: "physio" });
  await sb.from("working_hours").insert(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      staff_id: staff.id,
      weekday,
      start_time: "07:00",
      end_time: "21:00",
    })),
  );
  const { data: service, error: e2 } = await sb
    .from("services")
    .insert({
      discipline_id: "physio",
      name: `Serviço ${suffix}`,
      duration_min: 45,
    })
    .select("id")
    .single();
  if (e2) throw e2;
  // A especialidade liga-o a todos os serviços dela (também de outros testes):
  // fica só com o deste teste.
  await sb.from("staff_services").delete().eq("staff_id", staff.id);
  await sb
    .from("staff_services")
    .insert({ staff_id: staff.id, service_id: service.id });
  const { data: client, error: e3 } = await sb
    .from("clients")
    .insert({ full_name: clientName, phone_e164: `+351${clientPhone}` })
    .select("id")
    .single();
  if (e3) throw e3;

  const { data: appts, error: e4 } = await sb
    .from("appointments")
    .insert(
      [
        { start: "10:00", end: "10:45", status: "confirmed" },
        { start: "14:00", end: "14:45", status: "pending" },
      ].map((a) => ({
        client_id: client.id,
        service_id: service.id,
        staff_id: staff.id,
        starts_at: lisbon(day, a.start),
        ends_at: lisbon(day, a.end),
        status: a.status as "confirmed" | "pending",
      })),
    )
    .select("id");
  if (e4) throw e4;

  return {
    day,
    suffix,
    serviceId: service.id,
    staffId: staff.id,
    staffName,
    clientName,
    clientId: client.id,
    clientPhone,
    appointmentIds: appts.map((a) => a.id),
    setHours: async (start, end) => {
      const { error } = await sb
        .from("working_hours")
        .update({ start_time: start, end_time: end })
        .eq("staff_id", staff.id);
      if (error) throw error;
    },
    cleanup: async () => {
      // Lista de espera primeiro (refere o cliente e a marcação).
      const { data: cs } = await sb
        .from("clients")
        .select("id")
        .ilike("full_name", `%${suffix}%`);
      if (cs?.length)
        await sb
          .from("booking_waitlist")
          .delete()
          .in(
            "client_id",
            cs.map((c) => c.id),
          );
      await sb.from("appointments").delete().eq("staff_id", staff.id);
      await sb.from("staff_members").delete().eq("id", staff.id);
      await sb.from("services").delete().eq("id", service.id);
      await sb.from("clients").delete().ilike("full_name", `%${suffix}%`);
    },
  };
}

/**
 * Fim de um teste que não pode apagar o que criou (ficha clínica): cancela as
 * marcações do cliente do teste e desliga o profissional. As marcações de
 * profissionais desligados continuam na agenda, e as de hoje às 10:00/14:00 de
 * muitos testes iam para o «+N» da semana dos outros testes.
 */
export async function retireAgendaFixture(fx: AgendaFixture) {
  const sb = admin();
  await sb
    .from("appointments")
    .update({ status: "cancelled_on_time" })
    .eq("client_id", fx.clientId)
    .not("status", "in", "(cancelled_on_time,cancelled_late)");
  await sb
    .from("staff_members")
    .update({ is_active: false })
    .eq("id", fx.staffId);
}

/** Depois de carregar numa marcação: no menu rápido, abre a janela completa. */
export async function openAppointment(page: Page) {
  await page.getByRole("menuitem", { name: "Abrir marcação" }).click();
}

/** Depois de carregar num espaço vazio da agenda: escolhe uma opção do menu. */
export async function slotAction(
  page: Page,
  name:
    | "Nova marcação"
    | "Nova marcação por cima"
    | "Colar aqui"
    | "Pôr na lista de espera"
    | "Bloquear tempo"
    | "Mudar ou apagar bloqueio",
) {
  await page
    .getByTestId("slot-menu")
    .getByRole("menuitem", { name: new RegExp(`^${name}`) })
    .click();
}

/**
 * Na semana, as marcações de outros testes (em paralelo, à mesma hora) podiam
 * ir para o «+N»: mostra só este profissional (como o menu "Colaboradores").
 */
export async function showOnlyStaff(page: Page, staffId: string) {
  const { data } = await admin().from("staff_members").select("id");
  const hidden = (data ?? []).map((s) => s.id).filter((id) => id !== staffId);
  await page.addInitScript((ids) => {
    localStorage.setItem("rclinic.agenda.ocultos", JSON.stringify(ids));
  }, hidden);
}

/**
 * No telemóvel, o intervalo e as colunas da agenda ficam atrás do botão «Mais opções».
 * Abre-o quando está à vista e fechado (no computador não faz nada).
 */
export async function agendaOptions(page: Page): Promise<void> {
  const btn = page.getByTestId("agenda-more-options");
  if (
    (await btn.isVisible()) &&
    (await btn.getAttribute("aria-expanded")) !== "true"
  )
    await btn.click();
}

/** No telemóvel, as declarações da janela da marcação ficam atrás de «Documentos». */
export async function appointmentDocs(page: Page): Promise<void> {
  const btn = page.getByTestId("appt-docs-toggle");
  if (
    (await btn.isVisible()) &&
    (await btn.getAttribute("aria-expanded")) !== "true"
  )
    await btn.click();
}
