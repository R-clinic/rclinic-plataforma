"use client";

import { useState } from "react";
import { saveStaffSite } from "@/app/(equipa)/definicoes/site/actions";
import { btnSecondary, inputCls, SaveMessage, useSave } from "./useSave";

type Member = { id: string; name: string; show: boolean; title: string };

function Row({ m }: { m: Member }) {
  const [show, setShow] = useState(m.show);
  const [title, setTitle] = useState(m.title);
  const { msg, pending, run, clear } = useSave();
  const changed = show !== m.show || title !== m.title;
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-[#e3e7ec] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-48 flex-1 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="size-5"
            checked={show}
            onChange={(e) => {
              clear();
              setShow(e.target.checked);
            }}
          />
          {m.name}
        </label>
        <input
          aria-label={`Função de ${m.name} no site`}
          placeholder="Função (ex.: Fisioterapeuta)"
          maxLength={80}
          className={`${inputCls} min-w-0 flex-1`}
          value={title}
          onChange={(e) => {
            clear();
            setTitle(e.target.value);
          }}
        />
        <button
          type="button"
          disabled={pending || !changed}
          className={btnSecondary}
          onClick={() =>
            run(() => saveStaffSite({ staffId: m.id, show, title }))
          }
        >
          Guardar
        </button>
      </div>
      <SaveMessage msg={msg} />
    </li>
  );
}

export function SiteTeamEditor({ staff }: { staff: Member[] }) {
  if (!staff.length)
    return <p className="text-muted text-sm">Sem equipa ativa.</p>;
  return (
    <ul className="flex flex-col gap-3" aria-label="Equipa no site">
      {staff.map((m) => (
        <Row key={m.id} m={m} />
      ))}
    </ul>
  );
}
