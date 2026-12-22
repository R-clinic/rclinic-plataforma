import type { Metadata } from "next";
import { ProductsEditor } from "@/components/settings/ProductsEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import type { Product } from "@/lib/billing/products";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Produtos" };
export const instant = false;

export default async function ProductsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("stock.manage"))
    return <p>Não tens permissão para gerir os produtos.</p>;
  const supabase = await createClient();
  const [{ data: products }, { data: settings }] = await Promise.all([
    supabase.rpc("products_stock"),
    supabase.from("stock_settings").select("block_without_stock").single(),
  ]);
  return (
    <section aria-labelledby="products-title" className="flex flex-col gap-4">
      <h2 id="products-title" className="text-xl font-semibold">
        Produtos e stock
      </h2>
      <ProductsEditor
        products={(products ?? []) as Product[]}
        blockWithoutStock={settings?.block_without_stock ?? false}
      />
    </section>
  );
}
