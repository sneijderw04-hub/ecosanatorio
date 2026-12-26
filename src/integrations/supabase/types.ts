export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      blocked_dates: {
        Row: {
          created_at: string
          date: string
          id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          reason?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          reason?: string
        }
        Relationships: []
      }
      patient_files: {
        Row: {
          description: string
          file_name: string
          id: string
          kind: string
          mime_type: string
          patient_id: string
          size_bytes: number
          storage_path: string
          title: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          file_name?: string
          id?: string
          kind?: string
          mime_type?: string
          patient_id: string
          size_bytes?: number
          storage_path: string
          title?: string
          uploaded_at?: string
        }
        Update: {
          description?: string
          file_name?: string
          id?: string
          kind?: string
          mime_type?: string
          patient_id?: string
          size_bytes?: number
          storage_path?: string
          title?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_files_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_history: {
        Row: {
          created_at: string
          diagnosis: string
          id: string
          observations: string
          patient_name: string
          patient_phone: string
          report_data: Json | null
          report_file_id: string | null
          study_date: string
          study_id: string | null
          study_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          diagnosis?: string
          id?: string
          observations?: string
          patient_name?: string
          patient_phone?: string
          report_data?: Json | null
          report_file_id?: string | null
          study_date: string
          study_id?: string | null
          study_name?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          diagnosis?: string
          id?: string
          observations?: string
          patient_name?: string
          patient_phone?: string
          report_data?: Json | null
          report_file_id?: string | null
          study_date?: string
          study_id?: string | null
          study_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_history_report_file_id_fkey"
            columns: ["report_file_id"]
            isOneToOne: false
            referencedRelation: "patient_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_history_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "study_types"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          order_number: number
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          order_number?: number
          phone: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          order_number?: number
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      reservations: {
        Row: {
          attended_at: string | null
          created_at: string
          date: string
          id: string
          intake_at: string | null
          manage_token: string
          notes: string
          patient_email: string
          patient_name: string
          patient_phone: string
          queue_number: number | null
          slot_time: string
          status: string
          study_id: string | null
        }
        ComputedFields: never
        Insert: {
          attended_at?: string | null
          created_at?: string
          date: string
          id?: string
          intake_at?: string | null
          manage_token?: string
          notes?: string
          patient_email: string
          patient_name: string
          patient_phone?: string
          queue_number?: number | null
          slot_time: string
          status?: string
          study_id?: string | null
        }
        Update: {
          attended_at?: string | null
          created_at?: string
          date?: string
          id?: string
          intake_at?: string | null
          manage_token?: string
          notes?: string
          patient_email?: string
          patient_name?: string
          patient_phone?: string
          queue_number?: number | null
          slot_time?: string
          status?: string
          study_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "study_types"
            referencedColumns: ["id"]
          },
        ]
      }
      study_types: {
        Row: {
          active: boolean
          created_at: string
          enabled_days: number[]
          id: string
          name: string
          preparation: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          enabled_days?: number[]
          id?: string
          name: string
          preparation?: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          enabled_days?: number[]
          id?: string
          name?: string
          preparation?: string
          sort_order?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weekly_schedule: {
        Row: {
          active: boolean
          end_time: string
          interval_minutes: number
          start_time: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          end_time: string
          interval_minutes?: number
          start_time: string
          weekday: number
        }
        Update: {
          active?: boolean
          end_time?: string
          interval_minutes?: number
          start_time?: string
          weekday?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
    },
  },
} as const
