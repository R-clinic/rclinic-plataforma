import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientForm } from "@/components/clients/ClientForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { clientFormFromRow } from "@/lib/clients/form";
import {
  getClient,
  staffOptions,
  activeDiscountOptions,
} from "@/lib/clients/queries";
import { isUuid } from "@/lib/agenda/booking";

export const metadata: Metadata = { title: "Editar cliente" };
export const instant = false;

export default async function EditClientPage({
  params,
}: PageProps<"/clientes/[id]/editar">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("clients.manage")) {
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Não tens permissão para editar fichas de clientes.</p>
      </main>
    );
  }
  const [client, staff, discounts] = await Promise.all([
    getClient(id),
    staffOptions(),
    activeDiscountOptions(),
  ]);
  if (!client) notFound();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <Link
        href={`/clientes/${id}`}
        className="text-sm font-semibold underline"
      >
        ← {client.full_name}
      </Link>
      <h1 className="text-2xl font-semibold">Editar ficha</h1>
      <ClientForm
        id={id}
        initial={clientFormFromRow(client)}
        staffOptions={staff}
        contactsHidden={client.contactsHidden}
        discountOptions={discounts}
      />
    </main>
  );
}
