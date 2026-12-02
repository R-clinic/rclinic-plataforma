import type { Metadata } from "next";
import { connection } from "next/server";
import { UnsubscribeButton } from "@/components/messages/UnsubscribeButton";
import { PURPOSE_LABEL } from "@/lib/messages/labels";
import { createPublicClient } from "@/lib/supabase/public";

export const instant = false;

export const metadata: Metadata = {
  title: "Deixar de receber",
  robots: { index: false, follow: false },
};

/**
 * Página do link "Sair" / "Deixar de receber" das campanhas. Pede confirmação com um
 * botão (alguns programas de email abrem os links sozinhos para os verificar).
 */
export default async function UnsubscribePage({
  params,
}: PageProps<"/sair/[code]">) {
  await connection();
  const { code } = await params;
  const valid = /^[0-9a-f]{16}$/.test(code);
  const { data } = valid
    ? await createPublicClient().rpc("messages_unsubscribe_info", {
        p_code: code,
      })
    : { data: null };
  const info = data?.[0] ?? null;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-12">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt="Rclinic"
        width={378}
        height={142}
        className="h-8 w-auto self-start"
      />
      <h1 className="text-2xl font-semibold">Deixar de receber</h1>
      {!info ? (
        <p>
          Este link não é válido. Se quiser deixar de receber mensagens da
          Rclinic, avise-nos na receção.
        </p>
      ) : !info.still_subscribed ? (
        <p role="status">
          Já não recebe: {PURPOSE_LABEL[info.purpose].toLowerCase()}.
        </p>
      ) : (
        <>
          <p>
            Deixar de receber{" "}
            <strong>{PURPOSE_LABEL[info.purpose].toLowerCase()}</strong> da
            Rclinic? Os lembretes das suas marcações continuam.
          </p>
          <UnsubscribeButton code={code} />
        </>
      )}
    </main>
  );
}
