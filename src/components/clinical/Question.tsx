"use client";

import type { Answer, TemplateField } from "@/lib/clinical/types";

const input =
  "h-11 w-full rounded-xl border border-[#c3ccd5] bg-white px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";

/** Uma pergunta de um modelo (texto, sim/não, escolha…), usada na equipa e no portal. */
export function Question({
  field,
  value,
  onChange,
  uid,
}: {
  field: TemplateField;
  value: Answer | undefined;
  onChange: (v: Answer | undefined) => void;
  uid: string;
}) {
  const id = `${uid}-q-${field.id}`;
  if (field.type === "yesno")
    return (
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="font-semibold">{field.label}</legend>
        <div className="flex gap-4">
          {[
            [true, "Sim"],
            [false, "Não"],
          ].map(([v, l]) => (
            <label key={String(v)} className="flex items-center gap-2">
              <input
                type="radio"
                name={id}
                checked={value === v}
                onChange={() => onChange(v as boolean)}
              />
              {l as string}
            </label>
          ))}
        </div>
      </fieldset>
    );
  if (field.type === "choice" || field.type === "multi") {
    const multi = field.type === "multi";
    const arr = Array.isArray(value) ? value : [];
    return (
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="font-semibold">{field.label}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {field.options?.map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input
                type={multi ? "checkbox" : "radio"}
                name={id}
                checked={multi ? arr.includes(o) : value === o}
                onChange={(e) =>
                  onChange(
                    multi
                      ? e.target.checked
                        ? [...arr, o]
                        : arr.filter((x) => x !== o)
                      : o,
                  )
                }
              />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-semibold">
        {field.label}
        {field.type === "number" && field.unit ? ` (${field.unit})` : ""}
      </label>
      {field.type === "number" ? (
        <input
          id={id}
          inputMode="decimal"
          className={`${input} max-w-40`}
          value={
            typeof value === "number"
              ? String(value).replace(".", ",")
              : typeof value === "string"
                ? value
                : ""
          }
          onChange={(e) => onChange(e.target.value)}
        />
      ) : field.type === "textarea" ? (
        <textarea
          id={id}
          rows={2}
          className="rounded-xl border border-[#c3ccd5] bg-white p-3"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className={input}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
