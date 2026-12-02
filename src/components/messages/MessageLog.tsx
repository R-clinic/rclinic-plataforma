import {
  CHANNEL_LABEL,
  KIND_LABEL,
  type MessageStatus,
  STATUS_LABEL,
} from "@/lib/messages/labels";
import type { Database } from "@/lib/supabase/database.types";

export type LogRow =
  Database["public"]["Functions"]["message_log"]["Returns"][number];

const when = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const TONE: Record<MessageStatus, string> = {
  sent: "bg-[#e8f4ee] text-[#1f5139]",
  test: "bg-[#fbf6ec] text-[#5c4415]",
  queued: "bg-[#f1f4f8] text-[#083050]",
  sending: "bg-[#f1f4f8] text-[#083050]",
  failed: "bg-[#fdecec] text-[#8a1c1c]",
  skipped: "bg-[#f3f0ea] text-[#4a5b6b]",
};

/** Lista de mensagens (a mais recente primeiro); o texto abre ao carregar. */
export function MessageLog({
  rows,
  showClient = true,
  label = "Registo de envios",
}: {
  rows: LogRow[];
  showClient?: boolean;
  label?: string;
}) {
  if (!rows.length)
    return <p className="text-muted text-sm">Ainda não há mensagens.</p>;
  return (
    <ul
      aria-label={label}
      className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white"
    >
      {rows.map((r) => (
        <li key={r.id} data-testid="message-row">
          <details className="group px-4 py-2.5 text-sm">
            <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-muted w-24 shrink-0 tabular-nums">
                {when.format(new Date(r.sent_at ?? r.created_at))}
              </span>
              <span className="font-semibold">
                {CHANNEL_LABEL[r.channel]} · {KIND_LABEL[r.kind]}
                {r.campaign_name ? ` “${r.campaign_name}”` : ""}
              </span>
              {showClient && r.client_name ? (
                <span>{r.client_name}</span>
              ) : null}
              {showClient && r.staff_name ? (
                <span>Equipa: {r.staff_name}</span>
              ) : null}
              {r.to_address ? (
                <span className="text-muted">{r.to_address}</span>
              ) : null}
              <span
                className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[r.status]}`}
              >
                {STATUS_LABEL[r.status]}
              </span>
            </summary>
            <div className="mt-2 flex flex-col gap-1 rounded-xl bg-[#f6f5f1] p-3">
              {r.subject ? <p className="font-semibold">{r.subject}</p> : null}
              <p className="whitespace-pre-wrap">
                {r.body ?? "O texto é escrito no momento do envio."}
              </p>
              {r.error ? <p className="text-[#8a1c1c]">{r.error}</p> : null}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
