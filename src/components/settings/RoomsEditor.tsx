"use client";

import { useState } from "react";
import { saveRoom } from "@/app/(equipa)/definicoes/catalog-actions";
import { RESOURCE_TYPES } from "@/lib/settings/catalog";
import type { RoomItem } from "@/lib/settings/queries";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type Draft = {
  name: string;
  type: string;
  capacity: string;
  autoAssign: boolean;
  isActive: boolean;
  sort: string;
};

const toDraft = (r: RoomItem): Draft => ({
  name: r.name,
  type: r.type,
  capacity: String(r.capacity),
  autoAssign: r.autoAssign,
  isActive: r.isActive,
  sort: String(r.sort),
});

function RoomFields({
  d,
  onChange,
  label,
}: {
  d: Draft;
  onChange: (d: Draft) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex min-w-[10rem] flex-1 flex-col gap-1">
        Nome
        <input
          className={inputCls}
          aria-label={`${label}: nome`}
          value={d.name}
          onChange={(e) => onChange({ ...d, name: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1">
        Tipo
        <select
          className={inputCls}
          aria-label={`${label}: tipo`}
          value={d.type}
          onChange={(e) => onChange({ ...d, type: e.target.value })}
        >
          {Object.entries(RESOURCE_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="flex w-28 flex-col gap-1">
        Pessoas ao mesmo tempo
        <input
          className={inputCls}
          inputMode="numeric"
          aria-label={`${label}: capacidade`}
          value={d.capacity}
          onChange={(e) => onChange({ ...d, capacity: e.target.value })}
        />
      </label>
      <label className="flex w-20 flex-col gap-1">
        Ordem
        <input
          className={inputCls}
          inputMode="numeric"
          aria-label={`${label}: ordem`}
          value={d.sort}
          onChange={(e) => onChange({ ...d, sort: e.target.value })}
        />
      </label>
      <label className="flex h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={d.autoAssign}
          aria-label={`${label}: atribuição automática`}
          onChange={(e) => onChange({ ...d, autoAssign: e.target.checked })}
        />
        Escolher automaticamente
      </label>
      <label className="flex h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={d.isActive}
          aria-label={`${label}: ativa`}
          onChange={(e) => onChange({ ...d, isActive: e.target.checked })}
        />
        Ativa
      </label>
    </div>
  );
}

function RoomRow({ room }: { room: RoomItem }) {
  const [d, setD] = useState(toDraft(room));
  const { msg, pending, run, clear } = useSave();
  const dirty = JSON.stringify(d) !== JSON.stringify(toDraft(room));
  return (
    <li
      aria-label={room.name}
      className="flex flex-col gap-2 py-3"
      style={{ opacity: room.isActive ? 1 : 0.7 }}
    >
      <RoomFields
        d={d}
        label={room.name}
        onChange={(n) => {
          clear();
          setD(n);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btnSecondary}
          disabled={pending || !dirty}
          onClick={() => run(() => saveRoom({ id: room.id, values: d }))}
        >
          Guardar {room.name}
        </button>
        {msg ? <SaveMessage msg={msg} /> : null}
      </div>
    </li>
  );
}

export function RoomsEditor({ rooms }: { rooms: RoomItem[] }) {
  const empty: Draft = {
    name: "",
    type: "treatment_room",
    capacity: "1",
    autoAssign: true,
    isActive: true,
    sort: String(Math.max(0, ...rooms.map((r) => r.sort)) + 1),
  };
  const [nd, setNd] = useState(empty);
  const { msg, pending, run } = useSave();

  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted text-sm">
        Gabinete = 1 pessoa. No ginásio, sauna e estúdios podem estar várias
        pessoas ao mesmo tempo, até à capacidade. “Escolher automaticamente”
        desligado = a sala só é usada se alguém a escolher à mão.
      </p>
      <ul className="flex flex-col divide-y divide-[#ece9e2]">
        {rooms.map((r) => (
          <RoomRow key={r.id} room={r} />
        ))}
      </ul>
      <form
        className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await saveRoom({ values: nd });
            if (r.ok) setNd({ ...empty, sort: String(Number(nd.sort) + 1) });
            return r;
          });
        }}
      >
        <span className="font-semibold">Nova sala</span>
        <RoomFields d={nd} onChange={setNd} label="Nova sala" />
        <SaveMessage msg={msg} testId="room-result" />
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimary} self-start`}
        >
          Acrescentar sala
        </button>
      </form>
    </div>
  );
}
