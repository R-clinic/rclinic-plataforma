import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Permissões efetivas da pessoa (perfil + exceções), uma vez por pedido. */
export const getMyPermissions = cache(
  async function getMyPermissions(): Promise<Set<string>> {
    const supabase = await createClient();
    const { data } = await supabase.rpc("my_permissions");
    return new Set(data ?? []);
  },
);
