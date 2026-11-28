import type { Metadata } from "next";
import Link from "next/link";
import { SETTINGS_AREAS } from "@/lib/settings/sections";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Definições" };
export const instant = false;

/** Início das definições: tudo arrumado por áreas. */
export default async function SettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();

  return (
    <div className="flex flex-col gap-6">
      {SETTINGS_AREAS.map((area) => {
        const items = area.items.filter((i) => !i.perm || perms.has(i.perm));
        if (!items.some((i) => i.href)) return null;
        const id = `area-${area.title.toLowerCase().replace(/\W+/g, "-")}`;
        return (
          <section
            key={area.title}
            aria-labelledby={id}
            className="flex flex-col gap-3"
          >
            <h2 id={id} className="text-lg font-semibold">
              {area.title}
            </h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((i) => (
                <li key={i.label}>
                  {i.href ? (
                    <Link
                      href={i.href}
                      className="flex h-full flex-col gap-1 rounded-2xl border border-[#e3e7ec] bg-white p-4 hover:border-[#083050]"
                    >
                      <span className="font-semibold text-[#083050]">
                        {i.label}
                      </span>
                      <span className="text-muted text-sm">
                        {i.description}
                      </span>
                    </Link>
                  ) : (
                    <div
                      aria-disabled="true"
                      className="flex h-full flex-col gap-1 rounded-2xl border border-dashed border-[#d5dbe2] bg-[#f6f7f9] p-4"
                    >
                      <span className="flex flex-wrap items-center gap-2 font-semibold text-[#33475a]">
                        {i.label}
                        <span className="rounded bg-[#e3e7ec] px-1.5 py-0.5 text-xs font-semibold text-[#33475a]">
                          {i.soon}
                        </span>
                      </span>
                      <span className="text-muted text-sm">
                        {i.description}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
