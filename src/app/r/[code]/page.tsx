import type { Metadata } from "next";
import { connection } from "next/server";
import { ReminderReplyButtons } from "@/components/messages/ReminderReplyButtons";
import {
  REPLY_CODE,
  cancelWarning,
  parseReplyState,
  replyResultText,
} from "@/lib/messages/reply";
import { displayPhone } from "@/lib/messages/text";
import { createPublicClient } from "@/lib/supabase/public";
import { formatLongDateTime } from "@/lib/time/format";

export const instant = false;

export const metadata: Metadata = {
  title: "A sua consulta",
  robots: { index: false, follow: false },
};

/**
 * Link do lembrete: confirmar ou desmarcar sem entrar. Só mostra o dia e a hora
 * (nunca o serviço, o profissional nem o nome), porque quem tiver o link vê a página.
 */
export default async function ReminderReplyPage({
  params,
}: PageProps<"/r/[code]">) {
  await connection();
  const { code } = await params;
  const db = createPublicClient();
  const [{ data }, { data: site }] = await Promise.all([
    REPLY_CODE.test(code)
      ? db.rpc("reminder_reply_info", { p_code: code })
      : Promise.resolve({ data: null }),
    db.rpc("site_info"),
  ]);
  const info = data?.[0] ?? null;
  const state = parseReplyState(info?.state);
  const phone = site?.[0]?.phone_e164 ?? null;
  const phoneText = displayPhone(phone);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt="Rclinic"
        width={378}
        height={142}
        className="h-9 w-auto self-start"
      />
      <h1 className="text-2xl font-bold tracking-tight text-[#083050]">
        A sua consulta
      </h1>
      {info?.starts_at ? (
        <p
          className="shadow-card rounded-[22px] bg-white p-5 text-xl font-semibold first-letter:uppercase"
          data-testid="reply-when"
        >
          {formatLongDateTime(info.starts_at)}
        </p>
      ) : null}
      {state === "open" && info ? (
        <ReminderReplyButtons
          code={code}
          warning={cancelWarning(info.late, info.cutoff_hours)}
        />
      ) : (
        <p role="status" data-testid="reply-result">
          {state === "confirmed"
            ? "Já confirmou esta consulta. Obrigado!"
            : replyResultText(state)}
        </p>
      )}
      {phone && phoneText ? (
        <p className="text-sm text-[#5b6b7a]">
          Dúvidas? Ligue para a receção:{" "}
          <a
            className="font-semibold text-[#083050] underline"
            href={`tel:${phone}`}
          >
            {phoneText}
          </a>
        </p>
      ) : null}
    </main>
  );
}
