import type { Metadata } from "next";
import { getStaffSession } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Agenda" };
export const instant = false;

export default async function AgendaPage() {
  const session = await getStaffSession();
  const name = session.state === "ok" ? session.staff.displayName : "";

  return (
    <main className="flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">Olá, {name}</h1>
      <p className="text-muted mt-2">
        Entraste com palavra-passe e código de segurança. A agenda chega na
        próxima parte.
      </p>
    </main>
  );
}
