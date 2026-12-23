export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      agenda_blocks: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          note: string | null;
          period: unknown;
          series_id: string | null;
          staff_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          period: unknown;
          series_id?: string | null;
          staff_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          period?: unknown;
          series_id?: string | null;
          staff_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agenda_blocks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agenda_blocks_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      app_errors: {
        Row: {
          day: string;
          digest: string | null;
          error_name: string | null;
          fingerprint: string;
          first_at: string;
          hits: number;
          id: string;
          last_at: string;
          message: string | null;
          route: string;
          seen_at: string | null;
          seen_by: string | null;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          day?: string;
          digest?: string | null;
          error_name?: string | null;
          fingerprint: string;
          first_at?: string;
          hits?: number;
          id?: string;
          last_at?: string;
          message?: string | null;
          route: string;
          seen_at?: string | null;
          seen_by?: string | null;
          source: string;
        };
        Update: {
          day?: string;
          digest?: string | null;
          error_name?: string | null;
          fingerprint?: string;
          first_at?: string;
          hits?: number;
          id?: string;
          last_at?: string;
          message?: string | null;
          route?: string;
          seen_at?: string | null;
          seen_by?: string | null;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "app_errors_seen_by_fkey";
            columns: ["seen_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      appointments: {
        Row: {
          allow_outside_hours: boolean;
          allow_overlap: boolean;
          cancel_reason: string | null;
          cancelled_at: string | null;
          client_confirmed_at: string | null;
          client_id: string;
          client_pack_id: string | null;
          created_at: string;
          created_by: string | null;
          discount_cents: number;
          discount_id: string | null;
          ends_at: string;
          id: string;
          internal_note: string | null;
          payment_hold_until: string | null;
          price_cents: number | null;
          rescheduled_from_id: string | null;
          resource_id: string | null;
          series_id: string | null;
          service_id: string;
          source: Database["public"]["Enums"]["appointment_source"];
          staff_id: string;
          standby_at: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_outside_hours?: boolean;
          allow_overlap?: boolean;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          client_confirmed_at?: string | null;
          client_id: string;
          client_pack_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          discount_cents?: number;
          discount_id?: string | null;
          ends_at: string;
          id?: string;
          internal_note?: string | null;
          payment_hold_until?: string | null;
          price_cents?: number | null;
          rescheduled_from_id?: string | null;
          resource_id?: string | null;
          series_id?: string | null;
          service_id: string;
          source?: Database["public"]["Enums"]["appointment_source"];
          staff_id: string;
          standby_at?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
        };
        Update: {
          allow_outside_hours?: boolean;
          allow_overlap?: boolean;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          client_confirmed_at?: string | null;
          client_id?: string;
          client_pack_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          discount_cents?: number;
          discount_id?: string | null;
          ends_at?: string;
          id?: string;
          internal_note?: string | null;
          payment_hold_until?: string | null;
          price_cents?: number | null;
          rescheduled_from_id?: string | null;
          resource_id?: string | null;
          series_id?: string | null;
          service_id?: string;
          source?: Database["public"]["Enums"]["appointment_source"];
          staff_id?: string;
          standby_at?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_client_pack_id_fkey";
            columns: ["client_pack_id"];
            isOneToOne: false;
            referencedRelation: "client_packs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_discount_id_fkey";
            columns: ["discount_id"];
            isOneToOne: false;
            referencedRelation: "discounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_rescheduled_from_id_fkey";
            columns: ["rescheduled_from_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_waitlist: {
        Row: {
          appointment_id: string | null;
          client_id: string;
          close_reason: string | null;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          discipline_id: string | null;
          id: string;
          note: string | null;
          remind_on: string | null;
          service_id: string | null;
          staff_ids: string[];
          status: Database["public"]["Enums"]["booking_waitlist_status"];
          updated_at: string;
          urgency: Database["public"]["Enums"]["waitlist_urgency"];
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          client_id: string;
          close_reason?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          discipline_id?: string | null;
          id?: string;
          note?: string | null;
          remind_on?: string | null;
          service_id?: string | null;
          staff_ids?: string[];
          status?: Database["public"]["Enums"]["booking_waitlist_status"];
          updated_at?: string;
          urgency?: Database["public"]["Enums"]["waitlist_urgency"];
        };
        Update: {
          appointment_id?: string | null;
          client_id?: string;
          close_reason?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          discipline_id?: string | null;
          id?: string;
          note?: string | null;
          remind_on?: string | null;
          service_id?: string | null;
          staff_ids?: string[];
          status?: Database["public"]["Enums"]["booking_waitlist_status"];
          updated_at?: string;
          urgency?: Database["public"]["Enums"]["waitlist_urgency"];
        };
        Relationships: [
          {
            foreignKeyName: "booking_waitlist_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_waitlist_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_waitlist_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_waitlist_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_waitlist_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_waitlist_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_waitlist_settings: {
        Row: {
          id: boolean;
          low_days: number | null;
          normal_days: number;
          updated_at: string;
          urgent_days: number;
          very_urgent_days: number;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          low_days?: number | null;
          normal_days?: number;
          updated_at?: string;
          urgent_days?: number;
          very_urgent_days?: number;
        };
        Update: {
          id?: boolean;
          low_days?: number | null;
          normal_days?: number;
          updated_at?: string;
          urgent_days?: number;
          very_urgent_days?: number;
        };
        Relationships: [];
      };
      callback_requests: {
        Row: {
          attempts: number;
          closed_at: string | null;
          closed_by: string | null;
          consent_at: string;
          created_at: string;
          discipline_id: string | null;
          erased_at: string | null;
          id: string;
          name: string | null;
          outcome: string | null;
          phone_e164: string | null;
          preferred: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          closed_at?: string | null;
          closed_by?: string | null;
          consent_at: string;
          created_at?: string;
          discipline_id?: string | null;
          erased_at?: string | null;
          id?: string;
          name?: string | null;
          outcome?: string | null;
          phone_e164?: string | null;
          preferred?: string;
          status?: string;
        };
        Update: {
          attempts?: number;
          closed_at?: string | null;
          closed_by?: string | null;
          consent_at?: string;
          created_at?: string;
          discipline_id?: string | null;
          erased_at?: string | null;
          id?: string;
          name?: string | null;
          outcome?: string | null;
          phone_e164?: string | null;
          preferred?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "callback_requests_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "callback_requests_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: {
          audience: Database["public"]["Enums"]["campaign_audience"];
          body: string;
          channel: Database["public"]["Enums"]["message_channel"];
          created_at: string;
          created_by: string | null;
          id: string;
          months: number;
          name: string;
          recipients: number | null;
          sent_at: string | null;
          sent_by: string | null;
          status: Database["public"]["Enums"]["campaign_status"];
          subject: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          audience?: Database["public"]["Enums"]["campaign_audience"];
          body: string;
          channel: Database["public"]["Enums"]["message_channel"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          months?: number;
          name: string;
          recipients?: number | null;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database["public"]["Enums"]["campaign_status"];
          subject?: string | null;
          updated_at?: string;
        };
        Update: {
          audience?: Database["public"]["Enums"]["campaign_audience"];
          body?: string;
          channel?: Database["public"]["Enums"]["message_channel"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          months?: number;
          name?: string;
          recipients?: number | null;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database["public"]["Enums"]["campaign_status"];
          subject?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "campaigns_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      cash_closings: {
        Row: {
          cash_in_cents: number;
          counted_cents: number;
          created_at: string;
          created_by: string | null;
          day: string;
          difference_cents: number;
          id: string;
          kept_cents: number;
          opening_cents: number;
          reason: string | null;
          totals: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          cash_in_cents: number;
          counted_cents: number;
          created_at?: string;
          created_by?: string | null;
          day: string;
          difference_cents: number;
          id?: string;
          kept_cents: number;
          opening_cents: number;
          reason?: string | null;
          totals?: NonNullable<Json>;
        };
        Update: {
          cash_in_cents?: number;
          counted_cents?: number;
          created_at?: string;
          created_by?: string | null;
          day?: string;
          difference_cents?: number;
          id?: string;
          kept_cents?: number;
          opening_cents?: number;
          reason?: string | null;
          totals?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "cash_closings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      class_enrollments: {
        Row: {
          cancelled_at: string | null;
          client_confirmed_at: string | null;
          client_id: string;
          created_at: string;
          created_by: string | null;
          credit_grant_id: number | null;
          id: string;
          kind: Database["public"]["Enums"]["enrollment_kind"];
          membership_id: string | null;
          session_id: string;
          source: Database["public"]["Enums"]["appointment_source"];
          status: Database["public"]["Enums"]["enrollment_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          client_confirmed_at?: string | null;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          credit_grant_id?: number | null;
          id?: string;
          kind: Database["public"]["Enums"]["enrollment_kind"];
          membership_id?: string | null;
          session_id: string;
          source?: Database["public"]["Enums"]["appointment_source"];
          status?: Database["public"]["Enums"]["enrollment_status"];
          updated_at?: string;
        };
        Update: {
          cancelled_at?: string | null;
          client_confirmed_at?: string | null;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          credit_grant_id?: number | null;
          id?: string;
          kind?: Database["public"]["Enums"]["enrollment_kind"];
          membership_id?: string | null;
          session_id?: string;
          source?: Database["public"]["Enums"]["appointment_source"];
          status?: Database["public"]["Enums"]["enrollment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_enrollments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_enrollments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_enrollments_credit_fk";
            columns: ["credit_grant_id"];
            isOneToOne: false;
            referencedRelation: "credit_ledger";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_enrollments_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "class_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_enrollments_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      class_memberships: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          ends_on: string | null;
          id: string;
          starts_on: string;
          template_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          starts_on: string;
          template_id: string;
          updated_at?: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          starts_on?: string;
          template_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_memberships_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_memberships_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_memberships_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "class_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      class_sessions: {
        Row: {
          bookings_open_at: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          capacity: number;
          created_at: string;
          ends_at: string;
          id: string;
          resource_id: string;
          service_id: string;
          staff_id: string;
          starts_at: string;
          status: Database["public"]["Enums"]["class_session_status"];
          template_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bookings_open_at?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          capacity: number;
          created_at?: string;
          ends_at: string;
          id?: string;
          resource_id: string;
          service_id: string;
          staff_id: string;
          starts_at: string;
          status?: Database["public"]["Enums"]["class_session_status"];
          template_id?: string | null;
          updated_at?: string;
        };
        Update: {
          bookings_open_at?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          capacity?: number;
          created_at?: string;
          ends_at?: string;
          id?: string;
          resource_id?: string;
          service_id?: string;
          staff_id?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["class_session_status"];
          template_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_sessions_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_sessions_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_sessions_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_sessions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "class_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      class_templates: {
        Row: {
          capacity: number;
          created_at: string;
          duration_min: number;
          ends_on: string | null;
          id: string;
          is_active: boolean;
          name: string;
          opens_days_before: number | null;
          resource_id: string;
          service_id: string;
          staff_id: string;
          start_time: string;
          starts_on: string;
          updated_at: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          capacity: number;
          created_at?: string;
          duration_min: number;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          opens_days_before?: number | null;
          resource_id: string;
          service_id: string;
          staff_id: string;
          start_time: string;
          starts_on?: string;
          updated_at?: string;
          weekday: number;
        };
        Update: {
          capacity?: number;
          created_at?: string;
          duration_min?: number;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          opens_days_before?: number | null;
          resource_id?: string;
          service_id?: string;
          staff_id?: string;
          start_time?: string;
          starts_on?: string;
          updated_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "class_templates_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_templates_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_templates_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      client_consents: {
        Row: {
          client_id: string;
          created_at: string;
          granted: boolean;
          id: number;
          note: string | null;
          purpose: Database["public"]["Enums"]["consent_purpose"];
          recorded_by: string | null;
          source: Database["public"]["Enums"]["consent_source"];
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          granted: boolean;
          id?: never;
          note?: string | null;
          purpose: Database["public"]["Enums"]["consent_purpose"];
          recorded_by?: string | null;
          source: Database["public"]["Enums"]["consent_source"];
        };
        Update: {
          client_id?: string;
          created_at?: string;
          granted?: boolean;
          id?: never;
          note?: string | null;
          purpose?: Database["public"]["Enums"]["consent_purpose"];
          recorded_by?: string | null;
          source?: Database["public"]["Enums"]["consent_source"];
        };
        Relationships: [
          {
            foreignKeyName: "client_consents_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_consents_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      client_credentials: {
        Row: {
          client_id: string;
          client_insurance_id: string;
          codes: string[];
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          issued_on: string | null;
          number: string | null;
          sessions: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          client_insurance_id: string;
          codes: string[];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          issued_on?: string | null;
          number?: string | null;
          sessions?: number | null;
          updated_at?: string;
        };
        Update: {
          client_id?: string;
          client_insurance_id?: string;
          codes?: string[];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          issued_on?: string | null;
          number?: string | null;
          sessions?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_credentials_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_credentials_client_insurance_id_fkey";
            columns: ["client_insurance_id"];
            isOneToOne: false;
            referencedRelation: "client_insurances";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_credentials_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      client_imports: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          source: string;
          total_rows: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          source?: string;
          total_rows: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          source?: string;
          total_rows?: number;
        };
        Relationships: [
          {
            foreignKeyName: "client_imports_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      client_insurances: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          insurer_id: string;
          is_active: boolean;
          member_number: string | null;
          updated_at: string;
          valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          insurer_id: string;
          is_active?: boolean;
          member_number?: string | null;
          updated_at?: string;
          valid_until?: string | null;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          insurer_id?: string;
          is_active?: boolean;
          member_number?: string | null;
          updated_at?: string;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "client_insurances_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_insurances_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_insurances_insurer_id_fkey";
            columns: ["insurer_id"];
            isOneToOne: false;
            referencedRelation: "insurers";
            referencedColumns: ["id"];
          },
        ];
      };
      client_merges: {
        Row: {
          filled: string[];
          id: string;
          kept_client_id: string;
          merged_at: string;
          merged_by: string | null;
          merged_client_id: string;
          moved: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          filled?: string[];
          id?: string;
          kept_client_id: string;
          merged_at?: string;
          merged_by?: string | null;
          merged_client_id: string;
          moved?: NonNullable<Json>;
        };
        Update: {
          filled?: string[];
          id?: string;
          kept_client_id?: string;
          merged_at?: string;
          merged_by?: string | null;
          merged_client_id?: string;
          moved?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "client_merges_kept_client_id_fkey";
            columns: ["kept_client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_merges_merged_by_fkey";
            columns: ["merged_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_merges_merged_client_id_fkey";
            columns: ["merged_client_id"];
            isOneToOne: true;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      client_pack_changes: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          new_expires: string | null;
          old_expires: string | null;
          pack_id: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          new_expires?: string | null;
          old_expires?: string | null;
          pack_id: string;
          reason: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          new_expires?: string | null;
          old_expires?: string | null;
          pack_id?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_pack_changes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_pack_changes_pack_id_fkey";
            columns: ["pack_id"];
            isOneToOne: false;
            referencedRelation: "client_packs";
            referencedColumns: ["id"];
          },
        ];
      };
      client_packs: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          client_id: string;
          created_at: string;
          created_by: string | null;
          expires_on: string | null;
          id: string;
          name: string;
          pack_type_id: string;
          price_cents: number;
          sessions_total: number;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          expires_on?: string | null;
          id?: string;
          name: string;
          pack_type_id: string;
          price_cents: number;
          sessions_total: number;
          starts_on?: string;
        };
        Update: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          expires_on?: string | null;
          id?: string;
          name?: string;
          pack_type_id?: string;
          price_cents?: number;
          sessions_total?: number;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_packs_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_packs_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_packs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_packs_pack_type_id_fkey";
            columns: ["pack_type_id"];
            isOneToOne: false;
            referencedRelation: "pack_types";
            referencedColumns: ["id"];
          },
        ];
      };
      clients: {
        Row: {
          agenda_note: string | null;
          billing_address: string | null;
          billing_name: string | null;
          birth_date: string | null;
          city: string | null;
          created_at: string;
          discount_id: string | null;
          email: string | null;
          full_name: string;
          id: string;
          import_id: string | null;
          is_active: boolean;
          legacy_last_visit: string | null;
          legacy_ref: string | null;
          merged_at: string | null;
          merged_into: string | null;
          nif: string | null;
          phone_alt_e164: string | null;
          phone_e164: string | null;
          postal_code: string | null;
          preferred_staff_id: string | null;
          profession: string | null;
          sex: string | null;
          source: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          agenda_note?: string | null;
          billing_address?: string | null;
          billing_name?: string | null;
          birth_date?: string | null;
          city?: string | null;
          created_at?: string;
          discount_id?: string | null;
          email?: string | null;
          full_name: string;
          id?: string;
          import_id?: string | null;
          is_active?: boolean;
          legacy_last_visit?: string | null;
          legacy_ref?: string | null;
          merged_at?: string | null;
          merged_into?: string | null;
          nif?: string | null;
          phone_alt_e164?: string | null;
          phone_e164?: string | null;
          postal_code?: string | null;
          preferred_staff_id?: string | null;
          profession?: string | null;
          sex?: string | null;
          source?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          agenda_note?: string | null;
          billing_address?: string | null;
          billing_name?: string | null;
          birth_date?: string | null;
          city?: string | null;
          created_at?: string;
          discount_id?: string | null;
          email?: string | null;
          full_name?: string;
          id?: string;
          import_id?: string | null;
          is_active?: boolean;
          legacy_last_visit?: string | null;
          legacy_ref?: string | null;
          merged_at?: string | null;
          merged_into?: string | null;
          nif?: string | null;
          phone_alt_e164?: string | null;
          phone_e164?: string | null;
          postal_code?: string | null;
          preferred_staff_id?: string | null;
          profession?: string | null;
          sex?: string | null;
          source?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "clients_discount_id_fkey";
            columns: ["discount_id"];
            isOneToOne: false;
            referencedRelation: "discounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clients_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "client_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clients_merged_into_fkey";
            columns: ["merged_into"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clients_preferred_staff_id_fkey";
            columns: ["preferred_staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_closures: {
        Row: {
          day: string;
          holiday: boolean;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          holiday?: boolean;
          reason: string;
        };
        Update: {
          day?: string;
          holiday?: boolean;
          reason?: string;
        };
        Relationships: [];
      };
      clinical_templates: {
        Row: {
          created_at: string;
          discipline_id: string;
          fields: NonNullable<Json>;
          for_portal: boolean;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["clinical_entry_kind"];
          name: string;
          sort: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          discipline_id: string;
          fields?: NonNullable<Json>;
          for_portal?: boolean;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["clinical_entry_kind"];
          name: string;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          discipline_id?: string;
          fields?: NonNullable<Json>;
          for_portal?: boolean;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["clinical_entry_kind"];
          name?: string;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinical_templates_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      closure_settings: {
        Row: {
          auto_national_holidays: boolean;
          id: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          auto_national_holidays?: boolean;
          id?: boolean;
          updated_at?: string;
        };
        Update: {
          auto_national_holidays?: boolean;
          id?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      consent_templates: {
        Row: {
          body: string;
          created_at: string;
          discipline_id: string | null;
          id: string;
          is_active: boolean;
          name: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          body?: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "consent_templates_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      credit_ledger: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          enrollment_id: string | null;
          entry: string;
          expires_at: string | null;
          grant_id: number | null;
          id: number;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          enrollment_id?: string | null;
          entry: string;
          expires_at?: string | null;
          grant_id?: number | null;
          id?: never;
          note?: string | null;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          enrollment_id?: string | null;
          entry?: string;
          expires_at?: string | null;
          grant_id?: number | null;
          id?: never;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "credit_ledger_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "credit_ledger_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "credit_ledger_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: false;
            referencedRelation: "class_enrollments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "credit_ledger_grant_id_fkey";
            columns: ["grant_id"];
            isOneToOne: false;
            referencedRelation: "credit_ledger";
            referencedColumns: ["id"];
          },
        ];
      };
      disciplines: {
        Row: {
          clinical_restricted: boolean;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          short_label: string;
          site_approach: string | null;
          site_for_whom: string | null;
          site_slug: string | null;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          clinical_restricted?: boolean;
          description?: string | null;
          id: string;
          is_active?: boolean;
          name: string;
          short_label: string;
          site_approach?: string | null;
          site_for_whom?: string | null;
          site_slug?: string | null;
          sort?: number;
        };
        Update: {
          clinical_restricted?: boolean;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          short_label?: string;
          site_approach?: string | null;
          site_for_whom?: string | null;
          site_slug?: string | null;
          sort?: number;
        };
        Relationships: [];
      };
      discounts: {
        Row: {
          amount_cents: number | null;
          created_at: string;
          discipline_id: string | null;
          ends_on: string | null;
          id: string;
          is_active: boolean;
          name: string;
          percent: number | null;
          sort: number;
          starts_on: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents?: number | null;
          created_at?: string;
          discipline_id?: string | null;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          percent?: number | null;
          sort?: number;
          starts_on?: string | null;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number | null;
          created_at?: string;
          discipline_id?: string | null;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          percent?: number | null;
          sort?: number;
          starts_on?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "discounts_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      document_emails: {
        Row: {
          appointment_id: string | null;
          client_id: string;
          companion: boolean;
          created_at: string;
          created_by: string;
          document_id: string | null;
          error: string | null;
          id: string;
          kind: string;
          presence_from: string | null;
          presence_to: string | null;
          sent_at: string | null;
          status: string;
          with_specialty: boolean;
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          client_id: string;
          companion?: boolean;
          created_at?: string;
          created_by: string;
          document_id?: string | null;
          error?: string | null;
          id?: string;
          kind: string;
          presence_from?: string | null;
          presence_to?: string | null;
          sent_at?: string | null;
          status?: string;
          with_specialty?: boolean;
        };
        Update: {
          appointment_id?: string | null;
          client_id?: string;
          companion?: boolean;
          created_at?: string;
          created_by?: string;
          document_id?: string | null;
          error?: string | null;
          id?: string;
          kind?: string;
          presence_from?: string | null;
          presence_to?: string | null;
          sent_at?: string | null;
          status?: string;
          with_specialty?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "document_emails_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "document_emails_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "document_emails_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      exercises: {
        Row: {
          created_at: string;
          created_by: string | null;
          discipline_id: string | null;
          id: string;
          instructions: string | null;
          is_active: boolean;
          name: string;
          updated_at: string;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          discipline_id?: string | null;
          id?: string;
          instructions?: string | null;
          is_active?: boolean;
          name: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          discipline_id?: string | null;
          id?: string;
          instructions?: string | null;
          is_active?: boolean;
          name?: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exercises_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exercises_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_imports: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          months: string[];
          replaced: number;
          rows_count: number;
          total_cents: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          months: string[];
          replaced?: number;
          rows_count: number;
          total_cents: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          months?: string[];
          replaced?: number;
          rows_count?: number;
          total_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "expense_imports_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_recurring: {
        Row: {
          amount_cents: number;
          category: string;
          created_at: string;
          created_by: string | null;
          day: number;
          description: string;
          ends_on: string | null;
          id: string;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          category: string;
          created_at?: string;
          created_by?: string | null;
          day?: number;
          description: string;
          ends_on?: string | null;
          id?: string;
          starts_on: string;
        };
        Update: {
          amount_cents?: number;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          day?: number;
          description?: string;
          ends_on?: string | null;
          id?: string;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_recurring_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount_cents: number;
          category: string;
          created_at: string;
          created_by: string | null;
          description: string;
          expense_date: string;
          id: string;
          import_id: string | null;
          month: string | null;
          note: string | null;
          recurring_id: string | null;
          source: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          category: string;
          created_at?: string;
          created_by?: string | null;
          description: string;
          expense_date: string;
          id?: string;
          import_id?: string | null;
          month?: never;
          note?: string | null;
          recurring_id?: string | null;
          source?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_cents?: number;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          expense_date?: string;
          id?: string;
          import_id?: string | null;
          month?: never;
          note?: string | null;
          recurring_id?: string | null;
          source?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "expense_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_recurring_id_fkey";
            columns: ["recurring_id"];
            isOneToOne: false;
            referencedRelation: "expense_recurring";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      hr_settings: {
        Row: {
          allowed_ips: string[];
          annual_leave_days: number;
          clinic_lat: number | null;
          clinic_lng: number | null;
          id: boolean;
          radius_m: number;
          require_location: boolean;
          require_network: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allowed_ips?: string[];
          annual_leave_days?: number;
          clinic_lat?: number | null;
          clinic_lng?: number | null;
          id?: boolean;
          radius_m?: number;
          require_location?: boolean;
          require_network?: boolean;
          updated_at?: string;
        };
        Update: {
          allowed_ips?: string[];
          annual_leave_days?: number;
          clinic_lat?: number | null;
          clinic_lng?: number | null;
          id?: boolean;
          radius_m?: number;
          require_location?: boolean;
          require_network?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      insurance_act_codes: {
        Row: {
          code: string;
          created_at: string;
          is_active: boolean;
          label: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          is_active?: boolean;
          label: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          is_active?: boolean;
          label?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      insurers: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          kind: string;
          name: string;
          site_visible: boolean;
          sort: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind?: string;
          name: string;
          site_visible?: boolean;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind?: string;
          name?: string;
          site_visible?: boolean;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoice_job_payments: {
        Row: {
          active: boolean;
          job_id: string;
          payment_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          job_id: string;
          payment_id: string;
        };
        Update: {
          active?: boolean;
          job_id?: string;
          payment_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_job_payments_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "invoice_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_job_payments_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "manual_payments";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_jobs: {
        Row: {
          attempts: number;
          cancel_reason: string | null;
          client_id: string;
          code_lines: Json | null;
          created_at: string;
          created_by: string | null;
          credential_id: string | null;
          delivery: string | null;
          email_error: string | null;
          emailed_at: string | null;
          error: string | null;
          id: string;
          issued_on: string | null;
          next_attempt_at: string;
          nif: string | null;
          number: string | null;
          provider_document_id: number | null;
          source: string;
          status: string;
          total_cents: number;
          updated_at: string;
          xact: number;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          cancel_reason?: string | null;
          client_id: string;
          code_lines?: Json | null;
          created_at?: string;
          created_by?: string | null;
          credential_id?: string | null;
          delivery?: string | null;
          email_error?: string | null;
          emailed_at?: string | null;
          error?: string | null;
          id?: string;
          issued_on?: string | null;
          next_attempt_at?: string;
          nif?: string | null;
          number?: string | null;
          provider_document_id?: number | null;
          source: string;
          status?: string;
          total_cents: number;
          updated_at?: string;
          xact?: number;
        };
        Update: {
          attempts?: number;
          cancel_reason?: string | null;
          client_id?: string;
          code_lines?: Json | null;
          created_at?: string;
          created_by?: string | null;
          credential_id?: string | null;
          delivery?: string | null;
          email_error?: string | null;
          emailed_at?: string | null;
          error?: string | null;
          id?: string;
          issued_on?: string | null;
          next_attempt_at?: string;
          nif?: string | null;
          number?: string | null;
          provider_document_id?: number | null;
          source?: string;
          status?: string;
          total_cents?: number;
          updated_at?: string;
          xact?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_jobs_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_jobs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_jobs_credential_id_fkey";
            columns: ["credential_id"];
            isOneToOne: false;
            referencedRelation: "client_credentials";
            referencedColumns: ["id"];
          },
        ];
      };
      invoicing_settings: {
        Row: {
          auto_issue: boolean;
          company_id: number | null;
          document_set_id: number | null;
          exemption_reason: string;
          final_consumer_max_cents: number;
          id: boolean;
          maturity_date_id: number | null;
          moloni_enabled: boolean;
          payment_method_ids: NonNullable<Json>;
          product_refs: NonNullable<Json>;
          send_email: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          auto_issue?: boolean;
          company_id?: number | null;
          document_set_id?: number | null;
          exemption_reason?: string;
          final_consumer_max_cents?: number;
          id?: boolean;
          maturity_date_id?: number | null;
          moloni_enabled?: boolean;
          payment_method_ids?: NonNullable<Json>;
          product_refs?: NonNullable<Json>;
          send_email?: boolean;
          updated_at?: string;
        };
        Update: {
          auto_issue?: boolean;
          company_id?: number | null;
          document_set_id?: number | null;
          exemption_reason?: string;
          final_consumer_max_cents?: number;
          id?: boolean;
          maturity_date_id?: number | null;
          moloni_enabled?: boolean;
          payment_method_ids?: NonNullable<Json>;
          product_refs?: NonNullable<Json>;
          send_email?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      launch_tasks: {
        Row: {
          done: boolean;
          key: string;
          note: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          done?: boolean;
          key: string;
          note?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          done?: boolean;
          key?: string;
          note?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "launch_tasks_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      leave_documents: {
        Row: {
          content: string;
          created_at: string;
          filename: string;
          id: string;
          leave_id: string;
          mime: string;
          size_bytes: number;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          filename: string;
          id?: string;
          leave_id: string;
          mime: string;
          size_bytes: number;
          uploaded_by?: string | null;
        };
        Update: {
          content?: string;
          created_at?: string;
          filename?: string;
          id?: string;
          leave_id?: string;
          mime?: string;
          size_bytes?: number;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "leave_documents_leave_id_fkey";
            columns: ["leave_id"];
            isOneToOne: false;
            referencedRelation: "leave_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_documents_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      leave_requests: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_on: string;
          id: string;
          kind: Database["public"]["Enums"]["leave_kind"];
          note: string | null;
          requested_by: string | null;
          staff_id: string;
          starts_on: string;
          status: Database["public"]["Enums"]["leave_status"];
          time_off_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          ends_on: string;
          id?: string;
          kind: Database["public"]["Enums"]["leave_kind"];
          note?: string | null;
          requested_by?: string | null;
          staff_id: string;
          starts_on: string;
          status?: Database["public"]["Enums"]["leave_status"];
          time_off_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          ends_on?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["leave_kind"];
          note?: string | null;
          requested_by?: string | null;
          staff_id?: string;
          starts_on?: string;
          status?: Database["public"]["Enums"]["leave_status"];
          time_off_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leave_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leave_requests_time_off_id_fkey";
            columns: ["time_off_id"];
            isOneToOne: false;
            referencedRelation: "time_off";
            referencedColumns: ["id"];
          },
        ];
      };
      manual_payments: {
        Row: {
          amount_cents: number;
          appointment_id: string | null;
          client_id: string;
          client_pack_id: string | null;
          created_at: string;
          created_by: string | null;
          enrollment_id: string | null;
          id: string;
          item_name: string | null;
          kind: Database["public"]["Enums"]["payment_kind"];
          method: Database["public"]["Enums"]["payment_method"];
          note: string | null;
          online_payment_id: string | null;
          paid_on: string;
          period_month: string | null;
          pilates_product_id: string | null;
          plan_id: string | null;
          product_id: string | null;
          quantity: number | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          appointment_id?: string | null;
          client_id: string;
          client_pack_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          enrollment_id?: string | null;
          id?: string;
          item_name?: string | null;
          kind: Database["public"]["Enums"]["payment_kind"];
          method: Database["public"]["Enums"]["payment_method"];
          note?: string | null;
          online_payment_id?: string | null;
          paid_on?: string;
          period_month?: string | null;
          pilates_product_id?: string | null;
          plan_id?: string | null;
          product_id?: string | null;
          quantity?: number | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_cents?: number;
          appointment_id?: string | null;
          client_id?: string;
          client_pack_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          enrollment_id?: string | null;
          id?: string;
          item_name?: string | null;
          kind?: Database["public"]["Enums"]["payment_kind"];
          method?: Database["public"]["Enums"]["payment_method"];
          note?: string | null;
          online_payment_id?: string | null;
          paid_on?: string;
          period_month?: string | null;
          pilates_product_id?: string | null;
          plan_id?: string | null;
          product_id?: string | null;
          quantity?: number | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "manual_payments_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_client_pack_id_fkey";
            columns: ["client_pack_id"];
            isOneToOne: false;
            referencedRelation: "client_packs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: false;
            referencedRelation: "class_enrollments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_online_fk";
            columns: ["online_payment_id"];
            isOneToOne: false;
            referencedRelation: "online_payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_pilates_product_id_fkey";
            columns: ["pilates_product_id"];
            isOneToOne: false;
            referencedRelation: "pilates_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "pilates_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      message_outbox: {
        Row: {
          appointment_id: string | null;
          attempts: number;
          body: string | null;
          campaign_id: string | null;
          channel: Database["public"]["Enums"]["message_channel"];
          client_id: string | null;
          created_at: string;
          created_by: string | null;
          details: Json | null;
          enrollment_id: string | null;
          error: string | null;
          id: string;
          kind: Database["public"]["Enums"]["message_kind"];
          provider: string | null;
          provider_ref: string | null;
          ref_at: string | null;
          reply_code: string | null;
          scheduled_for: string;
          sent_at: string | null;
          staff_id: string | null;
          status: Database["public"]["Enums"]["message_status"];
          subject: string | null;
          survey_id: string | null;
          to_address: string | null;
          unsub_code: string | null;
          updated_at: string;
          waitlist_entry_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          attempts?: number;
          body?: string | null;
          campaign_id?: string | null;
          channel: Database["public"]["Enums"]["message_channel"];
          client_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          details?: Json | null;
          enrollment_id?: string | null;
          error?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["message_kind"];
          provider?: string | null;
          provider_ref?: string | null;
          ref_at?: string | null;
          reply_code?: string | null;
          scheduled_for?: string;
          sent_at?: string | null;
          staff_id?: string | null;
          status?: Database["public"]["Enums"]["message_status"];
          subject?: string | null;
          survey_id?: string | null;
          to_address?: string | null;
          unsub_code?: string | null;
          updated_at?: string;
          waitlist_entry_id?: string | null;
        };
        Update: {
          appointment_id?: string | null;
          attempts?: number;
          body?: string | null;
          campaign_id?: string | null;
          channel?: Database["public"]["Enums"]["message_channel"];
          client_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          details?: Json | null;
          enrollment_id?: string | null;
          error?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["message_kind"];
          provider?: string | null;
          provider_ref?: string | null;
          ref_at?: string | null;
          reply_code?: string | null;
          scheduled_for?: string;
          sent_at?: string | null;
          staff_id?: string | null;
          status?: Database["public"]["Enums"]["message_status"];
          subject?: string | null;
          survey_id?: string | null;
          to_address?: string | null;
          unsub_code?: string | null;
          updated_at?: string;
          waitlist_entry_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "message_outbox_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_enrollment_id_fkey";
            columns: ["enrollment_id"];
            isOneToOne: false;
            referencedRelation: "class_enrollments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_survey_id_fkey";
            columns: ["survey_id"];
            isOneToOne: false;
            referencedRelation: "survey_responses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_outbox_waitlist_entry_id_fkey";
            columns: ["waitlist_entry_id"];
            isOneToOne: false;
            referencedRelation: "waitlist_entries";
            referencedColumns: ["id"];
          },
        ];
      };
      message_settings: {
        Row: {
          id: boolean;
          notice_email: boolean;
          pilates_overdue_days: number;
          pilates_overdue_enabled: boolean;
          push_clients: boolean;
          push_staff: boolean;
          reminder_days_before: number;
          reminder_email: boolean;
          reminder_pilates: boolean;
          reminder_send_time: string;
          reminder_skip_disciplines: string[];
          reminder_skip_staff: string[];
          reminder_sms: boolean;
          reminders_enabled: boolean;
          sms_sender: string;
          survey_after_first: boolean;
          survey_enabled: boolean;
          survey_idle_days: number | null;
          updated_at: string;
          waitlist_email: boolean;
          waitlist_sms: boolean;
          winback_enabled: boolean;
          winback_months: number;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          notice_email?: boolean;
          pilates_overdue_days?: number;
          pilates_overdue_enabled?: boolean;
          push_clients?: boolean;
          push_staff?: boolean;
          reminder_days_before?: number;
          reminder_email?: boolean;
          reminder_pilates?: boolean;
          reminder_send_time?: string;
          reminder_skip_disciplines?: string[];
          reminder_skip_staff?: string[];
          reminder_sms?: boolean;
          reminders_enabled?: boolean;
          sms_sender?: string;
          survey_after_first?: boolean;
          survey_enabled?: boolean;
          survey_idle_days?: number | null;
          updated_at?: string;
          waitlist_email?: boolean;
          waitlist_sms?: boolean;
          winback_enabled?: boolean;
          winback_months?: number;
        };
        Update: {
          id?: boolean;
          notice_email?: boolean;
          pilates_overdue_days?: number;
          pilates_overdue_enabled?: boolean;
          push_clients?: boolean;
          push_staff?: boolean;
          reminder_days_before?: number;
          reminder_email?: boolean;
          reminder_pilates?: boolean;
          reminder_send_time?: string;
          reminder_skip_disciplines?: string[];
          reminder_skip_staff?: string[];
          reminder_sms?: boolean;
          reminders_enabled?: boolean;
          sms_sender?: string;
          survey_after_first?: boolean;
          survey_enabled?: boolean;
          survey_idle_days?: number | null;
          updated_at?: string;
          waitlist_email?: boolean;
          waitlist_sms?: boolean;
          winback_enabled?: boolean;
          winback_months?: number;
        };
        Relationships: [];
      };
      no_show_contacts: {
        Row: {
          appointment_id: string;
          created_at: string;
          created_by: string;
          id: string;
          outcome: string;
        };
        ComputedFields: never;
        Insert: {
          appointment_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          outcome: string;
        };
        Update: {
          appointment_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          outcome?: string;
        };
        Relationships: [
          {
            foreignKeyName: "no_show_contacts_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "no_show_contacts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      occupancy: {
        Row: {
          blocks_all: boolean;
          id: number;
          is_active: boolean;
          overlap_ok: boolean;
          period: unknown;
          resource_id: string | null;
          resource_limit: number;
          source_id: string;
          source_type: string;
          staff_id: string | null;
          staff_limit: number;
        };
        ComputedFields: never;
        Insert: {
          blocks_all?: boolean;
          id?: never;
          is_active?: boolean;
          overlap_ok?: boolean;
          period: unknown;
          resource_id?: string | null;
          resource_limit?: number;
          source_id: string;
          source_type: string;
          staff_id?: string | null;
          staff_limit?: number;
        };
        Update: {
          blocks_all?: boolean;
          id?: never;
          is_active?: boolean;
          overlap_ok?: boolean;
          period?: unknown;
          resource_id?: string | null;
          resource_limit?: number;
          source_id?: string;
          source_type?: string;
          staff_id?: string | null;
          staff_limit?: number;
        };
        Relationships: [
          {
            foreignKeyName: "occupancy_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "occupancy_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      online_payment_settings: {
        Row: {
          allow_booking: boolean;
          allow_classes: boolean;
          allow_debts: boolean;
          allow_packs: boolean;
          allow_pilates: boolean;
          allow_requests: boolean;
          allow_upcoming: boolean;
          booking_hold_minutes: number;
          id: boolean;
          method_mbway: boolean;
          method_reference: boolean;
          reference_days: number;
          request_days: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_booking?: boolean;
          allow_classes?: boolean;
          allow_debts?: boolean;
          allow_packs?: boolean;
          allow_pilates?: boolean;
          allow_requests?: boolean;
          allow_upcoming?: boolean;
          booking_hold_minutes?: number;
          id?: boolean;
          method_mbway?: boolean;
          method_reference?: boolean;
          reference_days?: number;
          request_days?: number;
          updated_at?: string;
        };
        Update: {
          allow_booking?: boolean;
          allow_classes?: boolean;
          allow_debts?: boolean;
          allow_packs?: boolean;
          allow_pilates?: boolean;
          allow_requests?: boolean;
          allow_upcoming?: boolean;
          booking_hold_minutes?: number;
          id?: boolean;
          method_mbway?: boolean;
          method_reference?: boolean;
          reference_days?: number;
          request_days?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      online_payments: {
        Row: {
          amount_cents: number;
          client_id: string;
          created_at: string;
          error: string | null;
          expires_at: string;
          id: string;
          lines: NonNullable<Json>;
          mb_entity: string | null;
          mb_reference: string | null;
          method: string;
          needs_review: boolean;
          paid_at: string | null;
          phone_hint: string | null;
          provider: string;
          provider_ref: string | null;
          request_id: string | null;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          client_id: string;
          created_at?: string;
          error?: string | null;
          expires_at: string;
          id?: string;
          lines: NonNullable<Json>;
          mb_entity?: string | null;
          mb_reference?: string | null;
          method: string;
          needs_review?: boolean;
          paid_at?: string | null;
          phone_hint?: string | null;
          provider: string;
          provider_ref?: string | null;
          request_id?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          client_id?: string;
          created_at?: string;
          error?: string | null;
          expires_at?: string;
          id?: string;
          lines?: NonNullable<Json>;
          mb_entity?: string | null;
          mb_reference?: string | null;
          method?: string;
          needs_review?: boolean;
          paid_at?: string | null;
          phone_hint?: string | null;
          provider?: string;
          provider_ref?: string | null;
          request_id?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "online_payments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "online_payments_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "payment_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "online_payments_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      pack_type_services: {
        Row: {
          pack_type_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          pack_type_id: string;
          service_id: string;
        };
        Update: {
          pack_type_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pack_type_services_pack_type_id_fkey";
            columns: ["pack_type_id"];
            isOneToOne: false;
            referencedRelation: "pack_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pack_type_services_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      pack_types: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          price_cents: number;
          sessions: number;
          updated_at: string;
          validity_days: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          price_cents: number;
          sessions: number;
          updated_at?: string;
          validity_days?: number | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          price_cents?: number;
          sessions?: number;
          updated_at?: string;
          validity_days?: number | null;
        };
        Relationships: [];
      };
      payment_invoices: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          issued_on: string;
          nif: string | null;
          number: string;
          payment_id: string;
          provider_document_id: number | null;
          source: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          issued_on: string;
          nif?: string | null;
          number: string;
          payment_id: string;
          provider_document_id?: number | null;
          source?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          issued_on?: string;
          nif?: string | null;
          number?: string;
          payment_id?: string;
          provider_document_id?: number | null;
          source?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_invoices_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_invoices_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "manual_payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_invoices_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_requests: {
        Row: {
          amount_cents: number;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          client_id: string;
          code: string;
          created_at: string;
          created_by: string | null;
          email_error: string | null;
          email_status: string | null;
          expires_at: string;
          id: string;
          lines: NonNullable<Json>;
          paid_at: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          client_id: string;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          email_error?: string | null;
          email_status?: string | null;
          expires_at: string;
          id?: string;
          lines: NonNullable<Json>;
          paid_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          client_id?: string;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          email_error?: string | null;
          email_status?: string | null;
          expires_at?: string;
          id?: string;
          lines?: NonNullable<Json>;
          paid_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_requests_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_requests_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_requests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      permissions: {
        Row: {
          code: string;
          description: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          description: string;
        };
        Update: {
          code?: string;
          description?: string;
        };
        Relationships: [];
      };
      pilates_plans: {
        Row: {
          cancelled_at: string | null;
          classes_per_week: number;
          client_id: string;
          created_at: string;
          created_by: string | null;
          ends_on: string | null;
          id: string;
          monthly_price_cents: number;
          note: string | null;
          price_reason: string | null;
          product_id: string | null;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          classes_per_week: number;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          monthly_price_cents: number;
          note?: string | null;
          price_reason?: string | null;
          product_id?: string | null;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          cancelled_at?: string | null;
          classes_per_week?: number;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          monthly_price_cents?: number;
          note?: string | null;
          price_reason?: string | null;
          product_id?: string | null;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pilates_plans_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pilates_plans_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pilates_plans_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "pilates_products";
            referencedColumns: ["id"];
          },
        ];
      };
      pilates_products: {
        Row: {
          classes_per_week: number | null;
          created_at: string;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["pilates_product_kind"];
          name: string;
          price_cents: number | null;
          sort: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          classes_per_week?: number | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["pilates_product_kind"];
          name: string;
          price_cents?: number | null;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          classes_per_week?: number | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["pilates_product_kind"];
          name?: string;
          price_cents?: number | null;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      pilates_settings: {
        Row: {
          cancel_notice_hours: number;
          id: boolean;
          makeup_valid_months: number;
          monthly_due_day: number;
          updated_at: string;
          waitlist_session_offer_minutes: number;
          waitlist_spot_offer_hours: number;
          weeks_ahead: number;
          weeks_per_month: number;
        };
        ComputedFields: never;
        Insert: {
          cancel_notice_hours?: number;
          id?: boolean;
          makeup_valid_months?: number;
          monthly_due_day?: number;
          updated_at?: string;
          waitlist_session_offer_minutes?: number;
          waitlist_spot_offer_hours?: number;
          weeks_ahead?: number;
          weeks_per_month?: number;
        };
        Update: {
          cancel_notice_hours?: number;
          id?: boolean;
          makeup_valid_months?: number;
          monthly_due_day?: number;
          updated_at?: string;
          waitlist_session_offer_minutes?: number;
          waitlist_spot_offer_hours?: number;
          weeks_ahead?: number;
          weeks_per_month?: number;
        };
        Relationships: [];
      };
      portal_settings: {
        Row: {
          cancel_cutoff_hours: number;
          id: boolean;
          is_open: boolean;
          max_days_ahead: number;
          max_future_bookings: number;
          min_age_years: number;
          min_lead_minutes: number;
          no_show_block: number | null;
          no_show_months: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancel_cutoff_hours?: number;
          id?: boolean;
          is_open?: boolean;
          max_days_ahead?: number;
          max_future_bookings?: number;
          min_age_years?: number;
          min_lead_minutes?: number;
          no_show_block?: number | null;
          no_show_months?: number;
          updated_at?: string;
        };
        Update: {
          cancel_cutoff_hours?: number;
          id?: boolean;
          is_open?: boolean;
          max_days_ahead?: number;
          max_future_bookings?: number;
          min_age_years?: number;
          min_lead_minutes?: number;
          no_show_block?: number | null;
          no_show_months?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      product_stock_moves: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          payment_id: string | null;
          product_id: string;
          qty: number;
          reason: string | null;
          unit_cost_cents: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: string;
          payment_id?: string | null;
          product_id: string;
          qty: number;
          reason?: string | null;
          unit_cost_cents?: number | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          payment_id?: string | null;
          product_id?: string;
          qty?: number;
          reason?: string | null;
          unit_cost_cents?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_stock_moves_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_stock_moves_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "manual_payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_stock_moves_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          created_at: string;
          created_by: string | null;
          exemption_code: string | null;
          id: string;
          is_active: boolean;
          min_stock: number;
          name: string;
          price_cents: number;
          reference: string | null;
          updated_at: string;
          vat_percent: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          exemption_code?: string | null;
          id?: string;
          is_active?: boolean;
          min_stock?: number;
          name: string;
          price_cents: number;
          reference?: string | null;
          updated_at?: string;
          vat_percent?: number | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          exemption_code?: string | null;
          id?: string;
          is_active?: boolean;
          min_stock?: number;
          name?: string;
          price_cents?: number;
          reference?: string | null;
          updated_at?: string;
          vat_percent?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "products_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          device: string | null;
          endpoint: string;
          id: string;
          last_used_at: string | null;
          p256dh: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          device?: string | null;
          endpoint: string;
          id?: string;
          last_used_at?: string | null;
          p256dh: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          device?: string | null;
          endpoint?: string;
          id?: string;
          last_used_at?: string | null;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      resources: {
        Row: {
          auto_assign: boolean;
          capacity: number;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          sort: number;
          type: Database["public"]["Enums"]["resource_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          auto_assign?: boolean;
          capacity?: number;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort?: number;
          type: Database["public"]["Enums"]["resource_type"];
          updated_at?: string;
        };
        Update: {
          auto_assign?: boolean;
          capacity?: number;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          sort?: number;
          type?: Database["public"]["Enums"]["resource_type"];
          updated_at?: string;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          permission_code: string;
          role_id: string;
        };
        ComputedFields: never;
        Insert: {
          permission_code: string;
          role_id: string;
        };
        Update: {
          permission_code?: string;
          role_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey";
            columns: ["permission_code"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
        ];
      };
      roles: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_system: boolean;
          name: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id: string;
          is_system?: boolean;
          name: string;
          sort?: number;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_system?: boolean;
          name?: string;
          sort?: number;
        };
        Relationships: [];
      };
      sale_drafts: {
        Row: {
          client_id: string;
          closed_at: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          lines: NonNullable<Json>;
          method: string | null;
          state: string;
          total_cents: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          closed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lines: NonNullable<Json>;
          method?: string | null;
          state?: string;
          total_cents?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          client_id?: string;
          closed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lines?: NonNullable<Json>;
          method?: string | null;
          state?: string;
          total_cents?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sale_drafts_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sale_drafts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sale_drafts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      service_resources: {
        Row: {
          resource_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          resource_id: string;
          service_id: string;
        };
        Update: {
          resource_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_resources_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_resources_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          buffer_min: number;
          created_at: string;
          discipline_id: string;
          duration_min: number;
          id: string;
          insurance_code: string | null;
          is_active: boolean;
          max_parallel: number;
          name: string;
          online_booking: Database["public"]["Enums"]["online_booking"];
          price_cents: number;
          requires_confirmation: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          buffer_min?: number;
          created_at?: string;
          discipline_id: string;
          duration_min: number;
          id?: string;
          insurance_code?: string | null;
          is_active?: boolean;
          max_parallel?: number;
          name: string;
          online_booking?: Database["public"]["Enums"]["online_booking"];
          price_cents?: number;
          requires_confirmation?: boolean;
          updated_at?: string;
        };
        Update: {
          buffer_min?: number;
          created_at?: string;
          discipline_id?: string;
          duration_min?: number;
          id?: string;
          insurance_code?: string | null;
          is_active?: boolean;
          max_parallel?: number;
          name?: string;
          online_booking?: Database["public"]["Enums"]["online_booking"];
          price_cents?: number;
          requires_confirmation?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      site_articles: {
        Row: {
          body: string;
          created_at: string;
          discipline_id: string | null;
          id: string;
          is_active: boolean;
          published_on: string;
          slug: string;
          summary: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          is_active?: boolean;
          published_on?: string;
          slug?: string;
          summary: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          is_active?: boolean;
          published_on?: string;
          slug?: string;
          summary?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_articles_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      site_faqs: {
        Row: {
          answer: string;
          created_at: string;
          discipline_id: string | null;
          id: string;
          is_active: boolean;
          question: string;
          sort: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answer: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          is_active?: boolean;
          question: string;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          answer?: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          is_active?: boolean;
          question?: string;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_faqs_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
        ];
      };
      site_highlights: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          is_active: boolean;
          sort: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          sort?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          sort?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_photos: {
        Row: {
          alt: string;
          consent_at: string | null;
          consent_by: string | null;
          content: string;
          created_at: string;
          created_by: string | null;
          discipline_id: string | null;
          height: number;
          id: string;
          is_active: boolean;
          kind: string;
          mime: string;
          size_bytes: number;
          sort: number;
          staff_id: string | null;
          updated_at: string;
          width: number;
        };
        ComputedFields: never;
        Insert: {
          alt: string;
          consent_at?: string | null;
          consent_by?: string | null;
          content: string;
          created_at?: string;
          created_by?: string | null;
          discipline_id?: string | null;
          height: number;
          id?: string;
          is_active?: boolean;
          kind: string;
          mime?: string;
          size_bytes: number;
          sort?: number;
          staff_id?: string | null;
          updated_at?: string;
          width: number;
        };
        Update: {
          alt?: string;
          consent_at?: string | null;
          consent_by?: string | null;
          content?: string;
          created_at?: string;
          created_by?: string | null;
          discipline_id?: string | null;
          height?: number;
          id?: string;
          is_active?: boolean;
          kind?: string;
          mime?: string;
          size_bytes?: number;
          sort?: number;
          staff_id?: string | null;
          updated_at?: string;
          width?: number;
        };
        Relationships: [
          {
            foreignKeyName: "site_photos_consent_by_fkey";
            columns: ["consent_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_photos_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_photos_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_photos_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      site_promotions: {
        Row: {
          body: string | null;
          created_at: string;
          created_by: string | null;
          ends_on: string | null;
          id: string;
          is_active: boolean;
          starts_on: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          starts_on: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          starts_on?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_promotions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      site_settings: {
        Row: {
          address: string | null;
          city: string;
          company_name: string | null;
          email: string | null;
          ers_number: string | null;
          google_place_id: string | null;
          google_reviews_enabled: boolean;
          id: boolean;
          maps_url: string | null;
          nif: string | null;
          opening_hours: string | null;
          phone_e164: string | null;
          pilates_info: string | null;
          postal_code: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          city?: string;
          company_name?: string | null;
          email?: string | null;
          ers_number?: string | null;
          google_place_id?: string | null;
          google_reviews_enabled?: boolean;
          id?: boolean;
          maps_url?: string | null;
          nif?: string | null;
          opening_hours?: string | null;
          phone_e164?: string | null;
          pilates_info?: string | null;
          postal_code?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          city?: string;
          company_name?: string | null;
          email?: string | null;
          ers_number?: string | null;
          google_place_id?: string | null;
          google_reviews_enabled?: boolean;
          id?: boolean;
          maps_url?: string | null;
          nif?: string | null;
          opening_hours?: string | null;
          phone_e164?: string | null;
          pilates_info?: string | null;
          postal_code?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_visits: {
        Row: {
          day: string;
          device: string;
          hits: number;
          kind: string;
          path: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          device: string;
          hits?: number;
          kind: string;
          path: string;
          source: string;
        };
        Update: {
          day?: string;
          device?: string;
          hits?: number;
          kind?: string;
          path?: string;
          source?: string;
        };
        Relationships: [];
      };
      staff_costs: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string | null;
          ends_on: string | null;
          id: string;
          kind: string;
          note: string | null;
          staff_id: string;
          starts_on: string;
          void_reason: string | null;
          voided_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          staff_id: string;
          starts_on: string;
          void_reason?: string | null;
          voided_at?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          staff_id?: string;
          starts_on?: string;
          void_reason?: string | null;
          voided_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_costs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_costs_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_disciplines: {
        Row: {
          discipline_id: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          discipline_id: string;
          staff_id: string;
        };
        Update: {
          discipline_id?: string;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_disciplines_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_disciplines_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_members: {
        Row: {
          agenda_sort: number;
          annual_leave_days: number | null;
          calendar_color: string;
          created_at: string;
          display_name: string;
          email: string;
          full_name: string;
          has_agenda: boolean;
          id: string;
          is_active: boolean;
          online_booking: boolean;
          professional_id: string | null;
          role_id: string;
          show_on_site: boolean;
          site_bio: string | null;
          site_title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          agenda_sort?: number;
          annual_leave_days?: number | null;
          calendar_color?: string;
          created_at?: string;
          display_name: string;
          email: string;
          full_name: string;
          has_agenda?: boolean;
          id?: string;
          is_active?: boolean;
          online_booking?: boolean;
          professional_id?: string | null;
          role_id: string;
          show_on_site?: boolean;
          site_bio?: string | null;
          site_title?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          agenda_sort?: number;
          annual_leave_days?: number | null;
          calendar_color?: string;
          created_at?: string;
          display_name?: string;
          email?: string;
          full_name?: string;
          has_agenda?: boolean;
          id?: string;
          is_active?: boolean;
          online_booking?: boolean;
          professional_id?: string | null;
          role_id?: string;
          show_on_site?: boolean;
          site_bio?: string | null;
          site_title?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_members_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_permission_overrides: {
        Row: {
          granted: boolean;
          permission_code: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted: boolean;
          permission_code: string;
          staff_id: string;
        };
        Update: {
          granted?: boolean;
          permission_code?: string;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_permission_overrides_permission_code_fkey";
            columns: ["permission_code"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "staff_permission_overrides_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_resource_preferences: {
        Row: {
          rank: number;
          resource_id: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          rank: number;
          resource_id: string;
          staff_id: string;
        };
        Update: {
          rank?: number;
          resource_id?: string;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_resource_preferences_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_resource_preferences_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_services: {
        Row: {
          service_id: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          service_id: string;
          staff_id: string;
        };
        Update: {
          service_id?: string;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_services_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_services_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_settings: {
        Row: {
          block_without_stock: boolean;
          id: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          block_without_stock?: boolean;
          id?: boolean;
          updated_at?: string;
        };
        Update: {
          block_without_stock?: boolean;
          id?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      survey_questions: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          is_core: boolean;
          kind: string;
          label: string;
          sort: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_core?: boolean;
          kind: string;
          label: string;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_core?: boolean;
          kind?: string;
          label?: string;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      survey_responses: {
        Row: {
          answered_at: string | null;
          answers: Json | null;
          appointment_id: string;
          client_id: string;
          created_at: string;
          discipline_id: string | null;
          id: string;
          score: number | null;
          staff_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string | null;
          answers?: Json | null;
          appointment_id: string;
          client_id: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          score?: number | null;
          staff_id?: string | null;
        };
        Update: {
          answered_at?: string | null;
          answers?: Json | null;
          appointment_id?: string;
          client_id?: string;
          created_at?: string;
          discipline_id?: string | null;
          id?: string;
          score?: number | null;
          staff_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "survey_responses_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: true;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "survey_responses_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "survey_responses_discipline_id_fkey";
            columns: ["discipline_id"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "survey_responses_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      time_clock_events: {
        Row: {
          at: string;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["clock_kind"];
          location_ok: boolean | null;
          network_ok: boolean | null;
          note: string | null;
          replaces_id: string | null;
          source: string;
          staff_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["clock_kind"];
          location_ok?: boolean | null;
          network_ok?: boolean | null;
          note?: string | null;
          replaces_id?: string | null;
          source: string;
          staff_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          at?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["clock_kind"];
          location_ok?: boolean | null;
          network_ok?: boolean | null;
          note?: string | null;
          replaces_id?: string | null;
          source?: string;
          staff_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "time_clock_events_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_clock_events_replaces_id_fkey";
            columns: ["replaces_id"];
            isOneToOne: false;
            referencedRelation: "time_clock_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_clock_events_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_clock_events_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      time_off: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          over_existing: boolean;
          period: unknown;
          reason: string;
          resource_id: string | null;
          staff_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          over_existing?: boolean;
          period: unknown;
          reason: string;
          resource_id?: string | null;
          staff_id?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          over_existing?: boolean;
          period?: unknown;
          reason?: string;
          resource_id?: string | null;
          staff_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "time_off_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_off_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_off_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
      waitlist_entries: {
        Row: {
          client_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          offer_expires_at: string | null;
          offered_at: string | null;
          resolved_at: string | null;
          session_id: string | null;
          status: Database["public"]["Enums"]["waitlist_status"];
          template_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          offer_expires_at?: string | null;
          offered_at?: string | null;
          resolved_at?: string | null;
          session_id?: string | null;
          status?: Database["public"]["Enums"]["waitlist_status"];
          template_id?: string | null;
          updated_at?: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          offer_expires_at?: string | null;
          offered_at?: string | null;
          resolved_at?: string | null;
          session_id?: string | null;
          status?: Database["public"]["Enums"]["waitlist_status"];
          template_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waitlist_entries_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_entries_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_entries_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "class_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_entries_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "class_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      working_hours: {
        Row: {
          end_time: string;
          id: string;
          staff_id: string;
          start_time: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          end_time: string;
          id?: string;
          staff_id: string;
          start_time: string;
          weekday: number;
        };
        Update: {
          end_time?: string;
          id?: string;
          staff_id?: string;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "working_hours_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff_members";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      agenda_block_notes: {
        Args: { p_ids: string[] };
        Returns: {
          id: string;
          note: string;
        }[];
      };
      agenda_next_slots: {
        Args: { p_limit?: number; p_service: string; p_staff?: string };
        Returns: {
          staff_id: string;
          starts_at: string;
        }[];
      };
      app_error_log: {
        Args: {
          p_digest: string;
          p_fingerprint: string;
          p_message: string;
          p_name: string;
          p_route: string;
          p_source: string;
        };
        Returns: undefined;
      };
      app_errors_seen: { Args: { p_ids: string[] }; Returns: number };
      appointment_billing: { Args: { p_appt: string }; Returns: Json };
      appointment_document_access: {
        Args: { p_appointment: string };
        Returns: Json;
      };
      appointment_document_create: {
        Args: {
          p_appointment: string;
          p_body: string;
          p_from: string;
          p_kind: string;
          p_reason?: string;
          p_title: string;
          p_to: string;
        };
        Returns: string;
      };
      appointment_questionnaire_pending: {
        Args: { p_ids: string[] };
        Returns: {
          appointment_id: string;
        }[];
      };
      appointment_reminders: {
        Args: { p_ids: string[] };
        Returns: {
          appointment_id: string;
          channel: Database["public"]["Enums"]["message_channel"];
          sent_at: string;
          status: Database["public"]["Enums"]["message_status"];
        }[];
      };
      audit_log_list: {
        Args: {
          p_client?: string;
          p_from: string;
          p_kind?: string;
          p_limit?: number;
          p_offset?: number;
          p_staff?: string;
          p_to: string;
        };
        Returns: {
          action: string;
          actor_kind: string;
          actor_name: string;
          actor_staff_id: string;
          changed_columns: string[];
          client_id: string;
          client_name: string;
          id: number;
          occurred_at: string;
          record_id: string;
          table_name: string;
          table_schema: string;
          total: number;
        }[];
      };
      auth_requires_mfa: { Args: Record<PropertyKey, never>; Returns: boolean };
      calendar_feed: {
        Args: { p_token: string };
        Returns: {
          ends_at: string;
          id: string;
          starts_at: string;
        }[];
      };
      calendar_feed_off: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      calendar_feed_status: { Args: Record<PropertyKey, never>; Returns: Json };
      calendar_feed_token: { Args: { p_reset?: boolean }; Returns: Json };
      callback_request_set: {
        Args: { p_id: string; p_outcome: string };
        Returns: undefined;
      };
      callback_requests_open: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attempts: number;
          created_at: string;
          discipline: string;
          id: string;
          name: string;
          phone_e164: string;
          preferred: string;
        }[];
      };
      campaign_preview: {
        Args: {
          p_audience: Database["public"]["Enums"]["campaign_audience"];
          p_channel: Database["public"]["Enums"]["message_channel"];
          p_months: number;
        };
        Returns: number;
      };
      campaign_send: { Args: { p_id: string }; Returns: number };
      cash_close: {
        Args: {
          p_counted: number;
          p_day: string;
          p_kept?: number;
          p_opening: number;
          p_reason?: string;
        };
        Returns: string;
      };
      cash_closing_info: { Args: { p_day: string }; Returns: Json };
      cash_summary: { Args: { p_from: string; p_to: string }; Returns: Json };
      client_account: { Args: { p_client: string }; Returns: Json };
      client_attendance: {
        Args: { p_ids: string[] };
        Returns: {
          client_id: string;
          late_cancels: number;
          months: number;
          no_shows: number;
        }[];
      };
      client_consent_state: {
        Args: { p_client: string };
        Returns: {
          granted: boolean;
          purpose: Database["public"]["Enums"]["consent_purpose"];
          recorded_by_name: string;
          source: Database["public"]["Enums"]["consent_source"];
          updated_at: string;
        }[];
      };
      client_contacts: {
        Args: { p_ids: string[] };
        Returns: {
          email: string;
          id: string;
          phone_alt_e164: string;
          phone_e164: string;
        }[];
      };
      client_data_export: { Args: { p_client: string }; Returns: Json };
      client_debts: {
        Args: { p_ids: string[] };
        Returns: {
          client_id: string;
          debt_cents: number;
        }[];
      };
      client_duplicates: {
        Args: {
          p_email?: string;
          p_exclude?: string;
          p_nif?: string;
          p_phone?: string;
        };
        Returns: {
          email: string;
          full_name: string;
          id: string;
          matched: string[];
          nif: string;
          phone_e164: string;
        }[];
      };
      client_ids_by_contact: {
        Args: { p_email?: string; p_phone?: string };
        Returns: string[];
      };
      client_import_start: { Args: { p_total: number }; Returns: string };
      client_merge: {
        Args: { p_keep: string; p_merge: string };
        Returns: string;
      };
      client_merge_preview: {
        Args: { p_keep: string; p_merge: string };
        Returns: Json;
      };
      client_pack_alerts: {
        Args: { p_ids: string[] };
        Returns: {
          client_id: string;
          expires_on: string;
          name: string;
          pack_id: string;
          remaining: number;
          sessions_total: number;
        }[];
      };
      client_payables_staff: { Args: { p_client: string }; Returns: Json };
      clients_birthdays: {
        Args: { p_day: string };
        Returns: {
          age: number;
          client_id: string;
          full_name: string;
        }[];
      };
      clients_import: {
        Args: { p_import: string; p_rows: Json };
        Returns: Json;
      };
      clients_overview: {
        Args: {
          p_birthdays?: boolean;
          p_contact_ids?: string[];
          p_inactive?: boolean;
          p_letter?: string;
          p_limit?: number;
          p_offset?: number;
          p_q?: string;
          p_status?: string;
        };
        Returns: {
          birth_date: string;
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          last_visit: string;
          legacy_ref: string;
          next_visit: string;
          nif: string;
          sex: string;
          status: string;
          total: number;
        }[];
      };
      clinical_access: { Args: { p_client: string }; Returns: Json };
      clinical_add_addendum: {
        Args: { p_body: string; p_entry: string };
        Returns: string;
      };
      clinical_add_alert: {
        Args: { p_client: string; p_kind: string; p_text: string };
        Returns: string;
      };
      clinical_add_to_team: {
        Args: { p_episode: string; p_staff: string };
        Returns: undefined;
      };
      clinical_attachment_add: {
        Args: {
          p_client: string;
          p_content_b64: string;
          p_discipline: string;
          p_episode: string;
          p_filename: string;
          p_mime: string;
          p_title: string;
        };
        Returns: string;
      };
      clinical_attachment_get: {
        Args: { p_id: string };
        Returns: {
          content_base64: string;
          filename: string;
          mime: string;
        }[];
      };
      clinical_authorize: {
        Args: {
          p_allow: boolean;
          p_client: string;
          p_discipline: string;
          p_staff: string;
        };
        Returns: undefined;
      };
      clinical_close_episode: {
        Args: { p_episode: string; p_note: string; p_reason: string };
        Returns: undefined;
      };
      clinical_document_create: {
        Args: {
          p_body: string;
          p_client: string;
          p_discipline: string;
          p_episode: string;
          p_from: string;
          p_kind: string;
          p_title: string;
          p_to: string;
        };
        Returns: string;
      };
      clinical_document_get: { Args: { p_id: string }; Returns: Json };
      clinical_exercise_plan_end: {
        Args: { p_id: string };
        Returns: undefined;
      };
      clinical_exercise_plan_save: {
        Args: {
          p_client: string;
          p_discipline: string;
          p_episode: string;
          p_id: string;
          p_items: Json;
          p_notes: string;
          p_title: string;
        };
        Returns: string;
      };
      clinical_exercise_plans: { Args: { p_client: string }; Returns: Json };
      clinical_extras: { Args: { p_client: string }; Returns: Json };
      clinical_open_episode: {
        Args: {
          p_client: string;
          p_discipline: string;
          p_team?: string[];
          p_title: string;
        };
        Returns: string;
      };
      clinical_open_with_reason: {
        Args: { p_client: string; p_reason: string };
        Returns: string;
      };
      clinical_questionnaire_review: {
        Args: { p_episode: string; p_id: string };
        Returns: string;
      };
      clinical_record: { Args: { p_client: string }; Returns: Json };
      clinical_reopen_episode: {
        Args: { p_episode: string };
        Returns: undefined;
      };
      clinical_resolve_alert: { Args: { p_alert: string }; Returns: undefined };
      clinical_save_entry: {
        Args: {
          p_appointment: string;
          p_body: string;
          p_body_map: Json;
          p_client: string;
          p_data: Json;
          p_discipline: string;
          p_episode: string;
          p_id: string;
          p_kind: Database["public"]["Enums"]["clinical_entry_kind"];
          p_pain_vas: number;
          p_template_name: string;
        };
        Returns: string;
      };
      clock_add_manual: {
        Args: {
          p_at: string;
          p_kind: Database["public"]["Enums"]["clock_kind"];
          p_reason: string;
          p_staff: string;
        };
        Returns: string;
      };
      clock_punch: {
        Args: {
          p_kind: Database["public"]["Enums"]["clock_kind"];
          p_location_ok: boolean;
          p_network_ok: boolean;
          p_pin: string;
          p_source: string;
          p_staff: string;
        };
        Returns: string;
      };
      clock_staff_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          color: string;
          has_pin: boolean;
          id: string;
          last_at: string;
          last_kind: string;
          name: string;
        }[];
      };
      clock_void: {
        Args: { p_event: string; p_reason: string };
        Returns: undefined;
      };
      closures_add_national_holidays: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      consent_get: { Args: { p_id: string }; Returns: Json };
      consent_revoke: {
        Args: { p_id: string; p_reason: string };
        Returns: undefined;
      };
      consent_sign: {
        Args: {
          p_client: string;
          p_relation: string;
          p_signature_b64: string;
          p_signer_name: string;
          p_template: string;
        };
        Returns: string;
      };
      consent_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_clients: number;
          granted: number;
          purpose: Database["public"]["Enums"]["consent_purpose"];
          refused: number;
        }[];
      };
      consents_list: {
        Args: { p_client: string };
        Returns: {
          id: string;
          revoked_at: string;
          signed_at: string;
          signer_name: string;
          signer_relation: string;
          title: string;
          version: number;
          witness: string;
        }[];
      };
      cron_secret_valid: { Args: { p_secret: string }; Returns: boolean };
      document_email_mark: {
        Args: { p_error: string; p_id: string; p_status: string };
        Returns: undefined;
      };
      document_email_start: {
        Args: {
          p_appointment: string;
          p_companion?: boolean;
          p_document: string;
          p_from?: string;
          p_kind: string;
          p_specialty?: boolean;
          p_to?: string;
        };
        Returns: string;
      };
      document_email_target: { Args: { p_id: string }; Returns: Json };
      document_emails_list: {
        Args: { p_appointment: string; p_document: string };
        Returns: {
          created_at: string;
          id: string;
          presence_from: string;
          presence_to: string;
          sent_by: string;
          status: string;
        }[];
      };
      expense_add: {
        Args: {
          p_amount_cents: number;
          p_category: string;
          p_date: string;
          p_description: string;
          p_note: string;
          p_repeat: boolean;
        };
        Returns: string;
      };
      expense_recurring_change: {
        Args: { p_amount_cents: number; p_from: string; p_id: string };
        Returns: string;
      };
      expense_recurring_stop: {
        Args: { p_id: string; p_last_month: string };
        Returns: undefined;
      };
      expense_void: {
        Args: { p_id: string; p_reason: string };
        Returns: undefined;
      };
      expenses_import: {
        Args: { p_replace: boolean; p_rows: Json };
        Returns: string;
      };
      expenses_sync: { Args: Record<PropertyKey, never>; Returns: number };
      invoice_job_cancel: {
        Args: { p_job: string; p_reason: string };
        Returns: undefined;
      };
      invoice_job_emailed: {
        Args: { p_error: string; p_job: string };
        Returns: undefined;
      };
      invoice_job_retry: { Args: { p_job: string }; Returns: undefined };
      invoice_jobs_claim: {
        Args: { p_job?: string; p_limit?: number };
        Returns: Json;
      };
      invoice_jobs_mark: {
        Args: {
          p_document_id: number;
          p_error: string;
          p_issued_on: string;
          p_job: string;
          p_number: string;
          p_retry?: boolean;
          p_status: string;
        };
        Returns: undefined;
      };
      invoice_request: {
        Args: { p_nif: string; p_payments: string[] };
        Returns: string;
      };
      invoice_request_codes: {
        Args: {
          p_credential: string;
          p_nif: string;
          p_payments: string[];
          p_sessions: number;
        };
        Returns: string;
      };
      launch_status: { Args: Record<PropertyKey, never>; Returns: Json };
      launch_task_set: {
        Args: { p_done: boolean; p_key: string; p_note?: string };
        Returns: undefined;
      };
      leave_affected_appointments: {
        Args: { p_id: string };
        Returns: {
          client_name: string;
          client_phone: string;
          id: string;
          service_name: string;
          starts_at: string;
        }[];
      };
      leave_cancel: { Args: { p_id: string }; Returns: undefined };
      leave_decide: {
        Args: { p_approve: boolean; p_id: string; p_note: string };
        Returns: undefined;
      };
      leave_document_get: {
        Args: { p_id: string };
        Returns: {
          content_base64: string;
          filename: string;
          mime: string;
        }[];
      };
      leave_documents_list: {
        Args: { p_leave: string };
        Returns: {
          created_at: string;
          filename: string;
          id: string;
          mime: string;
          size_bytes: number;
        }[];
      };
      leave_register: {
        Args: {
          p_from: string;
          p_kind: Database["public"]["Enums"]["leave_kind"];
          p_note: string;
          p_staff: string;
          p_to: string;
        };
        Returns: string;
      };
      leave_working_days: {
        Args: { p_from: string; p_staff: string; p_to: string };
        Returns: number;
      };
      link_staff_account: { Args: { p_staff_id: string }; Returns: string };
      log_client_view: { Args: { p_client_id: string }; Returns: undefined };
      log_clients_export: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      login_locked_until: { Args: { p_email_hash: string }; Returns: string };
      login_register_attempt: {
        Args: { p_email_hash: string; p_success: boolean };
        Returns: string;
      };
      message_log: {
        Args: { p_client?: string; p_limit?: number };
        Returns: {
          body: string;
          campaign_name: string;
          channel: Database["public"]["Enums"]["message_channel"];
          client_id: string;
          client_name: string;
          created_at: string;
          error: string;
          id: string;
          kind: Database["public"]["Enums"]["message_kind"];
          provider: string;
          scheduled_for: string;
          sent_at: string;
          staff_name: string;
          status: Database["public"]["Enums"]["message_status"];
          subject: string;
          to_address: string;
        }[];
      };
      messages_claim: {
        Args: { p_limit?: number; p_now?: string };
        Returns: {
          campaign_body: string;
          campaign_subject: string;
          channel: Database["public"]["Enums"]["message_channel"];
          days_before: number;
          details: Json;
          first_name: string;
          id: string;
          kind: Database["public"]["Enums"]["message_kind"];
          offer_expires_at: string;
          reply_code: string;
          sms_sender: string;
          starts_at: string;
          test_body: string;
          test_to: string;
          to_email: string;
          to_phone: string;
          to_user: string;
          unsub_code: string;
        }[];
      };
      messages_enqueue_now: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      messages_mark: {
        Args: {
          p_body: string;
          p_error: string;
          p_id: string;
          p_provider: string;
          p_provider_ref: string;
          p_status: Database["public"]["Enums"]["message_status"];
          p_subject: string;
          p_to: string;
        };
        Returns: undefined;
      };
      messages_notify_booking: {
        Args: { p_ids: string[]; p_kind: string; p_old_start?: string };
        Returns: number;
      };
      messages_send_test: {
        Args: {
          p_channel: Database["public"]["Enums"]["message_channel"];
          p_to: string;
        };
        Returns: string;
      };
      messages_unsubscribe: { Args: { p_code: string }; Returns: boolean };
      messages_unsubscribe_info: {
        Args: { p_code: string };
        Returns: {
          purpose: Database["public"]["Enums"]["consent_purpose"];
          still_subscribed: boolean;
        }[];
      };
      my_permissions: { Args: Record<PropertyKey, never>; Returns: string[] };
      no_show_contact_add: {
        Args: { p_appointment: string; p_outcome: string };
        Returns: string;
      };
      no_show_contact_state: {
        Args: { p_ids: string[] };
        Returns: {
          appointment_id: string;
          created_at: string;
          created_by: string;
          outcome: string;
        }[];
      };
      no_show_followups: {
        Args: Record<PropertyKey, never>;
        Returns: {
          appointment_id: string;
          attempts: number;
          client_id: string;
          client_name: string;
          last_attempt_at: string;
          last_attempt_by: string;
          next_starts_at: string;
          staff_name: string;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
        }[];
      };
      online_payment_attach: {
        Args: {
          p_entity: string;
          p_expires_at: string;
          p_id: string;
          p_phone_hint: string;
          p_provider_ref: string;
          p_reference: string;
        };
        Returns: undefined;
      };
      online_payment_confirm: {
        Args: { p_id: string; p_provider_ref: string };
        Returns: Json;
      };
      online_payment_fail: {
        Args: { p_error: string; p_id: string };
        Returns: undefined;
      };
      online_payment_reviewed: { Args: { p_id: string }; Returns: undefined };
      online_payments_list: {
        Args: { p_from: string; p_to: string };
        Returns: Json;
      };
      pack_cancel: {
        Args: { p_pack: string; p_reason: string };
        Returns: undefined;
      };
      pack_extend: {
        Args: { p_expires_on: string; p_pack: string; p_reason: string };
        Returns: undefined;
      };
      pack_sell: {
        Args: { p_client: string; p_pack_type: string; p_starts_on: string };
        Returns: string;
      };
      pack_type_save: {
        Args: {
          p_active: boolean;
          p_id: string;
          p_name: string;
          p_price_cents: number;
          p_services: string[];
          p_sessions: number;
          p_validity_days: number;
        };
        Returns: string;
      };
      payment_invoice_void: {
        Args: { p_invoice: string; p_reason: string };
        Returns: undefined;
      };
      payment_request_cancel: {
        Args: { p_id: string; p_reason: string };
        Returns: undefined;
      };
      payment_request_create: {
        Args: { p_client: string; p_keys: string[] };
        Returns: Json;
      };
      payment_request_for_email: { Args: { p_id: string }; Returns: Json };
      payment_request_mark_email: {
        Args: { p_error: string; p_id: string; p_status: string };
        Returns: undefined;
      };
      payment_request_payment: {
        Args: { p_code: string; p_id: string };
        Returns: Json;
      };
      payment_request_start: {
        Args: { p_code: string; p_method: string; p_provider: string };
        Returns: Json;
      };
      payment_request_view: { Args: { p_code: string }; Returns: Json };
      payment_set_invoice: {
        Args: {
          p_issued_on: string;
          p_nif: string;
          p_number: string;
          p_payment: string;
        };
        Returns: string;
      };
      payment_void: {
        Args: { p_payment: string; p_reason: string };
        Returns: undefined;
      };
      pilates_add_membership: {
        Args: { p_client: string; p_starts_on: string; p_template: string };
        Returns: string;
      };
      pilates_annual_adjustment: {
        Args: { p_year: number };
        Returns: {
          client_id: string;
          client_name: string;
          extra: number;
          included: number;
          paid_cents: number;
          scheduled: number;
          suggested_cents: number;
        }[];
      };
      pilates_cancel_enrollment: {
        Args: { p_enrollment: string; p_force_on_time?: boolean };
        Returns: Database["public"]["Enums"]["enrollment_status"];
      };
      pilates_cancel_session: {
        Args: { p_reason: string; p_session: string };
        Returns: number;
      };
      pilates_client_credits: {
        Args: { p_client: string };
        Returns: {
          created_at: string;
          expires_at: string;
          grant_id: number;
          note: string;
        }[];
      };
      pilates_end_membership: {
        Args: { p_last_day: string; p_membership: string };
        Returns: undefined;
      };
      pilates_enroll: {
        Args: {
          p_client: string;
          p_kind: Database["public"]["Enums"]["enrollment_kind"];
          p_session: string;
        };
        Returns: string;
      };
      pilates_ensure_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          day: string;
          problem: string;
          template_id: string;
        }[];
      };
      pilates_grant_makeup: {
        Args: { p_client: string; p_note: string };
        Returns: number;
      };
      pilates_monthly_status: {
        Args: { p_month: string };
        Returns: {
          classes_per_week: number;
          client_id: string;
          client_name: string;
          ends_on: string;
          monthly_price_cents: number;
          paid_cents: number;
          payment_id: string;
          plan_id: string;
          price_reason: string;
          product_name: string;
          starts_on: string;
        }[];
      };
      pilates_months_grid: {
        Args: { p_from: string; p_to: string };
        Returns: {
          client_id: string;
          client_name: string;
          due_on: string;
          month: string;
          paid_cents: number;
          payment_id: string;
          plan_id: string;
          price_cents: number;
          product_name: string;
          status: string;
        }[];
      };
      pilates_overdue_stats: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      pilates_pay_months: {
        Args: {
          p_client: string;
          p_method: Database["public"]["Enums"]["payment_method"];
          p_months: string[];
          p_note: string;
          p_paid_on: string;
        };
        Returns: string[];
      };
      pilates_plan_check: {
        Args: { p_client: string };
        Returns: {
          action: string;
          plan_classes: number;
          plan_ends_on: string;
          plan_id: string;
          plan_price_cents: number;
          product_id: string;
          product_name: string;
          product_price_cents: number;
          spots: number;
          suggest_from: string;
        }[];
      };
      pilates_plan_set: {
        Args: {
          p_client: string;
          p_from: string;
          p_price_cents: number;
          p_product: string;
          p_reason: string;
        };
        Returns: string;
      };
      pilates_session_create: {
        Args: {
          p_capacity: number;
          p_duration: number;
          p_resource: string;
          p_service: string;
          p_staff: string;
          p_starts: string;
        };
        Returns: string;
      };
      pilates_set_attendance: {
        Args: {
          p_enrollment: string;
          p_status: Database["public"]["Enums"]["enrollment_status"];
        };
        Returns: undefined;
      };
      pilates_update_session: {
        Args: { p_capacity: number; p_session: string; p_staff: string };
        Returns: undefined;
      };
      pilates_void_makeup: {
        Args: { p_grant: number; p_note: string };
        Returns: undefined;
      };
      pilates_waitlist_accept: {
        Args: { p_entry: string };
        Returns: undefined;
      };
      pilates_waitlist_add: {
        Args: { p_client: string; p_session: string; p_template: string };
        Returns: string;
      };
      pilates_waitlist_cancel: {
        Args: { p_entry: string };
        Returns: undefined;
      };
      portal_available_slots: {
        Args: { p_day: string; p_service: string; p_staff: string };
        Returns: {
          starts_at: string;
        }[];
      };
      portal_book: {
        Args: { p_service: string; p_staff: string; p_starts_at: string };
        Returns: string;
      };
      portal_booking_pay_info: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      portal_booking_payment: {
        Args: { p_appointment: string };
        Returns: Json;
      };
      portal_cancel: { Args: { p_appointment: string }; Returns: undefined };
      portal_exercise_plans: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      portal_invoice_pdf: {
        Args: { p_invoice: string };
        Returns: {
          company_id: number;
          document_id: number;
        }[];
      };
      portal_is_open: { Args: Record<PropertyKey, never>; Returns: boolean };
      portal_me: {
        Args: Record<PropertyKey, never>;
        Returns: {
          birth_date: string;
          cancel_cutoff_hours: number;
          email: string;
          full_name: string;
          is_open: boolean;
          phone_e164: string;
        }[];
      };
      portal_message_prefs: {
        Args: Record<PropertyKey, never>;
        Returns: {
          granted: boolean;
          purpose: Database["public"]["Enums"]["consent_purpose"];
          updated_at: string;
        }[];
      };
      portal_my_appointments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          can_change: boolean;
          ends_at: string;
          id: string;
          service_id: string;
          service_name: string;
          staff_name: string;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
        }[];
      };
      portal_online_payment: { Args: { p_id: string }; Returns: Json };
      portal_online_payments_open: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      portal_packs: { Args: Record<PropertyKey, never>; Returns: Json };
      portal_payables: { Args: Record<PropertyKey, never>; Returns: Json };
      portal_payment_history: {
        Args: { p_limit?: number };
        Returns: {
          amount_cents: number;
          invoice_id: string;
          invoice_number: string;
          invoice_pdf: boolean;
          kind: Database["public"]["Enums"]["payment_kind"];
          label: string;
          method: Database["public"]["Enums"]["payment_method"];
          paid_on: string;
          payment_id: string;
          period_month: string;
        }[];
      };
      portal_payment_start: {
        Args: { p_keys: string[]; p_method: string; p_provider: string };
        Returns: Json;
      };
      portal_pilates_book: {
        Args: {
          p_kind: Database["public"]["Enums"]["enrollment_kind"];
          p_session: string;
        };
        Returns: string;
      };
      portal_pilates_cancel: {
        Args: { p_enrollment: string };
        Returns: Database["public"]["Enums"]["enrollment_status"];
      };
      portal_pilates_credits: {
        Args: Record<PropertyKey, never>;
        Returns: {
          expires_at: string;
        }[];
      };
      portal_pilates_mine: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_name: string;
          ends_at: string;
          enrollment_id: string;
          instructor: string;
          kind: Database["public"]["Enums"]["enrollment_kind"];
          on_time_until: string;
          room: string;
          session_id: string;
          starts_at: string;
        }[];
      };
      portal_pilates_plan: { Args: Record<PropertyKey, never>; Returns: Json };
      portal_pilates_sessions: {
        Args: { p_from: string; p_to: string };
        Returns: {
          can_makeup: boolean;
          class_name: string;
          ends_at: string;
          enrolled: boolean;
          free_spots: number;
          instructor: string;
          is_open: boolean;
          room: string;
          session_id: string;
          starts_at: string;
          waiting: boolean;
        }[];
      };
      portal_pilates_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cancel_notice_hours: number;
          has_fixed: boolean;
          trial_used: boolean;
        }[];
      };
      portal_pilates_waitlist: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_name: string;
          entry_id: string;
          offer_expires_at: string;
          session_starts_at: string;
          status: Database["public"]["Enums"]["waitlist_status"];
        }[];
      };
      portal_pilates_waitlist_answer: {
        Args: { p_accept: boolean; p_entry: string };
        Returns: undefined;
      };
      portal_pilates_waitlist_join: {
        Args: { p_session: string };
        Returns: string;
      };
      portal_preview_services: {
        Args: Record<PropertyKey, never>;
        Returns: {
          audience: string;
          discipline: string;
          duration_min: number;
          id: string;
          name: string;
          price_cents: number;
          requires_confirmation: boolean;
          staff: Json;
        }[];
      };
      portal_preview_slots: {
        Args: { p_day: string; p_service: string; p_staff: string };
        Returns: {
          starts_at: string;
        }[];
      };
      portal_questionnaire: { Args: { p_appointment: string }; Returns: Json };
      portal_questionnaire_submit: {
        Args: { p_answers: Json; p_appointment: string };
        Returns: undefined;
      };
      portal_questionnaires: {
        Args: Record<PropertyKey, never>;
        Returns: {
          appointment_id: string;
          reviewed: boolean;
          service_name: string;
          starts_at: string;
          submitted_at: string;
          template_name: string;
        }[];
      };
      portal_register: {
        Args: {
          p_birth_date: string;
          p_full_name: string;
          p_phone_e164: string;
        };
        Returns: string;
      };
      portal_reschedule: {
        Args: { p_appointment: string; p_staff: string; p_starts_at: string };
        Returns: undefined;
      };
      portal_services: {
        Args: Record<PropertyKey, never>;
        Returns: {
          discipline: string;
          duration_min: number;
          id: string;
          name: string;
          price_cents: number;
          requires_confirmation: boolean;
          staff: Json;
        }[];
      };
      portal_set_message_pref: {
        Args: {
          p_granted: boolean;
          p_purpose: Database["public"]["Enums"]["consent_purpose"];
        };
        Returns: undefined;
      };
      product_stock_add: {
        Args: {
          p_kind: string;
          p_product: string;
          p_qty: number;
          p_reason?: string;
          p_unit_cost_cents?: number;
        };
        Returns: string;
      };
      products_stock: {
        Args: Record<PropertyKey, never>;
        Returns: {
          exemption_code: string;
          id: string;
          is_active: boolean;
          last_move_at: string;
          min_stock: number;
          name: string;
          price_cents: number;
          reference: string;
          stock: number;
          vat_percent: number;
        }[];
      };
      pt_national_holidays: {
        Args: { p_year: number };
        Returns: {
          day: string;
          name: string;
        }[];
      };
      push_send_test: { Args: Record<PropertyKey, never>; Returns: number };
      push_subscribe: {
        Args: {
          p_auth: string;
          p_device: string;
          p_endpoint: string;
          p_p256dh: string;
        };
        Returns: undefined;
      };
      push_unsubscribe: { Args: { p_endpoint: string }; Returns: undefined };
      reminder_reply: {
        Args: { p_action: string; p_code: string };
        Returns: string;
      };
      reminder_reply_info: {
        Args: { p_code: string };
        Returns: {
          cutoff_hours: number;
          late: boolean;
          makeup: boolean;
          starts_at: string;
          state: string;
          what: string;
        }[];
      };
      report_activity: {
        Args: { p_from: string; p_to: string };
        Returns: Json;
      };
      report_finance: { Args: { p_from: string; p_to: string }; Returns: Json };
      report_margins: { Args: { p_from: string; p_to: string }; Returns: Json };
      report_occupancy: {
        Args: { p_from: string; p_staff?: string; p_to: string };
        Returns: Json;
      };
      reset_staff_pin: { Args: { p_staff: string }; Returns: undefined };
      sale_checkout: {
        Args: {
          p_client: string;
          p_delivery: string;
          p_invoice: boolean;
          p_lines: Json;
          p_method: string;
          p_paid_on: string;
        };
        Returns: Json;
      };
      sale_context: {
        Args: { p_appt: string; p_client: string };
        Returns: Json;
      };
      sale_draft_close: {
        Args: { p_id: string; p_state: string };
        Returns: boolean;
      };
      sale_draft_save: {
        Args: { p_client: string; p_lines: Json; p_method?: string };
        Returns: string;
      };
      sale_drafts_open: {
        Args: { p_client?: string };
        Returns: {
          client_id: string;
          client_name: string;
          id: string;
          lines: Json;
          method: string;
          total_cents: number;
          updated_at: string;
          updated_by_name: string;
        }[];
      };
      set_my_pin: { Args: { p_pin: string }; Returns: undefined };
      set_service_links: {
        Args: { p_rooms: string[]; p_service_id: string; p_staff: string[] };
        Returns: undefined;
      };
      set_staff_overrides: {
        Args: { p_overrides: Json; p_staff_id: string };
        Returns: undefined;
      };
      set_staff_services_rooms: {
        Args: { p_rooms: string[]; p_services: string[]; p_staff_id: string };
        Returns: undefined;
      };
      set_staff_site: {
        Args: {
          p_bio?: string;
          p_show: boolean;
          p_staff: string;
          p_title: string;
        };
        Returns: undefined;
      };
      set_working_hours: {
        Args: { p_hours: Json; p_staff_id: string };
        Returns: undefined;
      };
      site_articles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body: string;
          discipline_name: string;
          discipline_slug: string;
          id: string;
          published_on: string;
          slug: string;
          summary: string;
          title: string;
        }[];
      };
      site_callback_request: {
        Args: {
          p_consent: boolean;
          p_name: string;
          p_phone: string;
          p_preferred: string;
          p_slug: string;
        };
        Returns: undefined;
      };
      site_closures: {
        Args: Record<PropertyKey, never>;
        Returns: {
          day: string;
          holiday: boolean;
        }[];
      };
      site_current_promotions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body: string;
          ends_on: string;
          id: string;
          starts_on: string;
          title: string;
        }[];
      };
      site_disciplines: {
        Args: Record<PropertyKey, never>;
        Returns: {
          approach: string;
          description: string;
          for_whom: string;
          id: string;
          name: string;
          short_label: string;
          slug: string;
        }[];
      };
      site_faqs: {
        Args: Record<PropertyKey, never>;
        Returns: {
          answer: string;
          id: string;
          question: string;
          slug: string;
        }[];
      };
      site_google_reviews: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      site_highlights: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body: string;
          id: string;
          title: string;
        }[];
      };
      site_info: {
        Args: Record<PropertyKey, never>;
        Returns: {
          address: string;
          city: string;
          company_name: string;
          email: string;
          ers_number: string;
          maps_url: string;
          nif: string;
          opening_hours: string;
          phone_e164: string;
          pilates_info: string;
          postal_code: string;
        }[];
      };
      site_insurers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          kind: string;
          name: string;
        }[];
      };
      site_next_slot: { Args: { p_slug: string }; Returns: string };
      site_photo_file: {
        Args: { p_id: string };
        Returns: {
          content: string;
          mime: string;
        }[];
      };
      site_photos: {
        Args: Record<PropertyKey, never>;
        Returns: {
          alt: string;
          height: number;
          id: string;
          slug: string;
          width: number;
        }[];
      };
      site_pilates_classes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          capacity: number;
          duration_min: number;
          free_spots: number;
          id: string;
          instructor: string;
          name: string;
          start_time: string;
          starts_on: string;
          weekday: number;
        }[];
      };
      site_team: {
        Args: Record<PropertyKey, never>;
        Returns: {
          bio: string;
          booking_staff: string;
          name: string;
          photo_id: string;
          specialties: string[];
          title: string;
        }[];
      };
      site_visit_add: {
        Args: {
          p_device: string;
          p_kind: string;
          p_path: string;
          p_source: string;
        };
        Returns: undefined;
      };
      site_visit_stats: {
        Args: { p_from: string; p_to: string };
        Returns: Json;
      };
      staff_cost_set: {
        Args: {
          p_amount_cents: number;
          p_from: string;
          p_kind: string;
          p_note: string;
          p_staff: string;
        };
        Returns: string;
      };
      staff_cost_stop: {
        Args: { p_last_month: string; p_staff: string };
        Returns: undefined;
      };
      survey_answer: {
        Args: { p_answers: Json; p_code: string };
        Returns: string;
      };
      survey_info: {
        Args: { p_code: string };
        Returns: {
          questions: Json;
          score: number;
          state: string;
        }[];
      };
      survey_results: { Args: { p_from: string; p_to: string }; Returns: Json };
      winback_stats: { Args: Record<PropertyKey, never>; Returns: Json };
    };
    Enums: {
      appointment_source: "staff" | "portal" | "link";
      appointment_status:
        | "pending"
        | "confirmed"
        | "arrived"
        | "completed"
        | "no_show"
        | "cancelled_on_time"
        | "cancelled_late";
      booking_waitlist_status: "open" | "booked" | "removed";
      campaign_audience: "all" | "recent" | "lapsed" | "pilates";
      campaign_status: "draft" | "sent";
      class_session_status: "scheduled" | "cancelled";
      clinical_entry_kind:
        | "anamnesis"
        | "assessment"
        | "session"
        | "reassessment"
        | "note"
        | "discharge";
      clock_kind: "in" | "out" | "break_start" | "break_end";
      consent_purpose:
        | "reminders"
        | "marketing_sms"
        | "marketing_email"
        | "surveys"
        | "photos";
      consent_source: "reception" | "paper" | "portal" | "import" | "link";
      enrollment_kind: "fixed" | "single" | "makeup" | "trial";
      enrollment_status:
        | "booked"
        | "attended"
        | "no_show"
        | "cancelled_on_time"
        | "cancelled_late"
        | "withdrawn"
        | "session_cancelled";
      leave_kind:
        | "vacation"
        | "sick"
        | "justified"
        | "unjustified"
        | "family"
        | "training"
        | "other";
      leave_status: "pending" | "approved" | "rejected" | "cancelled";
      message_channel: "sms" | "email" | "push";
      message_kind:
        | "reminder"
        | "class_reminder"
        | "waitlist_offer"
        | "test"
        | "booking_created"
        | "booking_changed"
        | "booking_cancelled"
        | "staff_booking"
        | "campaign"
        | "survey"
        | "winback"
        | "staff_alert"
        | "pilates_overdue";
      message_status:
        "queued" | "sending" | "sent" | "failed" | "skipped" | "test";
      online_booking: "staff_only" | "existing_clients" | "everyone";
      payment_kind:
        | "pilates_monthly"
        | "pilates_single"
        | "pilates_adjustment"
        | "other"
        | "appointment"
        | "pack"
        | "product";
      payment_method:
        "cash" | "mbway" | "card" | "transfer" | "other" | "mb_reference";
      pilates_product_kind: "monthly" | "single" | "trial" | "adjustment";
      resource_type: "treatment_room" | "studio" | "gym" | "sauna" | "other";
      waitlist_status:
        | "waiting"
        | "offered"
        | "accepted"
        | "declined"
        | "expired"
        | "cancelled";
      waitlist_urgency: "very_urgent" | "urgent" | "normal" | "low";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      appointment_source: ["staff", "portal", "link"],
      appointment_status: [
        "pending",
        "confirmed",
        "arrived",
        "completed",
        "no_show",
        "cancelled_on_time",
        "cancelled_late",
      ],
      booking_waitlist_status: ["open", "booked", "removed"],
      campaign_audience: ["all", "recent", "lapsed", "pilates"],
      campaign_status: ["draft", "sent"],
      class_session_status: ["scheduled", "cancelled"],
      clinical_entry_kind: [
        "anamnesis",
        "assessment",
        "session",
        "reassessment",
        "note",
        "discharge",
      ],
      clock_kind: ["in", "out", "break_start", "break_end"],
      consent_purpose: [
        "reminders",
        "marketing_sms",
        "marketing_email",
        "surveys",
        "photos",
      ],
      consent_source: ["reception", "paper", "portal", "import", "link"],
      enrollment_kind: ["fixed", "single", "makeup", "trial"],
      enrollment_status: [
        "booked",
        "attended",
        "no_show",
        "cancelled_on_time",
        "cancelled_late",
        "withdrawn",
        "session_cancelled",
      ],
      leave_kind: [
        "vacation",
        "sick",
        "justified",
        "unjustified",
        "family",
        "training",
        "other",
      ],
      leave_status: ["pending", "approved", "rejected", "cancelled"],
      message_channel: ["sms", "email", "push"],
      message_kind: [
        "reminder",
        "class_reminder",
        "waitlist_offer",
        "test",
        "booking_created",
        "booking_changed",
        "booking_cancelled",
        "staff_booking",
        "campaign",
        "survey",
        "winback",
        "staff_alert",
        "pilates_overdue",
      ],
      message_status: [
        "queued",
        "sending",
        "sent",
        "failed",
        "skipped",
        "test",
      ],
      online_booking: ["staff_only", "existing_clients", "everyone"],
      payment_kind: [
        "pilates_monthly",
        "pilates_single",
        "pilates_adjustment",
        "other",
        "appointment",
        "pack",
        "product",
      ],
      payment_method: [
        "cash",
        "mbway",
        "card",
        "transfer",
        "other",
        "mb_reference",
      ],
      pilates_product_kind: ["monthly", "single", "trial", "adjustment"],
      resource_type: ["treatment_room", "studio", "gym", "sauna", "other"],
      waitlist_status: [
        "waiting",
        "offered",
        "accepted",
        "declined",
        "expired",
        "cancelled",
      ],
      waitlist_urgency: ["very_urgent", "urgent", "normal", "low"],
    },
  },
} as const;
