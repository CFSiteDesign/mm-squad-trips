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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      advisor_enquiries: {
        Row: {
          contact_method: string
          contact_value: string
          created_at: string
          id: string
          note: string | null
          source: string
          trip_name: string | null
          trip_slug: string | null
        }
        ComputedFields: never
        Insert: {
          contact_method: string
          contact_value: string
          created_at?: string
          id?: string
          note?: string | null
          source?: string
          trip_name?: string | null
          trip_slug?: string | null
        }
        Update: {
          contact_method?: string
          contact_value?: string
          created_at?: string
          id?: string
          note?: string | null
          source?: string
          trip_name?: string | null
          trip_slug?: string | null
        }
        Relationships: []
      }
      app_config: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      booking_refunds: {
        Row: {
          amount_cents: number
          booking_ref: string | null
          choice: string
          created_at: string
          days_to_go: number | null
          departure_date: string | null
          id: string
          key_seq: number
          last_error: string | null
          plan: NonNullable<Json>
          refunded_cents: number
          status: string
          stripe_session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          booking_ref?: string | null
          choice: string
          created_at?: string
          days_to_go?: number | null
          departure_date?: string | null
          id?: string
          key_seq?: number
          last_error?: string | null
          plan?: NonNullable<Json>
          refunded_cents?: number
          status: string
          stripe_session_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_ref?: string | null
          choice?: string
          created_at?: string
          days_to_go?: number | null
          departure_date?: string | null
          id?: string
          key_seq?: number
          last_error?: string | null
          plan?: NonNullable<Json>
          refunded_cents?: number
          status?: string
          stripe_session_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_sheets: {
        Row: {
          booking_ref: string
          content_type: string | null
          drive_url: string | null
          file_name: string
          file_path: string | null
          id: string
          size_bytes: number | null
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          booking_ref: string
          content_type?: string | null
          drive_url?: string | null
          file_name: string
          file_path?: string | null
          id?: string
          size_bytes?: number | null
          uploaded_at?: string
        }
        Update: {
          booking_ref?: string
          content_type?: string | null
          drive_url?: string | null
          file_name?: string
          file_path?: string | null
          id?: string
          size_bytes?: number | null
          uploaded_at?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          additional_travelers: Json | null
          advisor_ref: string | null
          amount_paid: number | null
          balance_amount: number | null
          balance_attempts: number
          balance_charged_at: string | null
          balance_due_date: string | null
          balance_heads_up_sent_at: string | null
          balance_last_error: string | null
          balance_next_attempt_at: string | null
          balance_status: string | null
          booking_ref: string | null
          booking_type: string | null
          created_at: string
          day_by_day_sent_at: string | null
          departure_id: string | null
          discount_amount: number | null
          discount_code_id: string | null
          final_price: number | null
          friend_names_mentioned: string | null
          group_id: string | null
          group_members: string[] | null
          group_size: number
          id: string
          klaviyo_last_error: string | null
          klaviyo_synced_at: string | null
          lead_age: number | null
          lead_country: string | null
          lead_email: string | null
          lead_name: string | null
          lead_phone: string | null
          lead_solo: boolean | null
          lead_source: string | null
          original_price: number | null
          payment_type: string | null
          reminder_7d_sent_at: string | null
          spot_number: number
          staff_recommendation: string | null
          status: string
          stripe_balance_payment_intent_id: string | null
          stripe_balance_refund_id: string | null
          stripe_customer_id: string | null
          stripe_payment_intent_id: string | null
          stripe_payment_method_id: string | null
          stripe_refund_id: string | null
          stripe_session_id: string
          traveller_mode: string | null
          trip_confirmed_notified_at: string | null
          trip_id: string | null
          underfill_notice_sent_at: string | null
          updated_at: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          whatsapp_opt_in: boolean
          whatsapp_opt_in_at: string | null
        }
        ComputedFields: never
        Insert: {
          additional_travelers?: Json | null
          advisor_ref?: string | null
          amount_paid?: number | null
          balance_amount?: number | null
          balance_attempts?: number
          balance_charged_at?: string | null
          balance_due_date?: string | null
          balance_heads_up_sent_at?: string | null
          balance_last_error?: string | null
          balance_next_attempt_at?: string | null
          balance_status?: string | null
          booking_ref?: string | null
          booking_type?: string | null
          created_at?: string
          day_by_day_sent_at?: string | null
          departure_id?: string | null
          discount_amount?: number | null
          discount_code_id?: string | null
          final_price?: number | null
          friend_names_mentioned?: string | null
          group_id?: string | null
          group_members?: string[] | null
          group_size?: number
          id?: string
          klaviyo_last_error?: string | null
          klaviyo_synced_at?: string | null
          lead_age?: number | null
          lead_country?: string | null
          lead_email?: string | null
          lead_name?: string | null
          lead_phone?: string | null
          lead_solo?: boolean | null
          lead_source?: string | null
          original_price?: number | null
          payment_type?: string | null
          reminder_7d_sent_at?: string | null
          spot_number?: number
          staff_recommendation?: string | null
          status?: string
          stripe_balance_payment_intent_id?: string | null
          stripe_balance_refund_id?: string | null
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_payment_method_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id: string
          traveller_mode?: string | null
          trip_confirmed_notified_at?: string | null
          trip_id?: string | null
          underfill_notice_sent_at?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          whatsapp_opt_in?: boolean
          whatsapp_opt_in_at?: string | null
        }
        Update: {
          additional_travelers?: Json | null
          advisor_ref?: string | null
          amount_paid?: number | null
          balance_amount?: number | null
          balance_attempts?: number
          balance_charged_at?: string | null
          balance_due_date?: string | null
          balance_heads_up_sent_at?: string | null
          balance_last_error?: string | null
          balance_next_attempt_at?: string | null
          balance_status?: string | null
          booking_ref?: string | null
          booking_type?: string | null
          created_at?: string
          day_by_day_sent_at?: string | null
          departure_id?: string | null
          discount_amount?: number | null
          discount_code_id?: string | null
          final_price?: number | null
          friend_names_mentioned?: string | null
          group_id?: string | null
          group_members?: string[] | null
          group_size?: number
          id?: string
          klaviyo_last_error?: string | null
          klaviyo_synced_at?: string | null
          lead_age?: number | null
          lead_country?: string | null
          lead_email?: string | null
          lead_name?: string | null
          lead_phone?: string | null
          lead_solo?: boolean | null
          lead_source?: string | null
          original_price?: number | null
          payment_type?: string | null
          reminder_7d_sent_at?: string | null
          spot_number?: number
          staff_recommendation?: string | null
          status?: string
          stripe_balance_payment_intent_id?: string | null
          stripe_balance_refund_id?: string | null
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_payment_method_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string
          traveller_mode?: string | null
          trip_confirmed_notified_at?: string | null
          trip_id?: string | null
          underfill_notice_sent_at?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          whatsapp_opt_in?: boolean
          whatsapp_opt_in_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_departure_id_fkey"
            columns: ["departure_id"]
            isOneToOne: false
            referencedRelation: "departures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_discount_code_id_fkey"
            columns: ["discount_code_id"]
            isOneToOne: false
            referencedRelation: "discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      departure_events: {
        Row: {
          created_at: string
          departure_id: string
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          departure_id: string
          event_type: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
        }
        Update: {
          created_at?: string
          departure_id?: string
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "departure_events_departure_id_fkey"
            columns: ["departure_id"]
            isOneToOne: false
            referencedRelation: "departures"
            referencedColumns: ["id"]
          },
        ]
      }
      departures: {
        Row: {
          bookable: boolean
          cancelled_at: string | null
          confirmed_at: string | null
          created_at: string
          departure_code: string | null
          departure_date: string
          force_bookable: boolean
          id: string
          min_bookings_to_confirm: number
          owner_code: string | null
          price: number | null
          spots_remaining: number
          status: string
          team_reminder_1d_sent_at: string | null
          team_reminder_7d_sent_at: string | null
          total_spots: number
          trip_id: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          bookable?: boolean
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          departure_code?: string | null
          departure_date: string
          force_bookable?: boolean
          id?: string
          min_bookings_to_confirm?: number
          owner_code?: string | null
          price?: number | null
          spots_remaining?: number
          status?: string
          team_reminder_1d_sent_at?: string | null
          team_reminder_7d_sent_at?: string | null
          total_spots?: number
          trip_id: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          bookable?: boolean
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          departure_code?: string | null
          departure_date?: string
          force_bookable?: boolean
          id?: string
          min_bookings_to_confirm?: number
          owner_code?: string | null
          price?: number | null
          spots_remaining?: number
          status?: string
          team_reminder_1d_sent_at?: string | null
          team_reminder_7d_sent_at?: string | null
          total_spots?: number
          trip_id?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "departures_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_codes: {
        Row: {
          active: boolean
          applicable_months: number[] | null
          applicable_to: string[]
          code: string
          commission_12day: number | null
          commission_7day: number | null
          created_at: string
          creator_email: string | null
          creator_name: string | null
          creator_ref: string | null
          discount_amount: number
          discount_type: string
          expiry_date: string | null
          id: string
          is_creator: boolean
          stack_percent: number | null
          stackable: boolean
          updated_at: string
          usage_limit: number | null
          used_count: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          applicable_months?: number[] | null
          applicable_to?: string[]
          code: string
          commission_12day?: number | null
          commission_7day?: number | null
          created_at?: string
          creator_email?: string | null
          creator_name?: string | null
          creator_ref?: string | null
          discount_amount?: number
          discount_type?: string
          expiry_date?: string | null
          id?: string
          is_creator?: boolean
          stack_percent?: number | null
          stackable?: boolean
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Update: {
          active?: boolean
          applicable_months?: number[] | null
          applicable_to?: string[]
          code?: string
          commission_12day?: number | null
          commission_7day?: number | null
          created_at?: string
          creator_email?: string | null
          creator_name?: string | null
          creator_ref?: string | null
          discount_amount?: number
          discount_type?: string
          expiry_date?: string | null
          id?: string
          is_creator?: boolean
          stack_percent?: number | null
          stackable?: boolean
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          cc: string | null
          created_at: string
          error_message: string | null
          html: string | null
          id: string
          metadata: Json | null
          open_token: string | null
          opened_at: string | null
          provider_message_id: string | null
          recipient_email: string
          status: string
          subject: string | null
          template_name: string
        }
        ComputedFields: never
        Insert: {
          cc?: string | null
          created_at?: string
          error_message?: string | null
          html?: string | null
          id?: string
          metadata?: Json | null
          open_token?: string | null
          opened_at?: string | null
          provider_message_id?: string | null
          recipient_email: string
          status?: string
          subject?: string | null
          template_name?: string
        }
        Update: {
          cc?: string | null
          created_at?: string
          error_message?: string | null
          html?: string | null
          id?: string
          metadata?: Json | null
          open_token?: string | null
          opened_at?: string | null
          provider_message_id?: string | null
          recipient_email?: string
          status?: string
          subject?: string | null
          template_name?: string
        }
        Relationships: []
      }
      klaviyo_outbox: {
        Row: {
          attempts: number
          booking_session: string
          created_at: string
          event: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_session: string
          created_at?: string
          event: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          booking_session?: string
          created_at?: string
          event?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
        }
        Relationships: []
      }
      pricing_calendar: {
        Row: {
          active: boolean
          created_at: string
          id: string
          month: string
          price: number
          strikethrough: number | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          month: string
          price: number
          strikethrough?: number | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          month?: string
          price?: number
          strikethrough?: number | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_calendar_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      prize_draws: {
        Row: {
          booking_id: string | null
          booking_ref: string | null
          bracket: string
          code: string | null
          creator_name: string | null
          drawn_at: string
          entries_in_pool: number | null
          guest_email: string | null
          guest_name: string | null
          id: string
          notified: boolean
          period_end: string
          period_start: string
          trip_days: number | null
          trip_name: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          booking_ref?: string | null
          bracket: string
          code?: string | null
          creator_name?: string | null
          drawn_at?: string
          entries_in_pool?: number | null
          guest_email?: string | null
          guest_name?: string | null
          id?: string
          notified?: boolean
          period_end: string
          period_start: string
          trip_days?: number | null
          trip_name?: string | null
        }
        Update: {
          booking_id?: string | null
          booking_ref?: string | null
          bracket?: string
          code?: string | null
          creator_name?: string | null
          drawn_at?: string
          entries_in_pool?: number | null
          guest_email?: string | null
          guest_name?: string | null
          id?: string
          notified?: boolean
          period_end?: string
          period_start?: string
          trip_days?: number | null
          trip_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prize_draws_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_cap_holds: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          spots: number
          stripe_session_id: string | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          spots: number
          stripe_session_id?: string | null
          trip_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          spots?: number
          stripe_session_id?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_cap_holds_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      squad_bookings: {
        Row: {
          booker_email: string | null
          booker_name: string | null
          created_at: string
          departure_date: string | null
          id: string
          squad_leader_id: string
          stripe_session_id: string
          trip_slug: string | null
        }
        ComputedFields: never
        Insert: {
          booker_email?: string | null
          booker_name?: string | null
          created_at?: string
          departure_date?: string | null
          id?: string
          squad_leader_id: string
          stripe_session_id: string
          trip_slug?: string | null
        }
        Update: {
          booker_email?: string | null
          booker_name?: string | null
          created_at?: string
          departure_date?: string | null
          id?: string
          squad_leader_id?: string
          stripe_session_id?: string
          trip_slug?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "squad_bookings_squad_leader_id_fkey"
            columns: ["squad_leader_id"]
            isOneToOne: false
            referencedRelation: "squad_leaders"
            referencedColumns: ["id"]
          },
        ]
      }
      squad_leaders: {
        Row: {
          access_token: string
          code: string
          created_at: string
          email: string
          id: string
          instagram: string | null
          is_student: boolean
          name: string
          password_hash: string | null
          phone: string
          preferred_month: string | null
          preferred_trip_slug: string | null
          reason: string | null
          reset_token: string | null
          reset_token_expires_at: string | null
          reward_booking_ref: string | null
          society: string | null
          status: string
          university: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          code: string
          created_at?: string
          email: string
          id?: string
          instagram?: string | null
          is_student?: boolean
          name: string
          password_hash?: string | null
          phone: string
          preferred_month?: string | null
          preferred_trip_slug?: string | null
          reason?: string | null
          reset_token?: string | null
          reset_token_expires_at?: string | null
          reward_booking_ref?: string | null
          society?: string | null
          status?: string
          university?: string | null
        }
        Update: {
          access_token?: string
          code?: string
          created_at?: string
          email?: string
          id?: string
          instagram?: string | null
          is_student?: boolean
          name?: string
          password_hash?: string | null
          phone?: string
          preferred_month?: string | null
          preferred_trip_slug?: string | null
          reason?: string | null
          reset_token?: string | null
          reset_token_expires_at?: string | null
          reward_booking_ref?: string | null
          society?: string | null
          status?: string
          university?: string | null
        }
        Relationships: []
      }
      squad_rewards: {
        Row: {
          amount: number
          applied_at: string | null
          balance_cut: number
          booking_id: string | null
          booking_ref: string | null
          created_at: string
          id: string
          last_error: string | null
          mates_at_unlock: number
          refund_due: number
          refunded: number
          squad_leader_id: string
          status: string
          stripe_refund_ids: string[]
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          applied_at?: string | null
          balance_cut?: number
          booking_id?: string | null
          booking_ref?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          mates_at_unlock?: number
          refund_due?: number
          refunded?: number
          squad_leader_id: string
          status?: string
          stripe_refund_ids?: string[]
          tier: string
          updated_at?: string
        }
        Update: {
          amount?: number
          applied_at?: string | null
          balance_cut?: number
          booking_id?: string | null
          booking_ref?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          mates_at_unlock?: number
          refund_due?: number
          refunded?: number
          squad_leader_id?: string
          status?: string
          stripe_refund_ids?: string[]
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "squad_rewards_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "squad_rewards_squad_leader_id_fkey"
            columns: ["squad_leader_id"]
            isOneToOne: false
            referencedRelation: "squad_leaders"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_builder_crew_intros: {
        Row: {
          a: string
          b: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          a: string
          b: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          a?: string
          b?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_builder_crew_intros_a_fkey"
            columns: ["a"]
            isOneToOne: false
            referencedRelation: "trip_builder_requests"
            referencedColumns: ["ref"]
          },
          {
            foreignKeyName: "trip_builder_crew_intros_b_fkey"
            columns: ["b"]
            isOneToOne: false
            referencedRelation: "trip_builder_requests"
            referencedColumns: ["ref"]
          },
        ]
      }
      trip_builder_requests: {
        Row: {
          all_in_match: string | null
          balance_amount: number | null
          balance_paid_at: string | null
          balance_payment_intent: string | null
          balance_session_id: string | null
          balance_url: string | null
          booked_items: NonNullable<Json>
          campaign_ref: string | null
          contact_via: string | null
          countries: string[]
          created_at: string
          crew_note: string | null
          dates_flex: string | null
          days: number | null
          deposit_amount: number
          deposit_paid_at: string | null
          deposit_payment_intent: string | null
          deposit_session_id: string | null
          deposit_url: string | null
          email: string | null
          est_total_usd: number | null
          find_crew: Json | null
          from_hostel: string | null
          from_place: string | null
          guest_email: string | null
          hold_until: string | null
          id: string
          itinerary: string | null
          name: string
          nights: number | null
          notes: string | null
          party_size: number
          pay_plan: string | null
          pay_schedule: NonNullable<Json>
          payload: NonNullable<Json>
          plan_chosen_at: string | null
          ref: string
          refund_id: string | null
          refunded_at: string | null
          route: string | null
          start_date: string | null
          status: string
          stops: string[]
          stripe_customer_id: string | null
          stripe_payment_method_id: string | null
          trip_link: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          all_in_match?: string | null
          balance_amount?: number | null
          balance_paid_at?: string | null
          balance_payment_intent?: string | null
          balance_session_id?: string | null
          balance_url?: string | null
          booked_items?: NonNullable<Json>
          campaign_ref?: string | null
          contact_via?: string | null
          countries?: string[]
          created_at?: string
          crew_note?: string | null
          dates_flex?: string | null
          days?: number | null
          deposit_amount: number
          deposit_paid_at?: string | null
          deposit_payment_intent?: string | null
          deposit_session_id?: string | null
          deposit_url?: string | null
          email?: string | null
          est_total_usd?: number | null
          find_crew?: Json | null
          from_hostel?: string | null
          from_place?: string | null
          guest_email?: string | null
          hold_until?: string | null
          id?: string
          itinerary?: string | null
          name: string
          nights?: number | null
          notes?: string | null
          party_size?: number
          pay_plan?: string | null
          pay_schedule?: NonNullable<Json>
          payload: NonNullable<Json>
          plan_chosen_at?: string | null
          ref: string
          refund_id?: string | null
          refunded_at?: string | null
          route?: string | null
          start_date?: string | null
          status?: string
          stops?: string[]
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          trip_link?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          all_in_match?: string | null
          balance_amount?: number | null
          balance_paid_at?: string | null
          balance_payment_intent?: string | null
          balance_session_id?: string | null
          balance_url?: string | null
          booked_items?: NonNullable<Json>
          campaign_ref?: string | null
          contact_via?: string | null
          countries?: string[]
          created_at?: string
          crew_note?: string | null
          dates_flex?: string | null
          days?: number | null
          deposit_amount?: number
          deposit_paid_at?: string | null
          deposit_payment_intent?: string | null
          deposit_session_id?: string | null
          deposit_url?: string | null
          email?: string | null
          est_total_usd?: number | null
          find_crew?: Json | null
          from_hostel?: string | null
          from_place?: string | null
          guest_email?: string | null
          hold_until?: string | null
          id?: string
          itinerary?: string | null
          name?: string
          nights?: number | null
          notes?: string | null
          party_size?: number
          pay_plan?: string | null
          pay_schedule?: NonNullable<Json>
          payload?: NonNullable<Json>
          plan_chosen_at?: string | null
          ref?: string
          refund_id?: string | null
          refunded_at?: string | null
          route?: string | null
          start_date?: string | null
          status?: string
          stops?: string[]
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          trip_link?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      trip_itineraries: {
        Row: {
          booked_before: string | null
          days: NonNullable<Json>
          edition: string
          source: string
          start_weekday: number
          trip_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booked_before?: string | null
          days: NonNullable<Json>
          edition?: string
          source: string
          start_weekday: number
          trip_slug: string
          updated_at?: string
        }
        Update: {
          booked_before?: string | null
          days?: NonNullable<Json>
          edition?: string
          source?: string
          start_weekday?: number
          trip_slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      trips: {
        Row: {
          active: boolean
          activity_count: number | null
          code: string
          created_at: string
          days: number | null
          default_price: number
          default_strikethrough: number | null
          hero_video_url: string | null
          id: string
          name: string
          slug: string
          start_weekday: number | null
          stops: NonNullable<Json>
          testimonials: NonNullable<Json>
          updated_at: string
          video_testimonial_url: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          activity_count?: number | null
          code: string
          created_at?: string
          days?: number | null
          default_price?: number
          default_strikethrough?: number | null
          hero_video_url?: string | null
          id?: string
          name: string
          slug: string
          start_weekday?: number | null
          stops?: NonNullable<Json>
          testimonials?: NonNullable<Json>
          updated_at?: string
          video_testimonial_url?: string | null
        }
        Update: {
          active?: boolean
          activity_count?: number | null
          code?: string
          created_at?: string
          days?: number | null
          default_price?: number
          default_strikethrough?: number | null
          hero_video_url?: string | null
          id?: string
          name?: string
          slug?: string
          start_weekday?: number | null
          stops?: NonNullable<Json>
          testimonials?: NonNullable<Json>
          updated_at?: string
          video_testimonial_url?: string | null
        }
        Relationships: []
      }
      uni_trip_payments: {
        Row: {
          amount_pence: number
          created_at: string
          currency: string
          error: string | null
          id: string
          kind: string
          purpose: string | null
          relay_error: string | null
          relayed_at: string | null
          status: string
          stripe_customer_id: string | null
          stripe_payment_intent_id: string | null
          stripe_refund_id: string | null
          stripe_session_id: string | null
          uni_booking_id: string
          uni_payment_ids: string | null
          uni_slug: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          created_at?: string
          currency?: string
          error?: string | null
          id?: string
          kind: string
          purpose?: string | null
          relay_error?: string | null
          relayed_at?: string | null
          status: string
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string | null
          uni_booking_id: string
          uni_payment_ids?: string | null
          uni_slug?: string | null
          updated_at?: string
        }
        Update: {
          amount_pence?: number
          created_at?: string
          currency?: string
          error?: string | null
          id?: string
          kind?: string
          purpose?: string | null
          relay_error?: string | null
          relayed_at?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string | null
          uni_booking_id?: string
          uni_payment_ids?: string | null
          uni_slug?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      webhook_errors: {
        Row: {
          created_at: string
          event_id: string | null
          event_type: string | null
          id: string
          kind: string | null
          message: string
          resolved_at: string | null
          session_id: string | null
          stage: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id?: string | null
          event_type?: string | null
          id?: string
          kind?: string | null
          message: string
          resolved_at?: string | null
          session_id?: string | null
          stage: string
        }
        Update: {
          created_at?: string
          event_id?: string | null
          event_type?: string | null
          id?: string
          kind?: string | null
          message?: string
          resolved_at?: string | null
          session_id?: string | null
          stage?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      extend_weekly_departures: {
        Args: { weeks_ahead?: number }
        Returns: {
          departure_date: string
          trip_slug: string
        }[]
      }
      get_cron_secret: { Args: Record<PropertyKey, never>; Returns: string }
      normalize_cron_secret: { Args: { _value: string }; Returns: string }
      ops_health_report: { Args: Record<PropertyKey, never>; Returns: Json }
      recompute_departure_spots: {
        Args: { _departure_id: string }
        Returns: undefined
      }
      recompute_departure_status: {
        Args: { _departure_id: string }
        Returns: undefined
      }
      recompute_discount_used: {
        Args: { _discount_id: string }
        Returns: undefined
      }
      sale_cap_claim: {
        Args: {
          p_cap: number
          p_from: string
          p_hold_minutes: number
          p_spots: number
          p_to: string
          p_trip_id: string
        }
        Returns: string
      }
      sale_cap_left: {
        Args: { p_cap: number; p_from: string; p_to: string; p_trip_id: string }
        Returns: number
      }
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
