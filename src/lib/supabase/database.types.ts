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
          calendar_color: string;
          created_at: string;
          display_name: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role_id: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          calendar_color?: string;
          created_at?: string;
          display_name: string;
          email: string;
          full_name: string;
          id?: string;
          is_active?: boolean;
          role_id: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          calendar_color?: string;
          created_at?: string;
          display_name?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role_id?: string;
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
      time_off: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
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
          period: unknown;
          reason: string;
          resource_id?: string | null;
          staff_id?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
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
      set_working_hours: {
        Args: { p_hours: Json; p_staff_id: string };
        Returns: undefined;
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
      online_booking: ["staff_only", "existing_clients", "everyone"],
      resource_type: ["treatment_room", "studio", "gym", "sauna", "other"],
    },
  },
} as const;
