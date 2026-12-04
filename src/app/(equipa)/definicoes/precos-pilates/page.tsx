import type { Metadata } from "next";
import { PilatesProductsManager } from "@/components/pilates/PilatesProductsManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listPilatesProducts } from "@/lib/pilates/queries";

export const metadata: Metadata = { title: "Preçário do Pilates" };
export const instant = false;

export default async function PilatesPricesPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para mudar o preçário.</p>;
  const products = await listPilatesProducts();
  return <PilatesProductsManager products={products} />;
}
