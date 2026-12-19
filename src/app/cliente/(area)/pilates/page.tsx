import type { Metadata } from "next";
import Link from "next/link";
import { PayNowList } from "@/components/payments/PayNowList";
import { PortalPilatesView } from "@/components/portal/PortalPilates";
import { loadPortalPayables } from "@/lib/payments/queries";
import { getPortalSession } from "@/lib/portal/session";
import { loadPortalPilates } from "@/lib/portal/pilates";
import { addDays, dateKeyOf, isDateKey } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Pilates" };
export const instant = false;

export default async function ClientPilatesPage({
  searchParams,
}: PageProps<"/cliente/pilates">) {
  const session = await getPortalSession();
  if (session.state !== "ok") {
    return (
      <p>
        <Link href="/cliente" className="font-semibold underline">
          Voltar
        </Link>
      </p>
    );
  }
  if (!session.isOpen) {
    return (
      <p>O Pilates online está em pausa. Para marcar, liga para a clínica.</p>
    );
  }
  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const from =
    typeof sp.de === "string" &&
    isDateKey(sp.de) &&
    sp.de >= today &&
    sp.de <= addDays(today, 60)
      ? sp.de
      : today;
  const to = addDays(from, 13);
  const [data, payables] = await Promise.all([
    loadPortalPilates(from, to),
    loadPortalPayables(),
  ]);
  if (!data) return <p>Não foi possível abrir o Pilates. Tenta outra vez.</p>;
  return (
    <PortalPilatesView
      data={data}
      from={from}
      to={to}
      prev={
        from > today
          ? addDays(from, -14) < today
            ? today
            : addDays(from, -14)
          : null
      }
      next={addDays(from, 14) <= addDays(today, 60) ? addDays(from, 14) : null}
      now={new Date().getTime()}
      payNow={
        <PayNowList
          title="Aulas por pagar"
          lines={(payables?.lines ?? []).filter((l) => l.kind === "class")}
        />
      }
    />
  );
}
