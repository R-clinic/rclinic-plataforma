"use client";

import { useState } from "react";
import { saveOverrides } from "@/app/(equipa)/definicoes/equipa/actions";
import { btnPrimary, SaveMessage, useSave } from "./useSave";

type Choice = "role" | "grant" | "deny";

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
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(
      permissions.map((p) => [
        p.code,
        p.code in initial ? (initial[p.code] ? "grant" : "deny") : "role",
      ]),
    ),
  );
  const { msg, pending, run, clear } = useSave();

  const overrides = Object.fromEntries(
    Object.entries(choices)
      .filter(([, c]) => c !== "role")
      .map(([code, c]) => [code, c === "grant"]),
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted text-sm">
        Por omissão vale o perfil ({roleName}). Aqui podes dar ou tirar uma
        permissão só a esta pessoa.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="text-muted text-left">
              <th className="py-2 pr-3 font-normal">Permissão</th>
              <th className="py-2 pr-3 font-normal">Perfil</th>
              <th className="py-2 pr-3 font-normal">Para esta pessoa</th>
              <th className="py-2 font-normal">Fica</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e3e7ec]">
            {permissions.map((p) => {
              const fromRole = rolePerms.includes(p.code);
              const c = choices[p.code];
              const effective = c === "role" ? fromRole : c === "grant";
              return (
                <tr key={p.code}>
                  <td className="py-2 pr-3">{p.description}</td>
                  <td className="py-2 pr-3">{fromRole ? "Sim" : "Não"}</td>
                  <td className="py-2 pr-3">
                    <select
                      aria-label={p.description}
                      className="h-10 rounded-lg border border-[#c3ccd5] bg-white px-2"
                      value={c}
                      onChange={(e) => {
                        clear();
                        setChoices((s) => ({
                          ...s,
                          [p.code]: e.target.value as Choice,
                        }));
                      }}
                    >
                      <option value="role">Como o perfil</option>
                      <option value="grant">Dar</option>
                      <option value="deny">Tirar</option>
                    </select>
                  </td>
                  <td
                    className="py-2 font-semibold"
                    style={{ color: effective ? "#1f5139" : "#8a1c1c" }}
                  >
                    {effective ? "Sim" : "Não"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SaveMessage msg={msg} testId="perms-result" />
      <button
        type="button"
        disabled={pending}
        className={`${btnPrimary} self-start`}
        onClick={() => run(() => saveOverrides(staffId, overrides))}
      >
        Guardar permissões
      </button>
    </div>
  );
}
