"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveStaffQuick } from "@/app/(equipa)/definicoes/equipa/actions";
import type { RoleOption, StaffListItem } from "@/lib/settings/queries";

type Row = {
  roleId: string;
  hasAgenda: boolean;
  onlineBooking: boolean;
  agendaSort: number;
};

/**
 * Lista da equipa como no Zappy: nível de acesso, agenda própria, marcações
 * online e ordem na agenda mudam-se aqui mesmo e gravam logo.
 */
export function TeamTable({
  staff,
  roles,
}: {
  staff: StaffListItem[];
  roles: RoleOption[];
}) {
  return (
    <div className="shadow-card overflow-x-auto rounded-2xl bg-white">
      <table
        aria-label="Membros da equipa"
        className="w-full min-w-[46rem] text-sm"
      >
        <thead>
          <tr className="border-b border-[#ece9e2] text-left text-[#33475a]">
            <th className="px-4 py-3 font-semibold">Colaborador</th>
            <th className="px-2 py-3 font-semibold">Nível de acesso</th>
            <th className="px-2 py-3 text-center font-semibold">
              Agenda própria
            </th>
            <th className="px-2 py-3 text-center font-semibold">
              Marcações online
            </th>
            <th className="px-2 py-3 text-center font-semibold">Ordem</th>
            <th className="px-4 py-3 font-semibold">Conta</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#ece9e2]">
          {staff.map((s) => (
            <TeamRow key={s.id} s={s} roles={roles} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeamRow({ s, roles }: { s: StaffListItem; roles: RoleOption[] }) {
  const [row, setRow] = useState<Row>({
    roleId: s.roleId,
    hasAgenda: s.hasAgenda,
    onlineBooking: s.onlineBooking,
    agendaSort: s.agendaSort,
  });
  const [sortText, setSortText] = useState(String(s.agendaSort));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const name = s.displayName;

  function save(next: Row) {
    const prev = row;
    setRow(next);
    setMsg(null);
    start(async () => {
      const r = await saveStaffQuick(s.id, next);
      setMsg({ ok: r.ok, text: r.message });
      if (!r.ok) {
        setRow(prev);
        setSortText(String(prev.agendaSort));
      }
    });
  }

  return (
    <tr style={{ opacity: s.isActive ? 1 : 0.6 }}>
      <td className="px-4 py-2">
        <Link
          href={`/definicoes/equipa/${s.id}`}
          className="flex items-center gap-3 hover:underline"
        >
          <span
            aria-hidden="true"
            className="size-3 flex-none rounded-full"
            style={{ background: s.color }}
          />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{name}</span>
            <span className="text-muted block truncate text-xs">
              {s.email}
              {s.disciplines.length ? ` · ${s.disciplines.join(", ")}` : ""}
            </span>
          </span>
        </Link>
        {s.gaps.length ? (
          <Link
            href={`/definicoes/equipa/${s.id}`}
            data-testid="team-gaps"
            className="mt-1 block text-xs font-semibold text-[#8a4b00] underline"
          >
            Não se pode marcar: falta {joinPt(s.gaps)}
          </Link>
        ) : null}
        {msg ? (
          <span
            role={msg.ok ? "status" : "alert"}
            data-testid="team-row-result"
            className={`mt-1 block text-xs ${msg.ok ? "text-[#1f5139]" : "text-[#8a1c1c]"}`}
          >
            {msg.text}
          </span>
        ) : null}
      </td>
      <td className="px-2 py-2">
        <select
          aria-label={`Nível de acesso de ${name}`}
          className="h-10 max-w-[16rem] rounded-[10px] border-0 bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={row.roleId}
          disabled={pending}
          onChange={(e) => save({ ...row, roleId: e.target.value })}
        >
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </td>
      <td className="px-2 py-2 text-center">
        <input
          type="checkbox"
          className="size-5"
          aria-label={`Agenda própria de ${name}`}
          checked={row.hasAgenda}
          disabled={pending}
          onChange={(e) =>
            save({
              ...row,
              hasAgenda: e.target.checked,
              onlineBooking: e.target.checked && row.onlineBooking,
            })
          }
        />
      </td>
      <td className="px-2 py-2 text-center">
        <input
          type="checkbox"
          className="size-5"
          aria-label={`Marcações online de ${name}`}
          checked={row.hasAgenda && row.onlineBooking}
          disabled={pending || !row.hasAgenda}
          onChange={(e) => save({ ...row, onlineBooking: e.target.checked })}
        />
      </td>
      <td className="px-2 py-2 text-center">
        <input
          aria-label={`Ordem na agenda de ${name}`}
          inputMode="numeric"
          className="h-10 w-16 rounded-[10px] border-0 bg-[#f6f5f1] px-2 text-center shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={sortText}
          disabled={pending}
          onChange={(e) =>
            setSortText(e.target.value.replace(/\D/g, "").slice(0, 3))
          }
          onBlur={() => {
            const n = Number(sortText || "0");
            if (n !== row.agendaSort) save({ ...row, agendaSort: n });
            else setSortText(String(row.agendaSort));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </td>
      <td className="text-muted px-4 py-2">
        {!s.isActive ? "Desativado" : s.hasAccount ? "Com conta" : "Sem conta"}
      </td>
    </tr>
  );
}

/** "a, b e c" */
function joinPt(items: string[]) {
  return items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}
