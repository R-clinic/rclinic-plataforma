const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "2026-12-02" → "02/12/2026" (servidor e navegador). */
export const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
