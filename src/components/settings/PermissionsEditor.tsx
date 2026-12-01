"use client";

import { useId, useState } from "react";
import { saveOverrides } from "@/app/(equipa)/definicoes/equipa/actions";
import { groupPermissions, overridesFrom } from "@/lib/settings/permissions";
import { btnPrimary, SaveMessage, useSave } from "./useSave";

/**
 * Acessos de uma pessoa, por áreas. Cada caixa mostra o que a pessoa fica a ter;
 * o que difere do nível de acesso fica marcado e é gravado como exceção.
 */
export function PermissionsEditor({
  staffId,
  roleName,
  permissions,
  rolePerms,
  initial,
}: {
  staffId: string;
  roleName: string;
  permissions: { code: string; description: string }[];
  rolePerms: string[];
  initial: Record<string, boolean>;
}) {
  const uid = useId();
  const fromRole = (code: string) => rolePerms.includes(code);
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      permissions.map((p) => [p.code, initial[p.code] ?? fromRole(p.code)]),
    ),
  );
  const { msg, pending, run, clear } = useSave();
  const groups = groupPermissions(permissions);
  const overrides = overridesFrom(on, rolePerms);
  const changed = Object.keys(overrides).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted text-sm">
        Por omissão, a pessoa tem o que o nível de acesso{" "}
        <strong className="text-[#33475a]">{roleName}</strong> dá. Aqui podes
        ligar ou desligar acessos só para ela; o que fica diferente do nível
        aparece marcado.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <fieldset
            key={g.title}
            className="flex flex-col gap-1 rounded-xl border border-[#ece9e2] p-3"
          >
            <legend className="px-1 text-sm font-semibold">{g.title}</legend>
            {g.items.map((p) => {
              const id = `${uid}perm-${p.code}`;
              const differs = on[p.code] !== fromRole(p.code);
              return (
                <div key={p.code} className="flex items-start gap-2 py-1">
                  <input
                    id={id}
                    type="checkbox"
                    className="mt-1 size-4"
                    checked={on[p.code] ?? false}
                    onChange={(e) => {
                      clear();
                      setOn((s) => ({ ...s, [p.code]: e.target.checked }));
                    }}
                  />
                  <label htmlFor={id} className="text-sm">
                    {p.label}
                    {differs ? (
                      <span className="ml-2 rounded bg-[#fff4d6] px-1.5 py-0.5 text-xs font-semibold text-[#6b4a00]">
                        {on[p.code]
                          ? "dado só a esta pessoa"
                          : "tirado só a esta pessoa"}
                      </span>
                    ) : null}
                  </label>
                </div>
              );
            })}
          </fieldset>
        ))}
      </div>
      <SaveMessage msg={msg} testId="perms-result" />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          className={btnPrimary}
          onClick={() => run(() => saveOverrides(staffId, overrides))}
        >
          Guardar permissões
        </button>
        {changed ? (
          <button
            type="button"
            disabled={pending}
            className="h-11 rounded-xl border-0 bg-[#f6f5f1] px-4 font-semibold shadow-[inset_0_0_0_1px_#e6e2d9]"
            onClick={() => {
              clear();
              setOn(
                Object.fromEntries(
                  permissions.map((p) => [p.code, fromRole(p.code)]),
                ),
              );
            }}
          >
            Repor como o nível ({changed})
          </button>
        ) : null}
      </div>
    </div>
  );
}
