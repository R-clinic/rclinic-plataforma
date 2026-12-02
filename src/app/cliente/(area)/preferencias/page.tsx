import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MyPrefsForm } from "@/components/messages/MyPrefsForm";
import { PushToggle } from "@/components/push/PushToggle";
import { vapidPublicKey } from "@/lib/messages/providers";
import { getPortalSession } from "@/lib/portal/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "As minhas preferências" };
export const instant = false;

/** O cliente escolhe que mensagens quer receber da clínica. */
export default async function MyPreferencesPage() {
  const session = await getPortalSession();
  if (session.state !== "ok") redirect("/cliente");
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_message_prefs");
  return (
    <>
      <h1 className="text-2xl font-semibold">As minhas preferências</h1>
      <p className="text-muted">
        Escolhe que mensagens queres receber da Rclinic. Podes mudar quando
        quiseres.
      </p>
      <MyPrefsForm
        prefs={(data ?? []).map((p) => ({
          purpose: p.purpose,
          granted: p.granted,
        }))}
      />
      <PushToggle vapidKey={vapidPublicKey()} audience="client" />
      <p className="text-muted text-sm">
        As mensagens nunca dizem o tipo de consulta nem o tratamento: só o dia e
        a hora.
      </p>
    </>
  );
}
