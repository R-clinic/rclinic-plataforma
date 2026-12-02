import type { Database } from "@/lib/supabase/database.types";
import type { AgendaView } from "./range";

export type AppointmentStatus =
  Database["public"]["Enums"]["appointment_status"];

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: "Por confirmar",
  confirmed: "Confirmada",
  arrived: "Chegou",
  completed: "Concluída",
  no_show: "Faltou",
  cancelled_on_time: "Cancelada",
  cancelled_late: "Cancelada tarde",
};

export const ACTIVE_STATUSES: AppointmentStatus[] = [
  "pending",
  "confirmed",
  "arrived",
  "completed",
  "no_show",
];

export type AgendaStaff = {
  id: string;
  name: string;
  color: string;
  tint: string;
  specs: string[];
};

export type AgendaResource = {
  id: string;
  name: string;
  capacity: number;
  autoAssign: boolean;
  sort: number;
};

export type AgendaService = {
  id: string;
  name: string;
  durationMin: number;
  priceCents: number;
  specLabel: string;
  disciplineId: string | null;
};

/** O que o formulário de marcação precisa de saber sobre o catálogo. */
export type AgendaCatalog = {
  services: AgendaService[];
  /** profissional → serviços que faz */
  staffServices: Record<string, string[]>;
  /** serviço → salas onde pode ser feito (vazio = não precisa de sala) */
  serviceRooms: Record<string, string[]>;
  /** profissional → salas preferidas, por ordem */
  roomPrefs: Record<string, string[]>;
  /** profissional → horário (1 = segunda; minutos desde a meia-noite) */
  workingHours: Record<string, WorkingInterval[]>;
  /** Descontos ativos (a validade por dia/especialidade vê-se no formulário). */
  discounts: import("@/lib/settings/discounts").Discount[];
};

export type WorkingInterval = {
  weekday: number;
  startMin: number;
  endMin: number;
};

export type AgendaAppointment = {
  id: string;
  dateKey: string;
  startMin: number;
  endMin: number;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  staffId: string;
  resourceId: string | null;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  agendaNote: string | null;
  serviceId: string;
  serviceName: string;
  specLabel: string;
  internalNote: string | null;
  allowOverlap: boolean;
  /** Marcações criadas juntas com "Repetir". */
  seriesId: string | null;
  priceCents: number | null;
  discountCents: number;
  discountId: string | null;
  source: Database["public"]["Enums"]["appointment_source"];
  createdAt: string;
  updatedAt: string;
};

export type AgendaBlock = {
  id: string;
  staffId: string | null;
  resourceId: string | null;
  dateKey: string;
  startMin: number;
  endMin: number;
  reason: string;
};

export type AgendaData = {
  view: AgendaView;
  dateKey: string;
  todayKey: string;
  days: string[];
  staff: AgendaStaff[];
  resources: AgendaResource[];
  appointments: AgendaAppointment[];
  blocks: AgendaBlock[];
  closures: { day: string; reason: string }[];
  permissions: string[];
  myStaffId: string;
  catalog: AgendaCatalog;
  /** Horas visíveis na grelha (minutos desde a meia-noite, Lisboa). */
  hours: { startMin: number; endMin: number };
};

/** Horas visíveis por omissão na grelha (Lisboa). */
export const DAY_START_MIN = 7 * 60;
export const DAY_END_MIN = 21 * 60;
