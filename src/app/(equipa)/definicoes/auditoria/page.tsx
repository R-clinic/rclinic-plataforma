import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";
import { formatDateKey, formatDateTime } from "@/lib/time/format";
import {
  AUDIT_PAGE_SIZE,
  auditAction,
  auditColumns,
  auditQuery,
  auditWhat,
  auditWho,
  parseAuditFilters,
  type AuditRow,
} from "@/lib/audit/labels";
import { loadAudit } from "@/lib/audit/queries";

export const metadata: Metadata = { title: "Registo de auditoria" };
export const instant = false;

const FIELD =
  "h-10 rounded-xl bg-[#f6f5f1] px-3 text-sm ring-1 ring-[#e6e2d9] ring-inset";
const BUTTON =
  "flex h-10 items-center rounded-xl bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]";

/** Quem abriu ou mudou o quê, e quando (só nomes de campos, nunca valores). */
export default async function AuditPage({
  searchParams,
}: PageProps<"/definicoes/auditoria">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("audit.view"))
    return <p>O registo de auditoria é só para o administrador.</p>;

  const today = dateKeyOf(new Date());
  const f = parseAuditFilters(await searchParams, today);
  const supabase = await createClient();
  const [{ rows, total }, { data: staff }, { data: client }] =
    await Promise.all([
      loadAudit(f, {
        limit: AUDIT_PAGE_SIZE,
        offset: (f.page - 1) * AUDIT_PAGE_SIZE,
      }),
      supabase.from("staff_members").select("id, full_name").order("full_name"),
      f.client
        ? supabase
            .from("clients")
            .select("id, full_name")
            .eq("id", f.client)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));

  return (
    <section aria-labelledby="audit-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="audit-title" className="text-xl font-semibold">
          Registo de auditoria
        </h2>
        <p className="text-sm text-[#5b6b7a]">
          Quem abriu ou mudou fichas, marcações, pagamentos e definições, e
          quando. Mostra só o nome dos campos que mudaram, nunca o que lá está
          escrito. Nada daqui se pode apagar.
        </p>
      </div>

      <form
        action="/definicoes/auditoria"
        data-testid="audit-filters"
        className="shadow-card flex flex-wrap items-end gap-3 rounded-[22px] bg-white p-4"
      >
        {f.client ? (
          <input type="hidden" name="cliente" value={f.client} />
        ) : null}
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[#5b6b7a]">De</span>
          <input
            type="date"
            name="de"
            defaultValue={f.from}
            max={today}
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[#5b6b7a]">Até</span>
          <input
            type="date"
            name="ate"
            defaultValue={f.to}
            max={today}
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[#5b6b7a]">Pessoa</span>
          <select name="pessoa" defaultValue={f.staff ?? ""} className={FIELD}>
            <option value="">Toda a equipa</option>
            {(staff ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[#5b6b7a]">Mostrar</span>
          <select
            name="tipo"
            defaultValue={
              f.kind === "view"
                ? "consultas"
                : f.kind === "change"
                  ? "mudancas"
                  : ""
            }
            className={FIELD}
          >
            <option value="">Tudo</option>
            <option value="consultas">Só o que foi aberto</option>
            <option value="mudancas">Só o que foi mudado</option>
          </select>
        </label>
        <button type="submit" className={BUTTON}>
          Ver
        </button>
        <a
          href={`/definicoes/auditoria/exportar?${auditQuery(f, { page: 1 })}`}
          className={BUTTON}
          data-testid="audit-export"
        >
          Exportar (Excel)
        </a>
      </form>

      {f.client ? (
        <p
          data-testid="audit-client-filter"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span className="rounded-full bg-[#f1f4f8] px-3 py-1 font-semibold text-[#083050]">
            Só o cliente: {client?.full_name ?? "ficha desconhecida"}
          </span>
          <Link
            href={`/definicoes/auditoria?${auditQuery(f, { client: null, page: 1 })}`}
            className="text-[#083050] underline"
          >
            Ver todos
          </Link>
        </p>
      ) : null}

      <p className="text-sm text-[#5b6b7a]" data-testid="audit-total">
        {total === 0
          ? "Nada registado neste período."
          : `${total} ${total === 1 ? "registo" : "registos"} de ${formatDateKey(f.from)} a ${formatDateKey(f.to)}.`}
      </p>

      {rows.length > 0 ? (
        <ul
          data-testid="audit-list"
          className="shadow-card divide-y divide-[#f1eee8] rounded-[22px] bg-white"
        >
          {rows.map((r) => (
            <AuditItem key={r.id} row={r} filters={f} />
          ))}
        </ul>
      ) : null}

      {pages > 1 ? (
        <nav
          aria-label="Páginas"
          className="flex items-center justify-center gap-3 text-sm"
        >
          {f.page > 1 ? (
            <Link
              href={`/definicoes/auditoria?${auditQuery(f, { page: f.page - 1 })}`}
              className={BUTTON}
            >
              ‹ Anteriores
            </Link>
          ) : null}
          <span className="text-[#5b6b7a]">
            Página {f.page} de {pages}
          </span>
          {f.page < pages ? (
            <Link
              href={`/definicoes/auditoria?${auditQuery(f, { page: f.page + 1 })}`}
              className={BUTTON}
            >
              Seguintes ›
            </Link>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}

function AuditItem({
  row,
  filters,
}: {
  row: AuditRow;
  filters: ReturnType<typeof parseAuditFilters>;
}) {
  const columns = auditColumns(row.changed_columns);
  return (
    <li
      data-testid="audit-row"
      data-action={row.action}
      className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-4"
    >
      <span className="shrink-0 text-sm text-[#5b6b7a] tabular-nums sm:w-36">
        {formatDateTime(row.occurred_at)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm">
          <span className="font-semibold">{auditWho(row)}</span>{" "}
          <span className="text-[#5b6b7a]">
            {auditAction(row.action).toLowerCase()}
          </span>{" "}
          <span>{auditWhat(row)}</span>
          {row.client_name && row.client_id ? (
            <>
              {" · "}
              <Link
                href={`/definicoes/auditoria?${auditQuery(filters, { client: row.client_id, page: 1 })}`}
                className="text-[#083050] underline"
              >
                {row.client_name}
              </Link>
            </>
          ) : null}
        </p>
        {columns.length > 0 ? (
          <p className="text-xs text-[#5b6b7a]">Campos: {columns.join(", ")}</p>
        ) : null}
      </div>
    </li>
  );
}
