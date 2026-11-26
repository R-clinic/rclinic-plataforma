export type PortalSettingsInput = {
  isOpen: boolean;
  cancelCutoffHours: string;
  minLeadHours: string;
  maxDaysAhead: string;
  maxFutureBookings: string;
};

export type PortalSettingsRow = {
  is_open: boolean;
  cancel_cutoff_hours: number;
  min_lead_minutes: number;
  max_days_ahead: number;
  max_future_bookings: number;
};

const int = (s: string) =>
  /^\d{1,4}$/.test(s.trim()) ? Number(s.trim()) : NaN;

/** Regras do portal (limites iguais aos da base de dados). */
export function parsePortalSettings(
  input: PortalSettingsInput,
): { ok: true; row: PortalSettingsRow } | { ok: false; message: string } {
  const cutoff = int(input.cancelCutoffHours);
  if (!(cutoff >= 0 && cutoff <= 168))
    return { ok: false, message: "Cancelar/mudar: entre 0 e 168 horas antes." };
  const lead = int(input.minLeadHours);
  if (!(lead >= 0 && lead <= 168))
    return { ok: false, message: "Antecedência mínima: entre 0 e 168 horas." };
  const days = int(input.maxDaysAhead);
  if (!(days >= 1 && days <= 365))
    return { ok: false, message: "Marcar até: entre 1 e 365 dias." };
  const max = int(input.maxFutureBookings);
  if (!(max >= 1 && max <= 100))
    return {
      ok: false,
      message: "Marcações futuras por cliente: entre 1 e 100.",
    };
  return {
    ok: true,
    row: {
      is_open: input.isOpen,
      cancel_cutoff_hours: cutoff,
      min_lead_minutes: lead * 60,
      max_days_ahead: days,
      max_future_bookings: max,
    },
  };
}
