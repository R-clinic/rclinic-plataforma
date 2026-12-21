import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CostKind, MarginsData } from "./margins";

/** Trabalho, Pilates recebido, custos e despesas por mês (só quem tem `finance.manage`). */
export async function loadMargins(
  from: string,
  to: string,
): Promise<MarginsData> {
  const supabase = await createClient();
  await supabase.rpc("expenses_sync");
  const { data, error } = await supabase.rpc("report_margins", {
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Erro ao ler as margens: ${error.code ?? ""}`);
  return data as unknown as MarginsData;
}

export type StaffCostItem = {
  id: string;
  kind: CostKind;
  amountCents: number;
  startsOn: string;
  endsOn: string | null;
  note: string | null;
};

export type StaffWithCosts = {
  id: string;
  name: string;
  active: boolean;
  /** Histórico (sem os anulados), do mais recente para o mais antigo. */
  costs: StaffCostItem[];
};

/** Equipa ativa (e quem saiu mas ainda tem um custo em aberto) com o histórico de custos. */
export async function loadStaffCosts(): Promise<StaffWithCosts[]> {
  const supabase = await createClient();
  const [staff, costs] = await Promise.all([
    supabase
      .from("staff_members")
      .select("id, display_name, is_active")
      .order("display_name"),
    supabase
      .from("staff_costs")
      .select("id, staff_id, kind, amount_cents, starts_on, ends_on, note")
      .is("voided_at", null)
      .order("starts_on", { ascending: false }),
  ]);
  if (staff.error || costs.error)
    throw new Error("Erro ao ler os custos da equipa.");
  const byStaff = new Map<string, StaffCostItem[]>();
  for (const c of costs.data)
    byStaff.set(c.staff_id, [
      ...(byStaff.get(c.staff_id) ?? []),
      {
        id: c.id,
        kind: c.kind as CostKind,
        amountCents: c.amount_cents,
        startsOn: c.starts_on,
        endsOn: c.ends_on,
        note: c.note,
      },
    ]);
  return staff.data
    .filter(
      (s) =>
        s.is_active || (byStaff.get(s.id) ?? []).some((c) => c.endsOn === null),
    )
    .map((s) => ({
      id: s.id,
      name: s.display_name,
      active: s.is_active,
      costs: byStaff.get(s.id) ?? [],
    }));
}
