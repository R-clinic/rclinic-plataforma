"use client";

import { useState } from "react";
import { saveServicesRooms } from "@/app/(equipa)/definicoes/equipa/actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

export function ServicesRoomsEditor({
  staffId,
  services,
  rooms,
  initialServices,
  initialRooms,
}: {
  staffId: string;
  services: { id: string; name: string; discipline: string }[];
  rooms: { id: string; name: string }[];
  initialServices: string[];
  initialRooms: string[];
}) {
  const [mine, setMine] = useState(new Set(initialServices));
  const [prefs, setPrefs] = useState(initialRooms);
  const [adding, setAdding] = useState("");
  const { msg, pending, run, clear } = useSave();
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const groups = [...new Set(services.map((s) => s.discipline))];

  const move = (i: number, d: -1 | 1) => {
    clear();
    setPrefs((p) => {
      const n = [...p];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div
        role="group"
        aria-label="Serviços que faz"
        className="flex flex-col gap-3"
      >
        <p className="mb-1 text-sm font-semibold">Serviços que faz</p>
        {services.length === 0 ? (
          <p className="text-muted text-sm">
            Ainda não há serviços. Cria-os em Definições → Serviços.
          </p>
        ) : null}
        {groups.map((g) => (
          <div key={g} className="flex flex-col gap-1.5">
            <span className="text-muted text-xs uppercase">{g}</span>
            <div className="flex flex-wrap gap-2">
              {services
                .filter((s) => s.discipline === g)
                .map((s) => (
                  <label
                    key={s.id}
                    className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${mine.has(s.id) ? "border-[#083050] bg-[#eaf0f6]" : "border-[#d5dbe2] bg-white"}`}
                  >
                    <input
                      type="checkbox"
                      checked={mine.has(s.id)}
                      onChange={(e) => {
                        clear();
                        const n = new Set(mine);
                        if (e.target.checked) n.add(s.id);
                        else n.delete(s.id);
                        setMine(n);
                      }}
                    />
                    {s.name}
                  </label>
                ))}
            </div>
          </div>
        ))}
      </div>

      <div
        role="group"
        aria-label="Salas preferidas (por ordem)"
        className="flex flex-col gap-2"
      >
        <p className="mb-1 text-sm font-semibold">
          Salas preferidas (por ordem)
        </p>
        <p className="text-muted text-sm">
          A 1.ª é o gabinete fixo; se estiver ocupada, a agenda sugere a
          seguinte. A receção pode sempre trocar.
        </p>
        <ol aria-label="Salas preferidas" className="flex flex-col gap-1.5">
          {prefs.map((r, i) => (
            <li
              key={r}
              className="flex items-center gap-2 rounded-xl border border-[#ece9e2] px-3 py-1.5 text-sm"
            >
              <span className="w-6 font-semibold">{i + 1}.</span>
              <span className="flex-1">{roomName.get(r) ?? "—"}</span>
              <button
                type="button"
                className={btnSecondary}
                disabled={i === 0}
                aria-label={`Subir ${roomName.get(r)}`}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={i === prefs.length - 1}
                aria-label={`Descer ${roomName.get(r)}`}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Tirar ${roomName.get(r)}`}
                onClick={() => {
                  clear();
                  setPrefs((p) => p.filter((x) => x !== r));
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Sala a acrescentar"
            className={inputCls}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
          >
            <option value="">Escolher sala…</option>
            {rooms
              .filter((r) => !prefs.includes(r.id))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
          <button
            type="button"
            className={btnSecondary}
            disabled={!adding}
            onClick={() => {
              clear();
              setPrefs((p) => [...p, adding]);
              setAdding("");
            }}
          >
            Acrescentar
          </button>
        </div>
      </div>

      <SaveMessage msg={msg} testId="services-result" />
      <button
        type="button"
        disabled={pending}
        className={`${btnPrimary} self-start`}
        onClick={() => run(() => saveServicesRooms(staffId, [...mine], prefs))}
      >
        Guardar serviços e salas
      </button>
    </div>
  );
}
