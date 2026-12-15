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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      allowed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      email_recipients: {
        Row: {
          active: boolean
          created_at: string
          email: string
          id: string
          last_sent_at: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          id?: string
          last_sent_at?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          id?: string
          last_sent_at?: string | null
        }
        Relationships: []
      }
      household_rules: {
        Row: {
          allowed_sources: Json
          created_at: string
          default_servings: number
          dinners_per_week: number
          extra_notes: string
          field_order: string[]
          forbidden_ingredients: string[]
          id: string
          lock_weeks: boolean
          low_calorie_threshold: number
          max_ai_recipes: number
          max_calories_per_serving: number
          max_external_recipes: number
          max_favorite_recipes: number
          max_fish_per_week: number
          max_same_protein_per_week: number
          min_low_calorie_per_week: number
          min_protein_grams: number
          min_vegetarian_per_week: number
          newsletter_enabled: boolean
          newsletter_hour: number
          newsletter_weekday: number
          target_calories_per_serving: number
          updated_at: string
          weekday_max_minutes: number
          weekday_min_minutes: number
          weekend_start_day: number
        }
        Insert: {
          allowed_sources?: Json
          created_at?: string
          default_servings?: number
          dinners_per_week?: number
          extra_notes?: string
          field_order?: string[]
          forbidden_ingredients?: string[]
          id?: string
          lock_weeks?: boolean
          low_calorie_threshold?: number
          max_ai_recipes?: number
          max_calories_per_serving?: number
          max_external_recipes?: number
          max_favorite_recipes?: number
          max_fish_per_week?: number
          max_same_protein_per_week?: number
          min_low_calorie_per_week?: number
          min_protein_grams?: number
          min_vegetarian_per_week?: number
          newsletter_enabled?: boolean
          newsletter_hour?: number
          newsletter_weekday?: number
          target_calories_per_serving?: number
          updated_at?: string
          weekday_max_minutes?: number
          weekday_min_minutes?: number
          weekend_start_day?: number
        }
        Update: {
          allowed_sources?: Json
          created_at?: string
          default_servings?: number
          dinners_per_week?: number
          extra_notes?: string
          field_order?: string[]
          forbidden_ingredients?: string[]
          id?: string
          lock_weeks?: boolean
          low_calorie_threshold?: number
          max_ai_recipes?: number
          max_calories_per_serving?: number
          max_external_recipes?: number
          max_favorite_recipes?: number
          max_fish_per_week?: number
          max_same_protein_per_week?: number
          min_low_calorie_per_week?: number
          min_protein_grams?: number
          min_vegetarian_per_week?: number
          newsletter_enabled?: boolean
          newsletter_hour?: number
          newsletter_weekday?: number
          target_calories_per_serving?: number
          updated_at?: string
          weekday_max_minutes?: number
          weekday_min_minutes?: number
          weekend_start_day?: number
        }
        Relationships: []
      }
      menu_items: {
        Row: {
          created_at: string
          day_index: number
          id: string
          is_weekend: boolean
          menu_id: string
          recipe_id: string
        }
        Insert: {
          created_at?: string
          day_index: number
          id?: string
          is_weekend?: boolean
          menu_id: string
          recipe_id: string
        }
        Update: {
          created_at?: string
          day_index?: number
          id?: string
          is_weekend?: boolean
          menu_id?: string
          recipe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_menu_id_fkey"
            columns: ["menu_id"]
            isOneToOne: false
            referencedRelation: "weekly_menus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_favorites: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string
          recipe_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          recipe_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          recipe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_favorites_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: true
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          calories_per_serving: number
          created_at: string
          description: string
          difficulty: string
          id: string
          ingredients: Json
          is_ai: boolean
          is_vegetarian: boolean
          protein_grams: number
          protein_source: string
          servings: number
          source: string
          source_name: string
          source_url: string | null
          steps: string[]
          tags: string[]
          time_minutes: number
          title: string
          updated_at: string
        }
        Insert: {
          calories_per_serving?: number
          created_at?: string
          description?: string
          difficulty?: string
          id?: string
          ingredients?: Json
          is_ai?: boolean
          is_vegetarian?: boolean
          protein_grams?: number
          protein_source?: string
          servings?: number
          source?: string
          source_name?: string
          source_url?: string | null
          steps?: string[]
          tags?: string[]
          time_minutes?: number
          title: string
          updated_at?: string
        }
        Update: {
          calories_per_serving?: number
          created_at?: string
          description?: string
          difficulty?: string
          id?: string
          ingredients?: Json
          is_ai?: boolean
          is_vegetarian?: boolean
          protein_grams?: number
          protein_source?: string
          servings?: number
          source?: string
          source_name?: string
          source_url?: string | null
          steps?: string[]
          tags?: string[]
          time_minutes?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      weekly_menus: {
        Row: {
          created_at: string
          id: string
          locked_at: string | null
          newsletter_sent_at: string | null
          note: string | null
          rules_fingerprint: string | null
          status: string
          week_number: number
          week_start: string
          year: number
        }
        Insert: {
          created_at?: string
          id?: string
          locked_at?: string | null
          newsletter_sent_at?: string | null
          note?: string | null
          rules_fingerprint?: string | null
          status?: string
          week_number: number
          week_start: string
          year: number
        }
        Update: {
          created_at?: string
          id?: string
          locked_at?: string | null
          newsletter_sent_at?: string | null
          note?: string | null
          rules_fingerprint?: string | null
          status?: string
          week_number?: number
          week_start?: string
          year?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
