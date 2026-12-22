import { formatHour, formatShortDateTime } from "@/lib/time/format";

export type SentEmailRow = {
  id: string;
  status: string;
  created_at: string;
  sent_by: string;
  presence_from: string | null;
  presence_to: string | null;
};

const STATUS: Record<string, string> = {
  sent: "enviado",
  test: "modo de teste, não saiu",
  failed: "falhou",
  pending: "a enviar",
};

/** Envios por email deste documento (quem, quando, estado). */
export function SentEmails({ rows }: { rows: SentEmailRow[] }) {
  if (!rows.length) return null;
  return (
    <div
      data-testid="sent-emails"
      className="basis-full text-[13px] text-[#5b6b7a] print:hidden"
    >
      <p className="font-semibold text-[#33475a]">Enviado por email</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {rows.map((r) => (
          <li key={r.id}>
            {formatShortDateTime(new Date(r.created_at))} · {r.sent_by}
            {r.presence_from && r.presence_to
              ? ` · das ${formatHour(new Date(r.presence_from))} às ${formatHour(new Date(r.presence_to))}`
              : ""}{" "}
            · {STATUS[r.status] ?? r.status}
          </li>
        ))}
      </ul>
    </div>
  );
}
