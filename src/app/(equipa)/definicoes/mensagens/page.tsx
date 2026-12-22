import type { Metadata } from "next";
import { MessageLog } from "@/components/messages/MessageLog";
import {
  MessageSettingsForm,
  type OverdueStats,
  type WinbackStats,
} from "@/components/messages/MessageSettingsForm";
import { MessageTools } from "@/components/messages/MessageTools";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { PURPOSE_LABEL } from "@/lib/messages/labels";
import { providersFromEnv } from "@/lib/messages/providers";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mensagens e lembretes" };
export const instant = false;

export default async function MessagesSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("messages.manage"))
    return <p>Não tens permissão para mudar as mensagens.</p>;
  const supabase = await createClient();
  const [
    { data: s },
    { data: log },
    { data: consents },
    { data: disciplines },
    { data: staff },
    { data: winback },
    { data: overdue },
  ] = await Promise.all([
    supabase.from("message_settings").select("*").single(),
    supabase.rpc("message_log", { p_limit: 100 }),
    supabase.rpc("consent_summary"),
    supabase
      .from("disciplines")
      .select("id, name")
      .eq("is_active", true)
      .order("sort"),
    supabase
      .from("staff_members")
      .select("id, display_name")
      .eq("is_active", true)
      .eq("has_agenda", true)
      .order("agenda_sort")
      .order("display_name"),
    supabase.rpc("winback_stats"),
    supabase.rpc("pilates_overdue_stats"),
  ]);
  if (!s) return <p>Não foi possível ler as definições das mensagens.</p>;
  const providers = providersFromEnv();
  const status = (live: boolean, name: string) =>
    live
      ? `Ligado (${name})`
      : "Modo de teste: as mensagens ficam registadas mas não saem";

  return (
    <section aria-labelledby="msg-title" className="flex flex-col gap-6">
      <h2 id="msg-title" className="text-xl font-semibold">
        Mensagens e lembretes
      </h2>

      <div className="shadow-card grid grid-cols-1 gap-3 rounded-2xl bg-white p-5 text-sm sm:grid-cols-2">
        <p>
          <span className="block font-semibold">SMS</span>
          <span data-testid="sms-status">
            {status(providers.sms.live, providers.sms.name)}
          </span>
        </p>
        <p>
          <span className="block font-semibold">Email</span>
          <span data-testid="email-status">
            {status(providers.email.live, providers.email.name)}
          </span>
        </p>
        <p>
          <span className="block font-semibold">Notificações na app</span>
          <span data-testid="push-status">
            {providers.push.live
              ? "Ligado"
              : "Modo de teste: faltam as chaves das notificações (VAPID)"}
          </span>
        </p>
        <p className="text-muted sm:col-span-2">
          As mensagens nunca dizem o serviço, a especialidade nem o
          profissional: só o dia, a hora e como avisar a clínica. Os SMS vão sem
          acentos para caberem num só (160 caracteres).
        </p>
      </div>

      <MessageSettingsForm
        initial={{
          remindersEnabled: s.reminders_enabled,
          daysBefore: String(s.reminder_days_before),
          sendTime: s.reminder_send_time.slice(0, 5),
          reminderSms: s.reminder_sms,
          reminderEmail: s.reminder_email,
          reminderPilates: s.reminder_pilates,
          waitlistSms: s.waitlist_sms,
          waitlistEmail: s.waitlist_email,
          smsSender: s.sms_sender,
          noticeEmail: s.notice_email,
          pushClients: s.push_clients,
          pushStaff: s.push_staff,
          skipDisciplines: s.reminder_skip_disciplines,
          skipStaff: s.reminder_skip_staff,
          surveyEnabled: s.survey_enabled,
          surveyAfterFirst: s.survey_after_first,
          surveyIdleDays:
            s.survey_idle_days === null ? "" : String(s.survey_idle_days),
          winbackEnabled: s.winback_enabled,
          winbackMonths: String(s.winback_months),
          overdueEnabled: s.pilates_overdue_enabled,
          overdueDays: String(s.pilates_overdue_days),
        }}
        disciplines={disciplines ?? []}
        staff={(staff ?? []).map((m) => ({ id: m.id, name: m.display_name }))}
        winback={(winback as WinbackStats | null) ?? null}
        overdue={(overdue as OverdueStats | null) ?? null}
      />

      <section aria-labelledby="msg-tools" className="flex flex-col gap-3">
        <h3 id="msg-tools" className="text-lg font-semibold">
          Enviar e testar
        </h3>
        <div className="shadow-card rounded-2xl bg-white p-5">
          <MessageTools />
        </div>
      </section>

      <section aria-labelledby="msg-consents" className="flex flex-col gap-3">
        <h3 id="msg-consents" className="text-lg font-semibold">
          Consentimentos dos clientes ativos
        </h3>
        <div className="shadow-card overflow-x-auto rounded-2xl bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted border-b border-[#ece9e2] text-left">
                <th className="px-4 py-2 font-semibold">Finalidade</th>
                <th className="px-4 py-2 text-right font-semibold">Aceitam</th>
                <th className="px-4 py-2 text-right font-semibold">
                  Não aceitam
                </th>
              </tr>
            </thead>
            <tbody>
              {(consents ?? []).map((c) => (
                <tr
                  key={c.purpose}
                  className="border-b border-[#f3f0ea] last:border-0"
                >
                  <td className="px-4 py-2">{PURPOSE_LABEL[c.purpose]}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {c.granted}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {c.refused}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="msg-log" className="flex flex-col gap-3">
        <h3 id="msg-log" className="text-lg font-semibold">
          Últimas mensagens
        </h3>
        <MessageLog rows={log ?? []} />
      </section>
    </section>
  );
}
