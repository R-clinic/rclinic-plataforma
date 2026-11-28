import type { Metadata } from "next";
import Link from "next/link";
import { ClientForm } from "@/components/clients/ClientForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { emptyClientForm } from "@/lib/clients/form";
import { activeDiscountOptions, staffOptions } from "@/lib/clients/queries";

export const metadata: Metadata = { title: "Novo cliente" };
export const instant = false;

export default async function NewClientPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("clients.manage")) {
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Não tens permissão para criar fichas de clientes.</p>
      </main>
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <Link href="/clientes" className="text-sm font-semibold underline">
        ← Clientes
      </Link>
      <h1 className="text-2xl font-semibold">Novo cliente</h1>
      <ClientForm
        initial={emptyClientForm()}
        staffOptions={await staffOptions()}
        discountOptions={await activeDiscountOptions()}
      />
    </main>
  );
}
