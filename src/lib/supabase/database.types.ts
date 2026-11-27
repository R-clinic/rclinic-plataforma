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
      appointments: {
        Row: {
          allow_outside_hours: boolean;
          allow_overlap: boolean;
          cancel_reason: string | null;
          cancelled_at: string | null;
          client_id: string;
          created_at: string;
          created_by: string | null;
          discount_cents: number;
          ends_at: string;
          id: string;
          internal_note: string | null;
          price_cents: number | null;
          rescheduled_from_id: string | null;
          resource_id: string | null;
          service_id: string;
          source: Database["public"]["Enums"]["appointment_source"];
          staff_id: string;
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
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          discount_cents?: number;
          ends_at: string;
          id?: string;
          internal_note?: string | null;
          price_cents?: number | null;
          rescheduled_from_id?: string | null;
          resource_id?: string | null;
          service_id: string;
          source?: Database["public"]["Enums"]["appointment_source"];
          staff_id: string;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
        };
        Update: {
          allow_outside_hours?: boolean;
          allow_overlap?: boolean;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          discount_cents?: number;
          ends_at?: string;
          id?: string;
          internal_note?: string | null;
          price_cents?: number | null;
          rescheduled_from_id?: string | null;
          resource_id?: string | null;
          service_id?: string;
          source?: Database["public"]["Enums"]["appointment_source"];
          staff_id?: string;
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
            foreignKeyName: "appointments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff_members";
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
      clients: {
        Row: {
          agenda_note: string | null;
          billing_address: string | null;
          billing_name: string | null;
          birth_date: string | null;
          city: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          legacy_ref: string | null;
          nif: string | null;
          phone_alt_e164: string | null;
          phone_e164: string | null;
          postal_code: string | null;
          preferred_staff_id: string | null;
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
          email?: string | null;
          full_name: string;
          id?: string;
          is_active?: boolean;
          legacy_ref?: string | null;
          nif?: string | null;
          phone_alt_e164?: string | null;
          phone_e164?: string | null;
          postal_code?: string | null;
          preferred_staff_id?: string | null;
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
          email?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          legacy_ref?: string | null;
          nif?: string | null;
          phone_alt_e164?: string | null;
          phone_e164?: string | null;
          postal_code?: string | null;
          preferred_staff_id?: string | null;
          source?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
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
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          reason: string;
        };
        Update: {
          day?: string;
          reason?: string;
        };
        Relationships: [];
      };
      disciplines: {
        Row: {
          id: string;
          is_active: boolean;
          name: string;
          short_label: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          is_active?: boolean;
          name: string;
          short_label: string;
          sort?: number;
        };
        Update: {
          id?: string;
          is_active?: boolean;
          name?: string;
          short_label?: string;
          sort?: number;
        };
        Relationships: [];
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
      portal_settings: {
        Row: {
          cancel_cutoff_hours: number;
          id: boolean;
          is_open: boolean;
          max_days_ahead: number;
          max_future_bookings: number;
          min_age_years: number;
          min_lead_minutes: number;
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
          updated_at?: string;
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
          id: string;
          is_system: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          is_system?: boolean;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_system?: boolean;
          name?: string;
        };
        Relationships: [];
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
          annual_leave_days: number | null;
          calendar_color: string;
          created_at: string;
          display_name: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role_id: string;
          show_on_site: boolean;
          site_title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          annual_leave_days?: number | null;
          calendar_color?: string;
          created_at?: string;
          display_name: string;
          email: string;
          full_name: string;
          id?: string;
          is_active?: boolean;
          role_id: string;
          show_on_site?: boolean;
          site_title?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          annual_leave_days?: number | null;
          calendar_color?: string;
          created_at?: string;
          display_name?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role_id?: string;
          show_on_site?: boolean;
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
      auth_requires_mfa: { Args: Record<PropertyKey, never>; Returns: boolean };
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
      login_locked_until: { Args: { p_email_hash: string }; Returns: string };
      login_register_attempt: {
        Args: { p_email_hash: string; p_success: boolean };
        Returns: string;
      };
      my_permissions: { Args: Record<PropertyKey, never>; Returns: string[] };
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
      portal_cancel: { Args: { p_appointment: string }; Returns: undefined };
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
      reset_staff_pin: { Args: { p_staff: string }; Returns: undefined };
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
        Args: { p_show: boolean; p_staff: string; p_title: string };
        Returns: undefined;
      };
      set_working_hours: {
        Args: { p_hours: Json; p_staff_id: string };
        Returns: undefined;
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
          id: string;
          name: string;
          short_label: string;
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
      site_team: {
        Args: Record<PropertyKey, never>;
        Returns: {
          name: string;
          specialties: string[];
          title: string;
        }[];
      };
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
      clock_kind: "in" | "out" | "break_start" | "break_end";
      leave_kind:
        | "vacation"
        | "sick"
        | "justified"
        | "unjustified"
        | "family"
        | "training"
        | "other";
      leave_status: "pending" | "approved" | "rejected" | "cancelled";
      online_booking: "staff_only" | "existing_clients" | "everyone";
      resource_type: "treatment_room" | "studio" | "gym" | "sauna" | "other";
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
      clock_kind: ["in", "out", "break_start", "break_end"],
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
      online_booking: ["staff_only", "existing_clients", "everyone"],
      resource_type: ["treatment_room", "studio", "gym", "sauna", "other"],
    },
  },
} as const;
