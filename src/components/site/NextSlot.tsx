import { createPublicClient } from "@/lib/supabase/public";
import { formatLongDateTime } from "@/lib/time/format";

/**
 * «Próxima vaga online» de uma especialidade, lida no momento (sem a cache do site, para não
 * mostrar uma hora que entretanto foi marcada). Sem vaga, portal fechado ou erro: não mostra nada.
 */
export async function NextSlot({ slug, href }: { slug: string; href: string }) {
  const { data, error } = await createPublicClient().rpc("site_next_slot", {
    p_slug: slug,
  });
  if (error || !data) return null;
  return (
    <p
      data-testid="next-slot"
      className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-[#33475a]"
    >
      <span>
        Próxima vaga online:{" "}
        <strong className="text-brand">
          {formatLongDateTime(new Date(data))}
        </strong>
      </span>
      <a href={href} className="text-brand font-semibold underline">
        Ver horas livres
      </a>
    </p>
  );
}
