"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/agenda/booking";
import {
  parseProduct,
  parseStockMove,
  type ProductInput,
  type StockMoveInput,
} from "@/lib/billing/products";
import { billingError } from "@/lib/billing/labels";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: boolean; message: string };
const NO_PERMISSION = "Não tens permissão para gerir os produtos.";

export async function saveProduct(input: {
  id?: string;
  values: ProductInput;
}): Promise<Result> {
  if (input.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input.values;
  const parsed = parseProduct({
    name: String(v?.name ?? ""),
    reference: String(v?.reference ?? ""),
    price: String(v?.price ?? ""),
    vat: String(v?.vat ?? ""),
    minStock: String(v?.minStock ?? ""),
    isActive: v?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const q = input.id
    ? supabase
        .from("products")
        .update(parsed.row)
        .eq("id", input.id)
        .select("id")
    : supabase.from("products").insert(parsed.row).select("id");
  const { data, error } = await q;
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Já existe um produto com este nome."
          : error.code === "42501"
            ? NO_PERMISSION
            : "Não foi possível guardar o produto.",
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return { ok: true, message: `${parsed.row.name} guardado.` };
}

export async function addStockMove(
  productId: string,
  values: StockMoveInput,
): Promise<Result> {
  if (!isUuid(productId)) return { ok: false, message: "Pedido inválido." };
  const parsed = parseStockMove({
    kind: values?.kind === "adjust" ? "adjust" : "in",
    qty: String(values?.qty ?? ""),
    cost: String(values?.cost ?? ""),
    reason: String(values?.reason ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.rpc("product_stock_add", {
    p_product: productId,
    p_kind: parsed.kind,
    p_qty: parsed.qty,
    p_reason: parsed.reason ?? undefined,
    p_unit_cost_cents: parsed.unitCostCents ?? undefined,
  });
  if (error)
    return {
      ok: false,
      message: billingError(error, "Não foi possível registar."),
    };
  refresh();
  return {
    ok: true,
    message:
      parsed.kind === "in"
        ? `Entrada de ${parsed.qty} registada.`
        : "Acerto registado.",
  };
}

export async function saveStockSettings(block: boolean): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_settings")
    .update({ block_without_stock: block === true })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: block
      ? "A Caixa deixa de vender produtos sem stock."
      : "A Caixa vende na mesma e avisa para conferir o stock.",
  };
}
