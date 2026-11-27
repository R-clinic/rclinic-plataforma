import type { Metadata } from "next";
import Link from "next/link";
import { CompleteProfileForm } from "@/components/portal/AccountForms";
import { clientSignOutAction } from "@/app/cliente/actions";
import { MyAppointments } from "@/components/portal/MyAppointments";
import { getPortalSession, portalIsOpen } from "@/lib/portal/session";
import { myAppointments } from "@/lib/portal/queries";

export const metadata: Metadata = { title: "As minhas marcações" };
export const instant = false;

export default async function ClientHomePage() {
  const session = await getPortalSession();
  if (session.state === "anonymous") return null; // o layout já redirecionou

  if (session.state === "staff") {
    return (
      <section className="flex flex-col gap-3">
        <p>
          Estás com a sessão da equipa. Usa a{" "}
          <Link href="/agenda" className="font-semibold underline">
            área da equipa
          </Link>
          , ou sai para entrares como cliente.
        </p>
        <form action={clientSignOutAction}>
          <button
            type="submit"
            className="h-11 rounded-xl bg-[#083050] px-4 font-semibold text-white"
          >
            Sair para entrar como cliente
          </button>
        </form>
        <p className="text-muted text-sm">
          Para testar como cliente sem sair, abre uma janela privada do
          navegador.
        </p>
      </section>
    );
  }

  if (session.state === "no_client") {
    if (!(await portalIsOpen())) {
      return (
        <p>
          As marcações online estão quase prontas. Por agora, marca pelo
          telefone.
        </p>
      );
    }
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Falta só um passo</h1>
        <p className="text-muted">
          Confirma os teus dados para a clínica te reconhecer.
        </p>
        <CompleteProfileForm initial={session.metadata} />
      </section>
    );
  }

  const items = await myAppointments();
  const open = session.isOpen;
  const firstName = session.me.fullName.split(" ")[0];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Olá, {firstName}</h1>
        {open ? (
          <Link
            href="/cliente/marcar"
            className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
          >
            Marcar
          </Link>
        ) : null}
      </div>
      {!open ? (
        <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
          As marcações online estão em pausa. Para marcar, liga para a clínica.
        </p>
      ) : null}
      <MyAppointments
        items={items}
        cutoffHours={session.cutoffHours}
        now={new Date().getTime()}
      />
    </>
  );
}
