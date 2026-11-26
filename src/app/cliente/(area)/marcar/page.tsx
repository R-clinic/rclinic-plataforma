import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookingWizard } from "@/components/portal/BookingWizard";
import { getPortalSession, portalIsOpen } from "@/lib/portal/session";
import { myAppointments, portalServices } from "@/lib/portal/queries";
import { bookingDays } from "@/lib/portal/rules";
import { isUuid } from "@/lib/agenda/booking";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Marcar" };
export const instant = false;

const whenFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function BookPage({
  searchParams,
}: PageProps<"/cliente/marcar">) {
  const session = await getPortalSession();
  if (session.state !== "ok") redirect("/cliente");
  if (!(await portalIsOpen())) redirect("/cliente");

  const sp = await searchParams;
  const reId =
    typeof sp.reagendar === "string" && isUuid(sp.reagendar)
      ? sp.reagendar
      : null;
  const [services, items] = await Promise.all([
    portalServices(),
    reId ? myAppointments() : [],
  ]);

  let reschedule: { id: string; serviceId: string; label: string } | undefined;
  if (reId) {
    const a = items.find((x) => x.id === reId);
    if (!a || !a.canChange) {
      return (
        <p>
          Esta marcação já não pode ser mudada online.{" "}
          <Link href="/cliente" className="font-semibold underline">
            Voltar
          </Link>
        </p>
      );
    }
    reschedule = {
      id: a.id,
      serviceId: a.serviceId,
      label: `${a.serviceName}, ${whenFmt.format(new Date(a.startsAt))}`,
    };
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">
        {reschedule ? "Mudar de hora" : "Marcar"}
      </h1>
      <BookingWizard
        // Nova chave em cada visita: o formulário começa sempre do zero.
        key={randomUUID()}
        services={services}
        days={bookingDays(dateKeyOf(new Date()), 60)}
        reschedule={reschedule}
      />
    </>
  );
}
