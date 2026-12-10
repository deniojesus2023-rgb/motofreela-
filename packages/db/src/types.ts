// GERADO a partir do projeto Supabase motofreela-dev (generate_typescript_types). Não edite à mão.
// Regenerar: pnpm --filter @motofreela/db gen:types (ver README).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  public: {
    Tables: {
      addresses: {
        Row: {
          city_id: string;
          company_id: string | null;
          complement: string | null;
          created_at: string;
          district: string;
          id: string;
          is_favorite: boolean;
          label: string | null;
          lat: number;
          lng: number;
          notes: string | null;
          number: string;
          owner_profile_id: string | null;
          street: string;
        };
        ComputedFields: never;
        Insert: {
          city_id: string;
          company_id?: string | null;
          complement?: string | null;
          created_at?: string;
          district: string;
          id?: string;
          is_favorite?: boolean;
          label?: string | null;
          lat: number;
          lng: number;
          notes?: string | null;
          number?: string;
          owner_profile_id?: string | null;
          street: string;
        };
        Update: {
          city_id?: string;
          company_id?: string | null;
          complement?: string | null;
          created_at?: string;
          district?: string;
          id?: string;
          is_favorite?: boolean;
          label?: string | null;
          lat?: number;
          lng?: number;
          notes?: string | null;
          number?: string;
          owner_profile_id?: string | null;
          street?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'addresses_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'addresses_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'addresses_owner_profile_id_fkey';
            columns: ['owner_profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit: {
        Row: {
          action: string;
          admin_id: string | null;
          created_at: string;
          diff: Json | null;
          entity: string;
          entity_id: string | null;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          admin_id?: string | null;
          created_at?: string;
          diff?: Json | null;
          entity: string;
          entity_id?: string | null;
          id?: never;
        };
        Update: {
          action?: string;
          admin_id?: string | null;
          created_at?: string;
          diff?: Json | null;
          entity?: string;
          entity_id?: string | null;
          id?: never;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_audit_admin_id_fkey';
            columns: ['admin_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      campaign_activations: {
        Row: {
          activated_at: string;
          campaign_id: string;
          courier_id: string;
          done_at: string | null;
          ends_at: string;
          id: string;
          near_sent_at: string | null;
          round: string;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string;
          campaign_id: string;
          courier_id: string;
          done_at?: string | null;
          ends_at: string;
          id?: string;
          near_sent_at?: string | null;
          round: string;
        };
        Update: {
          activated_at?: string;
          campaign_id?: string;
          courier_id?: string;
          done_at?: string | null;
          ends_at?: string;
          id?: string;
          near_sent_at?: string | null;
          round?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaign_activations_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_activations_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      campaign_bonus_payouts: {
        Row: {
          amount: number;
          campaign_id: string;
          capped: number;
          courier_id: string;
          created_at: string;
          order_id: string;
          platform_part: number;
          wallet_entry_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          campaign_id: string;
          capped?: number;
          courier_id: string;
          created_at?: string;
          order_id: string;
          platform_part?: number;
          wallet_entry_id?: string | null;
        };
        Update: {
          amount?: number;
          campaign_id?: string;
          capped?: number;
          courier_id?: string;
          created_at?: string;
          order_id?: string;
          platform_part?: number;
          wallet_entry_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'campaign_bonus_payouts_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_bonus_payouts_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'campaign_bonus_payouts_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_bonus_payouts_wallet_entry_id_fkey';
            columns: ['wallet_entry_id'];
            isOneToOne: false;
            referencedRelation: 'wallet_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      campaign_notices: {
        Row: {
          campaign_id: string;
          recipients: number;
          round: string;
          sent_at: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id: string;
          recipients?: number;
          round: string;
          sent_at?: string;
        };
        Update: {
          campaign_id?: string;
          recipients?: number;
          round?: string;
          sent_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaign_notices_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
        ];
      };
      campaign_rewards: {
        Row: {
          amount: number;
          campaign_id: string;
          courier_id: string;
          created_at: string;
          decided_by: string | null;
          id: string;
          kind: string;
          note: string | null;
          prize: string | null;
          related_id: string | null;
          release_at: string;
          round: string | null;
          status: string;
          tier: number;
          updated_at: string;
          wallet_entry_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          campaign_id: string;
          courier_id: string;
          created_at?: string;
          decided_by?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          prize?: string | null;
          related_id?: string | null;
          release_at?: string;
          round?: string | null;
          status?: string;
          tier: number;
          updated_at?: string;
          wallet_entry_id?: string | null;
        };
        Update: {
          amount?: number;
          campaign_id?: string;
          courier_id?: string;
          created_at?: string;
          decided_by?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          prize?: string | null;
          related_id?: string | null;
          release_at?: string;
          round?: string | null;
          status?: string;
          tier?: number;
          updated_at?: string;
          wallet_entry_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'campaign_rewards_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_rewards_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'campaign_rewards_decided_by_fkey';
            columns: ['decided_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_rewards_related_id_fkey';
            columns: ['related_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_rewards_wallet_entry_id_fkey';
            columns: ['wallet_entry_id'];
            isOneToOne: false;
            referencedRelation: 'wallet_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      campaigns: {
        Row: {
          activated_at: string | null;
          banner_image: string | null;
          banner_text: string | null;
          banner_title: string;
          budget: number;
          budget_alerted_at: string | null;
          city_id: string | null;
          config: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          kind: string;
          name: string;
          rules: string | null;
          starts_at: string;
          status: string;
          ui: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          banner_image?: string | null;
          banner_text?: string | null;
          banner_title: string;
          budget?: number;
          budget_alerted_at?: string | null;
          city_id?: string | null;
          config?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          kind: string;
          name: string;
          rules?: string | null;
          starts_at?: string;
          status?: string;
          ui?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          activated_at?: string | null;
          banner_image?: string | null;
          banner_text?: string | null;
          banner_title?: string;
          budget?: number;
          budget_alerted_at?: string | null;
          city_id?: string | null;
          config?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          kind?: string;
          name?: string;
          rules?: string | null;
          starts_at?: string;
          status?: string;
          ui?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaigns_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaigns_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      cities: {
        Row: {
          active: boolean;
          center_lat: number | null;
          center_lng: number | null;
          created_at: string;
          id: string;
          name: string;
          timezone: string;
          uf: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          center_lat?: number | null;
          center_lng?: number | null;
          created_at?: string;
          id?: string;
          name: string;
          timezone?: string;
          uf: string;
        };
        Update: {
          active?: boolean;
          center_lat?: number | null;
          center_lng?: number | null;
          created_at?: string;
          id?: string;
          name?: string;
          timezone?: string;
          uf?: string;
        };
        Relationships: [];
      };
      city_weather: {
        Row: {
          checked_at: string | null;
          city_id: string;
          manual_raining: boolean | null;
          manual_until: string | null;
          precip_mm: number | null;
          raining: boolean;
          updated_at: string;
          weather_code: number | null;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string | null;
          city_id: string;
          manual_raining?: boolean | null;
          manual_until?: string | null;
          precip_mm?: number | null;
          raining?: boolean;
          updated_at?: string;
          weather_code?: number | null;
        };
        Update: {
          checked_at?: string | null;
          city_id?: string;
          manual_raining?: boolean | null;
          manual_until?: string | null;
          precip_mm?: number | null;
          raining?: boolean;
          updated_at?: string;
          weather_code?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'city_weather_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: true;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      companies: {
        Row: {
          city_id: string | null;
          cnpj: string;
          created_at: string;
          created_by: string | null;
          free_until: string | null;
          id: string;
          legal_name: string;
          main_address_id: string | null;
          monthly_limit_default: number | null;
          trade_name: string;
        };
        ComputedFields: never;
        Insert: {
          city_id?: string | null;
          cnpj: string;
          created_at?: string;
          created_by?: string | null;
          free_until?: string | null;
          id?: string;
          legal_name: string;
          main_address_id?: string | null;
          monthly_limit_default?: number | null;
          trade_name: string;
        };
        Update: {
          city_id?: string | null;
          cnpj?: string;
          created_at?: string;
          created_by?: string | null;
          free_until?: string | null;
          id?: string;
          legal_name?: string;
          main_address_id?: string | null;
          monthly_limit_default?: number | null;
          trade_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'companies_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'companies_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'companies_main_address_fk';
            columns: ['main_address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
        ];
      };
      company_invites: {
        Row: {
          accepted_at: string | null;
          company_id: string;
          created_at: string;
          id: string;
          invited_by: string | null;
          monthly_limit: number | null;
          phone: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          monthly_limit?: number | null;
          phone: string;
        };
        Update: {
          accepted_at?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          monthly_limit?: number | null;
          phone?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'company_invites_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'company_invites_invited_by_fkey';
            columns: ['invited_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      company_members: {
        Row: {
          accepted_at: string | null;
          company_id: string;
          invited_at: string;
          monthly_limit: number | null;
          profile_id: string;
          role: Database['public']['Enums']['member_role'];
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          company_id: string;
          invited_at?: string;
          monthly_limit?: number | null;
          profile_id: string;
          role?: Database['public']['Enums']['member_role'];
        };
        Update: {
          accepted_at?: string | null;
          company_id?: string;
          invited_at?: string;
          monthly_limit?: number | null;
          profile_id?: string;
          role?: Database['public']['Enums']['member_role'];
        };
        Relationships: [
          {
            foreignKeyName: 'company_members_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'company_members_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      courier_availability: {
        Row: {
          courier_id: string;
          created_at: string;
          date: string | null;
          end_time: string;
          id: string;
          kind: Database['public']['Enums']['availability_kind'];
          shift_id: string | null;
          start_time: string;
          weekday: number | null;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          created_at?: string;
          date?: string | null;
          end_time: string;
          id?: string;
          kind?: Database['public']['Enums']['availability_kind'];
          shift_id?: string | null;
          start_time: string;
          weekday?: number | null;
        };
        Update: {
          courier_id?: string;
          created_at?: string;
          date?: string | null;
          end_time?: string;
          id?: string;
          kind?: Database['public']['Enums']['availability_kind'];
          shift_id?: string | null;
          start_time?: string;
          weekday?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_availability_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'courier_availability_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
      courier_documents: {
        Row: {
          courier_id: string;
          created_at: string;
          expires_at: string | null;
          id: string;
          kind: Database['public']['Enums']['document_kind'];
          reason: string | null;
          reviewed_at: string | null;
          reviewer_id: string | null;
          status: Database['public']['Enums']['document_status'];
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          kind: Database['public']['Enums']['document_kind'];
          reason?: string | null;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          status?: Database['public']['Enums']['document_status'];
          storage_path: string;
        };
        Update: {
          courier_id?: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['document_kind'];
          reason?: string | null;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          status?: Database['public']['Enums']['document_status'];
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_documents_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'courier_documents_reviewer_id_fkey';
            columns: ['reviewer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      courier_equipment: {
        Row: {
          courier_id: string;
          item: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          item: string;
        };
        Update: {
          courier_id?: string;
          item?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_equipment_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      courier_pricing: {
        Row: {
          courier_id: string;
          extra_hour: number;
          fuel_allowance: number;
          fuel_rule: Database['public']['Enums']['fuel_rule'];
          min_delivery: number;
          per_delivery_package: number;
          per_km: number;
          shift_hours: number;
          shift_price: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          extra_hour: number;
          fuel_allowance?: number;
          fuel_rule?: Database['public']['Enums']['fuel_rule'];
          min_delivery: number;
          per_delivery_package?: number;
          per_km: number;
          shift_hours?: number;
          shift_price: number;
          updated_at?: string;
        };
        Update: {
          courier_id?: string;
          extra_hour?: number;
          fuel_allowance?: number;
          fuel_rule?: Database['public']['Enums']['fuel_rule'];
          min_delivery?: number;
          per_delivery_package?: number;
          per_km?: number;
          shift_hours?: number;
          shift_price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_pricing_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: true;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      courier_public_pages: {
        Row: {
          courier_id: string;
          created_at: string;
          display_name: string;
          published_at: string | null;
          services: string[];
          slug: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          created_at?: string;
          display_name: string;
          published_at?: string | null;
          services?: string[];
          slug: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          courier_id?: string;
          created_at?: string;
          display_name?: string;
          published_at?: string | null;
          services?: string[];
          slug?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_public_pages_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: true;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      courier_referrals: {
        Row: {
          code: string;
          created_at: string;
          referred_id: string;
          referrer_id: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          referred_id: string;
          referrer_id: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          referred_id?: string;
          referrer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_referrals_referred_id_fkey';
            columns: ['referred_id'];
            isOneToOne: true;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'courier_referrals_referrer_id_fkey';
            columns: ['referrer_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      courier_vehicles: {
        Row: {
          color: string | null;
          courier_id: string;
          created_at: string;
          crlv_doc_id: string | null;
          id: string;
          model: string;
          plate: string;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          courier_id: string;
          created_at?: string;
          crlv_doc_id?: string | null;
          id?: string;
          model: string;
          plate: string;
          year?: number | null;
        };
        Update: {
          color?: string | null;
          courier_id?: string;
          created_at?: string;
          crlv_doc_id?: string | null;
          id?: string;
          model?: string;
          plate?: string;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_vehicles_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'courier_vehicles_crlv_doc_id_fkey';
            columns: ['crlv_doc_id'];
            isOneToOne: false;
            referencedRelation: 'courier_documents';
            referencedColumns: ['id'];
          },
        ];
      };
      couriers: {
        Row: {
          bio: string | null;
          created_at: string;
          daily_goal: number;
          deliveries_count: number;
          docs_pending: boolean;
          last_lat: number | null;
          last_lng: number | null;
          last_seen_at: string | null;
          online: boolean;
          online_day: string | null;
          online_day_seconds: number;
          online_since: string | null;
          profile_id: string;
          rating_avg: number;
          rating_count: number;
          show_rate: number;
          status: Database['public']['Enums']['courier_status'];
          updated_at: string;
          verified_at: string | null;
          years_exp: number;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          created_at?: string;
          daily_goal?: number;
          deliveries_count?: number;
          docs_pending?: boolean;
          last_lat?: number | null;
          last_lng?: number | null;
          last_seen_at?: string | null;
          online?: boolean;
          online_day?: string | null;
          online_day_seconds?: number;
          online_since?: string | null;
          profile_id: string;
          rating_avg?: number;
          rating_count?: number;
          show_rate?: number;
          status?: Database['public']['Enums']['courier_status'];
          updated_at?: string;
          verified_at?: string | null;
          years_exp?: number;
        };
        Update: {
          bio?: string | null;
          created_at?: string;
          daily_goal?: number;
          deliveries_count?: number;
          docs_pending?: boolean;
          last_lat?: number | null;
          last_lng?: number | null;
          last_seen_at?: string | null;
          online?: boolean;
          online_day?: string | null;
          online_day_seconds?: number;
          online_since?: string | null;
          profile_id?: string;
          rating_avg?: number;
          rating_count?: number;
          show_rate?: number;
          status?: Database['public']['Enums']['courier_status'];
          updated_at?: string;
          verified_at?: string | null;
          years_exp?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'couriers_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_referral_codes: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          profile_id: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_referral_codes_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_referrals: {
        Row: {
          code: string;
          created_at: string;
          device_hash: string | null;
          id: string;
          invalid_reason: string | null;
          referee_id: string;
          referrer_id: string;
          rewarded_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          device_hash?: string | null;
          id?: string;
          invalid_reason?: string | null;
          referee_id: string;
          referrer_id: string;
          rewarded_at?: string | null;
          status?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          device_hash?: string | null;
          id?: string;
          invalid_reason?: string | null;
          referee_id?: string;
          referrer_id?: string;
          rewarded_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_referrals_referee_id_fkey';
            columns: ['referee_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_referrals_referrer_id_fkey';
            columns: ['referrer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      food_favorites: {
        Row: { created_at: string; profile_id: string; restaurant_id: string };
        Insert: { created_at?: string; profile_id: string; restaurant_id: string };
        Update: { created_at?: string; profile_id?: string; restaurant_id?: string };
        Relationships: [];
      };
      food_order_events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          food_order_id: string;
          id: number;
          note: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          food_order_id: string;
          id?: never;
          note?: string | null;
          status: string;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          food_order_id?: string;
          id?: never;
          note?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'food_order_events_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_order_events_food_order_id_fkey';
            columns: ['food_order_id'];
            isOneToOne: false;
            referencedRelation: 'food_orders';
            referencedColumns: ['id'];
          },
        ];
      };
      food_orders: {
        Row: {
          accept_deadline: string;
          accept_reminders: number;
          accepted_at: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          code: string;
          coupon_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          delivered_by: string;
          delivery_discount: number;
          delivery_fee: number;
          delivery_order_id: string | null;
          discount_coupon: number;
          discount_points: number;
          dropoff_address_id: string;
          id: string;
          idem_key: string | null;
          items: NonNullable<Json>;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          points_earned: number;
          points_used: number;
          prep_minutes: number | null;
          ready_at: string | null;
          redemption_id: string | null;
          restaurant_id: string;
          scheduled_for: string | null;
          status: string;
          subtotal: number;
          tier_free_delivery: boolean;
          total: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accept_deadline: string;
          accept_reminders?: number;
          accepted_at?: string | null;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          code?: string;
          coupon_id?: string | null;
          created_at?: string;
          customer_id: string;
          delivered_at?: string | null;
          delivered_by?: string;
          delivery_discount?: number;
          delivery_fee?: number;
          delivery_order_id?: string | null;
          discount_coupon?: number;
          discount_points?: number;
          dropoff_address_id: string;
          id?: string;
          idem_key?: string | null;
          items: NonNullable<Json>;
          notes?: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status?: Database['public']['Enums']['payment_status'];
          points_earned?: number;
          points_used?: number;
          prep_minutes?: number | null;
          ready_at?: string | null;
          redemption_id?: string | null;
          restaurant_id: string;
          scheduled_for?: string | null;
          status?: string;
          subtotal: number;
          tier_free_delivery?: boolean;
          total: number;
          updated_at?: string;
        };
        Update: {
          accept_deadline?: string;
          accept_reminders?: number;
          accepted_at?: string | null;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          code?: string;
          coupon_id?: string | null;
          created_at?: string;
          customer_id?: string;
          delivered_at?: string | null;
          delivered_by?: string;
          delivery_discount?: number;
          delivery_fee?: number;
          delivery_order_id?: string | null;
          discount_coupon?: number;
          discount_points?: number;
          dropoff_address_id?: string;
          id?: string;
          idem_key?: string | null;
          items?: NonNullable<Json>;
          notes?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'];
          payment_status?: Database['public']['Enums']['payment_status'];
          points_earned?: number;
          points_used?: number;
          prep_minutes?: number | null;
          ready_at?: string | null;
          redemption_id?: string | null;
          restaurant_id?: string;
          scheduled_for?: string | null;
          status?: string;
          subtotal?: number;
          tier_free_delivery?: boolean;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'food_orders_cancelled_by_fkey';
            columns: ['cancelled_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_orders_coupon_fk';
            columns: ['coupon_id'];
            isOneToOne: false;
            referencedRelation: 'reward_coupons';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_orders_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_orders_delivery_order_id_fkey';
            columns: ['delivery_order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_orders_dropoff_address_id_fkey';
            columns: ['dropoff_address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_orders_redemption_fk';
            columns: ['redemption_id'];
            isOneToOne: false;
            referencedRelation: 'reward_redemptions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'food_orders_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      hidden_items: {
        Row: {
          hidden_at: string;
          item_id: string;
          kind: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          hidden_at?: string;
          item_id: string;
          kind: string;
          profile_id?: string;
        };
        Update: {
          hidden_at?: string;
          item_id?: string;
          kind?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'hidden_items_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      history_clears: {
        Row: {
          cleared_at: string;
          kind: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          cleared_at?: string;
          kind: string;
          profile_id?: string;
        };
        Update: {
          cleared_at?: string;
          kind?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'history_clears_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      home_banners: {
        Row: {
          action: string;
          action_value: string | null;
          active: boolean;
          bg: string;
          body: string | null;
          city_id: string | null;
          created_at: string;
          cta: string;
          ends_at: string | null;
          id: string;
          image: string | null;
          section: string;
          sort: number;
          starts_at: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          action_value?: string | null;
          active?: boolean;
          bg?: string;
          body?: string | null;
          city_id?: string | null;
          created_at?: string;
          cta?: string;
          ends_at?: string | null;
          id?: string;
          image?: string | null;
          section: string;
          sort?: number;
          starts_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          action?: string;
          action_value?: string | null;
          active?: boolean;
          bg?: string;
          body?: string | null;
          city_id?: string | null;
          created_at?: string;
          cta?: string;
          ends_at?: string | null;
          id?: string;
          image?: string | null;
          section?: string;
          sort?: number;
          starts_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'home_banners_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      legal_acceptances: {
        Row: {
          accepted_at: string;
          document: string;
          id: string;
          profile_id: string;
          user_agent: string | null;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          document: string;
          id?: string;
          profile_id: string;
          user_agent?: string | null;
          version: string;
        };
        Update: {
          accepted_at?: string;
          document?: string;
          id?: string;
          profile_id?: string;
          user_agent?: string | null;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'legal_acceptances_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          position: number;
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          position?: number;
          restaurant_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          position?: number;
          restaurant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_categories_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_items: {
        Row: {
          category_id: string | null;
          created_at: string;
          description: string | null;
          id: string;
          is_available: boolean;
          is_featured: boolean;
          name: string;
          photo_path: string | null;
          position: number;
          price: number;
          promo_price: number | null;
          restaurant_id: string;
          tags: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_available?: boolean;
          is_featured?: boolean;
          name: string;
          photo_path?: string | null;
          position?: number;
          price: number;
          promo_price?: number | null;
          restaurant_id: string;
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_available?: boolean;
          is_featured?: boolean;
          name?: string;
          photo_path?: string | null;
          position?: number;
          price?: number;
          promo_price?: number | null;
          restaurant_id?: string;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_items_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'menu_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'menu_items_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_option_groups: {
        Row: {
          id: string;
          item_id: string;
          max: number;
          min: number;
          name: string;
          position: number;
          required: boolean;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          item_id: string;
          max?: number;
          min?: number;
          name: string;
          position?: number;
          required?: boolean;
        };
        Update: {
          id?: string;
          item_id?: string;
          max?: number;
          min?: number;
          name?: string;
          position?: number;
          required?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_option_groups_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'menu_items';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_options: {
        Row: {
          group_id: string;
          id: string;
          is_available: boolean;
          name: string;
          position: number;
          price_delta: number;
        };
        ComputedFields: never;
        Insert: {
          group_id: string;
          id?: string;
          is_available?: boolean;
          name: string;
          position?: number;
          price_delta?: number;
        };
        Update: {
          group_id?: string;
          id?: string;
          is_available?: boolean;
          name?: string;
          position?: number;
          price_delta?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_options_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'menu_option_groups';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: {
          attachment_path: string | null;
          body: string;
          created_at: string;
          id: string;
          read_at: string | null;
          sender_id: string;
          thread_id: string;
        };
        ComputedFields: never;
        Insert: {
          attachment_path?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          sender_id: string;
          thread_id: string;
        };
        Update: {
          attachment_path?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          sender_id?: string;
          thread_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'threads';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          channel: Database['public']['Enums']['notification_channel'];
          created_at: string;
          id: string;
          payload: NonNullable<Json>;
          profile_id: string;
          read_at: string | null;
          sent_at: string | null;
          status: Database['public']['Enums']['notification_status'];
          template: string;
        };
        ComputedFields: never;
        Insert: {
          channel: Database['public']['Enums']['notification_channel'];
          created_at?: string;
          id?: string;
          payload?: NonNullable<Json>;
          profile_id: string;
          read_at?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['notification_status'];
          template: string;
        };
        Update: {
          channel?: Database['public']['Enums']['notification_channel'];
          created_at?: string;
          id?: string;
          payload?: NonNullable<Json>;
          profile_id?: string;
          read_at?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['notification_status'];
          template?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      order_events: {
        Row: {
          actor_id: string | null;
          actor_kind: string;
          created_at: string;
          id: number;
          lat: number | null;
          lng: number | null;
          note: string | null;
          order_id: string;
          status: Database['public']['Enums']['order_status'];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          actor_kind: string;
          created_at?: string;
          id?: never;
          lat?: number | null;
          lng?: number | null;
          note?: string | null;
          order_id: string;
          status: Database['public']['Enums']['order_status'];
        };
        Update: {
          actor_id?: string | null;
          actor_kind?: string;
          created_at?: string;
          id?: never;
          lat?: number | null;
          lng?: number | null;
          note?: string | null;
          order_id?: string;
          status?: Database['public']['Enums']['order_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'order_events_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_events_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      order_offers: {
        Row: {
          amount: number;
          courier_id: string;
          created_at: string;
          distance_km: number | null;
          expires_at: string;
          id: string;
          order_id: string | null;
          responded_at: string | null;
          response: Database['public']['Enums']['offer_response'] | null;
          shift_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          courier_id: string;
          created_at?: string;
          distance_km?: number | null;
          expires_at: string;
          id?: string;
          order_id?: string | null;
          responded_at?: string | null;
          response?: Database['public']['Enums']['offer_response'] | null;
          shift_id?: string | null;
        };
        Update: {
          amount?: number;
          courier_id?: string;
          created_at?: string;
          distance_km?: number | null;
          expires_at?: string;
          id?: string;
          order_id?: string | null;
          responded_at?: string | null;
          response?: Database['public']['Enums']['offer_response'] | null;
          shift_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'order_offers_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'order_offers_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_offers_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
      order_secrets: {
        Row: {
          attempts: number;
          code_encrypted: string;
          code_hash: string;
          locked: boolean;
          order_id: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_encrypted: string;
          code_hash: string;
          locked?: boolean;
          order_id: string;
          verified_at?: string | null;
        };
        Update: {
          attempts?: number;
          code_encrypted?: string;
          code_hash?: string;
          locked?: boolean;
          order_id?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'order_secrets_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      orders: {
        Row: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          approval_deadline?: string | null;
          approval_status?: string | null;
          campaign_bonus?: number;
          campaign_id?: string | null;
          campaign_platform?: number;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code?: string;
          company_id?: string | null;
          courier_amount: number;
          courier_id?: string | null;
          created_at?: string;
          customer_id: string;
          delivered_at?: string | null;
          direct_courier_id?: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min?: number | null;
          expired_offers?: number;
          food_order_id?: string | null;
          id?: string;
          notes?: string | null;
          origin?: string;
          paid_at?: string | null;
          parent_order_id?: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status?: Database['public']['Enums']['payment_status'];
          picked_up_at?: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus?: number;
          price_distance: number;
          price_fees: number;
          price_night?: number;
          price_service?: number;
          price_total: number;
          pricing_rule_id?: string | null;
          processing_fee?: number;
          recipient_id?: string | null;
          recipient_name: string;
          recipient_phone?: string | null;
          recurrence_rule?: string | null;
          refunded_at?: string | null;
          scheduled_for?: string | null;
          simulated?: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug?: string | null;
          status?: Database['public']['Enums']['order_status'];
          type?: Database['public']['Enums']['order_type'];
          updated_at?: string;
          weight_kg?: number | null;
        };
        Update: {
          accepted_at?: string | null;
          approval_deadline?: string | null;
          approval_status?: string | null;
          campaign_bonus?: number;
          campaign_id?: string | null;
          campaign_platform?: number;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          category?: Database['public']['Enums']['delivery_category'];
          city_id?: string;
          code?: string;
          company_id?: string | null;
          courier_amount?: number;
          courier_id?: string | null;
          created_at?: string;
          customer_id?: string;
          delivered_at?: string | null;
          direct_courier_id?: string | null;
          distance_km?: number;
          dropoff_address_id?: string;
          duration_min?: number | null;
          expired_offers?: number;
          food_order_id?: string | null;
          id?: string;
          notes?: string | null;
          origin?: string;
          paid_at?: string | null;
          parent_order_id?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'];
          payment_status?: Database['public']['Enums']['payment_status'];
          picked_up_at?: string | null;
          pickup_address_id?: string;
          platform_amount?: number;
          price_base?: number;
          price_bonus?: number;
          price_distance?: number;
          price_fees?: number;
          price_night?: number;
          price_service?: number;
          price_total?: number;
          pricing_rule_id?: string | null;
          processing_fee?: number;
          recipient_id?: string | null;
          recipient_name?: string;
          recipient_phone?: string | null;
          recurrence_rule?: string | null;
          refunded_at?: string | null;
          scheduled_for?: string | null;
          simulated?: boolean;
          size?: Database['public']['Enums']['package_size'];
          source_slug?: string | null;
          status?: Database['public']['Enums']['order_status'];
          type?: Database['public']['Enums']['order_type'];
          updated_at?: string;
          weight_kg?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'orders_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_cancelled_by_fkey';
            columns: ['cancelled_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'orders_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_direct_courier_id_fkey';
            columns: ['direct_courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'orders_dropoff_address_id_fkey';
            columns: ['dropoff_address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_food_order_id_fkey';
            columns: ['food_order_id'];
            isOneToOne: false;
            referencedRelation: 'food_orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_parent_order_id_fkey';
            columns: ['parent_order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_pickup_address_id_fkey';
            columns: ['pickup_address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_pricing_rule_id_fkey';
            columns: ['pricing_rule_id'];
            isOneToOne: false;
            referencedRelation: 'pricing_rules';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_recipient_id_fkey';
            columns: ['recipient_id'];
            isOneToOne: false;
            referencedRelation: 'recipients';
            referencedColumns: ['id'];
          },
        ];
      };
      payouts: {
        Row: {
          amount: number;
          courier_id: string;
          failure_reason: string | null;
          fee: number;
          id: string;
          paid_at: string | null;
          pix_key_id: string;
          provider_ref: string | null;
          requested_at: string;
          status: Database['public']['Enums']['payout_status'];
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          courier_id: string;
          failure_reason?: string | null;
          fee?: number;
          id?: string;
          paid_at?: string | null;
          pix_key_id: string;
          provider_ref?: string | null;
          requested_at?: string;
          status?: Database['public']['Enums']['payout_status'];
        };
        Update: {
          amount?: number;
          courier_id?: string;
          failure_reason?: string | null;
          fee?: number;
          id?: string;
          paid_at?: string | null;
          pix_key_id?: string;
          provider_ref?: string | null;
          requested_at?: string;
          status?: Database['public']['Enums']['payout_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'payouts_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'payouts_pix_key_id_fkey';
            columns: ['pix_key_id'];
            isOneToOne: false;
            referencedRelation: 'pix_keys';
            referencedColumns: ['id'];
          },
        ];
      };
      pix_keys: {
        Row: {
          courier_id: string;
          created_at: string;
          id: string;
          key_encrypted: string;
          key_masked: string;
          type: Database['public']['Enums']['pix_key_type'];
          verified: boolean;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          created_at?: string;
          id?: string;
          key_encrypted: string;
          key_masked: string;
          type: Database['public']['Enums']['pix_key_type'];
          verified?: boolean;
        };
        Update: {
          courier_id?: string;
          created_at?: string;
          id?: string;
          key_encrypted?: string;
          key_masked?: string;
          type?: Database['public']['Enums']['pix_key_type'];
          verified?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'pix_keys_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      places: {
        Row: {
          city_id: string;
          district: string;
          id: string;
          kind: string;
          lat: number;
          lng: number;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          city_id: string;
          district: string;
          id?: string;
          kind?: string;
          lat: number;
          lng: number;
          name: string;
        };
        Update: {
          city_id?: string;
          district?: string;
          id?: string;
          kind?: string;
          lat?: number;
          lng?: number;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'places_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      pricing_rules: {
        Row: {
          base: number;
          city_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          large_fee: number;
          medium_fee: number;
          min_fare: number;
          night_end: number;
          night_mult: number;
          night_start: number;
          per_km: number;
          platform_fee_pct: number;
          service_fee: number;
          small_fee: number;
          valid_from: string;
        };
        ComputedFields: never;
        Insert: {
          base: number;
          city_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          large_fee: number;
          medium_fee: number;
          min_fare: number;
          night_end?: number;
          night_mult?: number;
          night_start?: number;
          per_km: number;
          platform_fee_pct: number;
          service_fee?: number;
          small_fee?: number;
          valid_from?: string;
        };
        Update: {
          base?: number;
          city_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          large_fee?: number;
          medium_fee?: number;
          min_fare?: number;
          night_end?: number;
          night_mult?: number;
          night_start?: number;
          per_km?: number;
          platform_fee_pct?: number;
          service_fee?: number;
          small_fee?: number;
          valid_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pricing_rules_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          admin_role: Database['public']['Enums']['admin_role'] | null;
          avatar_url: string | null;
          city_id: string | null;
          contact_email: string | null;
          cpf_encrypted: string | null;
          cpf_index: string | null;
          cpf_masked: string | null;
          created_at: string;
          deleted_at: string | null;
          full_name: string;
          id: string;
          notification_prefs: NonNullable<Json>;
          phone: string | null;
          role: Database['public']['Enums']['user_role'];
          theme: Database['public']['Enums']['theme_pref'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          admin_role?: Database['public']['Enums']['admin_role'] | null;
          avatar_url?: string | null;
          city_id?: string | null;
          contact_email?: string | null;
          cpf_encrypted?: string | null;
          cpf_index?: string | null;
          cpf_masked?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          full_name?: string;
          id: string;
          notification_prefs?: NonNullable<Json>;
          phone?: string | null;
          role?: Database['public']['Enums']['user_role'];
          theme?: Database['public']['Enums']['theme_pref'];
          updated_at?: string;
        };
        Update: {
          admin_role?: Database['public']['Enums']['admin_role'] | null;
          avatar_url?: string | null;
          city_id?: string | null;
          contact_email?: string | null;
          cpf_encrypted?: string | null;
          cpf_index?: string | null;
          cpf_masked?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          full_name?: string;
          id?: string;
          notification_prefs?: NonNullable<Json>;
          phone?: string | null;
          role?: Database['public']['Enums']['user_role'];
          theme?: Database['public']['Enums']['theme_pref'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      proof_of_delivery: {
        Row: {
          order_id: string;
          photo_path: string | null;
          received_by: string;
          signed_at: string;
        };
        ComputedFields: never;
        Insert: {
          order_id: string;
          photo_path?: string | null;
          received_by: string;
          signed_at?: string;
        };
        Update: {
          order_id?: string;
          photo_path?: string | null;
          received_by?: string;
          signed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'proof_of_delivery_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      public_page_events: {
        Row: {
          courier_id: string;
          created_at: string;
          id: number;
          kind: string;
          session_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          created_at?: string;
          id?: never;
          kind: string;
          session_hash?: string | null;
        };
        Update: {
          courier_id?: string;
          created_at?: string;
          id?: never;
          kind?: string;
          session_hash?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'public_page_events_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      push_tokens: {
        Row: {
          app: string;
          created_at: string;
          id: string;
          platform: string;
          profile_id: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          app: string;
          created_at?: string;
          id?: string;
          platform: string;
          profile_id: string;
          token: string;
        };
        Update: {
          app?: string;
          created_at?: string;
          id?: string;
          platform?: string;
          profile_id?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ratings: {
        Row: {
          comment: string | null;
          created_at: string;
          from_profile: string;
          id: string;
          order_id: string | null;
          shift_id: string | null;
          stars: number;
          tags: string[];
          to_profile: string;
        };
        ComputedFields: never;
        Insert: {
          comment?: string | null;
          created_at?: string;
          from_profile: string;
          id?: string;
          order_id?: string | null;
          shift_id?: string | null;
          stars: number;
          tags?: string[];
          to_profile: string;
        };
        Update: {
          comment?: string | null;
          created_at?: string;
          from_profile?: string;
          id?: string;
          order_id?: string | null;
          shift_id?: string | null;
          stars?: number;
          tags?: string[];
          to_profile?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ratings_from_profile_fkey';
            columns: ['from_profile'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_to_profile_fkey';
            columns: ['to_profile'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      recipients: {
        Row: {
          address_id: string | null;
          company_id: string | null;
          created_at: string;
          id: string;
          name: string;
          owner_profile_id: string | null;
          phone: string | null;
        };
        ComputedFields: never;
        Insert: {
          address_id?: string | null;
          company_id?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          owner_profile_id?: string | null;
          phone?: string | null;
        };
        Update: {
          address_id?: string | null;
          company_id?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          owner_profile_id?: string | null;
          phone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recipients_address_id_fkey';
            columns: ['address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipients_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipients_owner_profile_id_fkey';
            columns: ['owner_profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      referral_codes: {
        Row: {
          active: boolean;
          blocked_reason: string | null;
          code: string;
          courier_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          blocked_reason?: string | null;
          code: string;
          courier_id: string;
          created_at?: string;
        };
        Update: {
          active?: boolean;
          blocked_reason?: string | null;
          code?: string;
          courier_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'referral_codes_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: true;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
      referral_commissions: {
        Row: {
          amount: number;
          created_at: string;
          eligible_revenue: number;
          id: string;
          kind: string;
          month: string;
          order_ids: string[];
          referral_id: string;
          release_at: string;
          released_at: string | null;
          status: string;
          updated_at: string;
          wallet_entry_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount?: number;
          created_at?: string;
          eligible_revenue?: number;
          id?: string;
          kind?: string;
          month: string;
          order_ids?: string[];
          referral_id: string;
          release_at: string;
          released_at?: string | null;
          status?: string;
          updated_at?: string;
          wallet_entry_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          eligible_revenue?: number;
          id?: string;
          kind?: string;
          month?: string;
          order_ids?: string[];
          referral_id?: string;
          release_at?: string;
          released_at?: string | null;
          status?: string;
          updated_at?: string;
          wallet_entry_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'referral_commissions_referral_id_fkey';
            columns: ['referral_id'];
            isOneToOne: false;
            referencedRelation: 'referrals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'referral_commissions_wallet_fk';
            columns: ['wallet_entry_id'];
            isOneToOne: false;
            referencedRelation: 'wallet_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      referral_rule_versions: {
        Row: {
          id: string;
          months: number;
          pct: number;
          published_at: string;
          published_by: string | null;
          release_days: number;
          starts_on: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          months: number;
          pct: number;
          published_at?: string;
          published_by?: string | null;
          release_days: number;
          starts_on?: string;
          version: string;
        };
        Update: {
          id?: string;
          months?: number;
          pct?: number;
          published_at?: string;
          published_by?: string | null;
          release_days?: number;
          starts_on?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'referral_rule_versions_published_by_fkey';
            columns: ['published_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      referrals: {
        Row: {
          code: string;
          company_id: string;
          courier_id: string;
          created_at: string;
          first_revenue_at: string | null;
          flagged_reason: string | null;
          id: string;
          period_end: string | null;
          rule_version_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          company_id: string;
          courier_id: string;
          created_at?: string;
          first_revenue_at?: string | null;
          flagged_reason?: string | null;
          id?: string;
          period_end?: string | null;
          rule_version_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          company_id?: string;
          courier_id?: string;
          created_at?: string;
          first_revenue_at?: string | null;
          flagged_reason?: string | null;
          id?: string;
          period_end?: string | null;
          rule_version_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'referrals_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: true;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'referrals_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'referrals_rule_version_id_fkey';
            columns: ['rule_version_id'];
            isOneToOne: false;
            referencedRelation: 'referral_rule_versions';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          order_id: string | null;
          reason: string;
          reporter_id: string;
          resolved_at: string | null;
          resolved_by: string | null;
          status: Database['public']['Enums']['report_status'];
          target_profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          order_id?: string | null;
          reason: string;
          reporter_id: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: Database['public']['Enums']['report_status'];
          target_profile_id: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          order_id?: string | null;
          reason?: string;
          reporter_id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: Database['public']['Enums']['report_status'];
          target_profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_resolved_by_fkey';
            columns: ['resolved_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_target_profile_id_fkey';
            columns: ['target_profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      restaurant_banners: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          image_path: string;
          item_id: string;
          restaurant_id: string;
          slot: string;
          sort: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          image_path: string;
          item_id: string;
          restaurant_id: string;
          slot: string;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          image_path?: string;
          item_id?: string;
          restaurant_id?: string;
          slot?: string;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'restaurant_banners_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'menu_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'restaurant_banners_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      restaurant_invites: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          id: string;
          invited_by: string | null;
          phone: string;
          restaurant_id: string;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          phone: string;
          restaurant_id: string;
          role?: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          phone?: string;
          restaurant_id?: string;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'restaurant_invites_invited_by_fkey';
            columns: ['invited_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'restaurant_invites_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      restaurant_members: {
        Row: {
          created_at: string;
          profile_id: string;
          restaurant_id: string;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          profile_id: string;
          restaurant_id: string;
          role?: string;
        };
        Update: {
          created_at?: string;
          profile_id?: string;
          restaurant_id?: string;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'restaurant_members_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'restaurant_members_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      restaurant_reviews: {
        Row: {
          comment: string | null;
          created_at: string;
          food_order_id: string;
          id: string;
          restaurant_id: string;
          stars: number;
        };
        ComputedFields: never;
        Insert: {
          comment?: string | null;
          created_at?: string;
          food_order_id: string;
          id?: string;
          restaurant_id: string;
          stars: number;
        };
        Update: {
          comment?: string | null;
          created_at?: string;
          food_order_id?: string;
          id?: string;
          restaurant_id?: string;
          stars?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'restaurant_reviews_food_order_id_fkey';
            columns: ['food_order_id'];
            isOneToOne: true;
            referencedRelation: 'food_orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'restaurant_reviews_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      restaurants: {
        Row: {
          address_id: string | null;
          category: string;
          city_id: string;
          cover_path: string | null;
          created_at: string;
          delivery_fee_rule: NonNullable<Json>;
          description: string | null;
          id: string;
          is_demo: boolean;
          is_open: boolean;
          logo_path: string | null;
          min_order: number;
          name: string;
          opening_hours: NonNullable<Json>;
          phone: string | null;
          prep_time_min: number;
          rating_avg: number;
          rating_count: number;
          slug: string;
          status: string;
          store_delivers: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_id?: string | null;
          category: string;
          city_id: string;
          cover_path?: string | null;
          created_at?: string;
          delivery_fee_rule?: NonNullable<Json>;
          description?: string | null;
          id?: string;
          is_demo?: boolean;
          is_open?: boolean;
          logo_path?: string | null;
          min_order?: number;
          name: string;
          opening_hours?: NonNullable<Json>;
          phone?: string | null;
          prep_time_min?: number;
          rating_avg?: number;
          rating_count?: number;
          slug: string;
          status?: string;
          store_delivers?: boolean;
          updated_at?: string;
        };
        Update: {
          address_id?: string | null;
          category?: string;
          city_id?: string;
          cover_path?: string | null;
          created_at?: string;
          delivery_fee_rule?: NonNullable<Json>;
          description?: string | null;
          id?: string;
          is_demo?: boolean;
          is_open?: boolean;
          logo_path?: string | null;
          min_order?: number;
          name?: string;
          opening_hours?: NonNullable<Json>;
          phone?: string | null;
          prep_time_min?: number;
          rating_avg?: number;
          rating_count?: number;
          slug?: string;
          status?: string;
          store_delivers?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'restaurants_address_id_fkey';
            columns: ['address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'restaurants_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_accounts: {
        Row: {
          balance: number;
          lifetime: number;
          pending: number;
          points_12m: number;
          profile_id: string;
          tier_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          balance?: number;
          lifetime?: number;
          pending?: number;
          points_12m?: number;
          profile_id: string;
          tier_id?: string | null;
          updated_at?: string;
        };
        Update: {
          balance?: number;
          lifetime?: number;
          pending?: number;
          points_12m?: number;
          profile_id?: string;
          tier_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_accounts_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_accounts_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'reward_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_coupon_grants: {
        Row: {
          coupon_id: string;
          created_at: string;
          profile_id: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          coupon_id: string;
          created_at?: string;
          profile_id: string;
          reason?: string | null;
        };
        Update: {
          coupon_id?: string;
          created_at?: string;
          profile_id?: string;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_coupon_grants_coupon_id_fkey';
            columns: ['coupon_id'];
            isOneToOne: false;
            referencedRelation: 'reward_coupons';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_coupon_grants_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_coupon_uses: {
        Row: {
          coupon_id: string;
          food_order_id: string;
          profile_id: string;
          used_at: string;
        };
        ComputedFields: never;
        Insert: {
          coupon_id: string;
          food_order_id: string;
          profile_id: string;
          used_at?: string;
        };
        Update: {
          coupon_id?: string;
          food_order_id?: string;
          profile_id?: string;
          used_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_coupon_uses_coupon_id_fkey';
            columns: ['coupon_id'];
            isOneToOne: false;
            referencedRelation: 'reward_coupons';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_coupon_uses_food_order_id_fkey';
            columns: ['food_order_id'];
            isOneToOne: false;
            referencedRelation: 'food_orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_coupon_uses_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_coupons: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          description: string | null;
          ends_at: string | null;
          first_order_only: boolean;
          id: string;
          min_order: number;
          restaurant_id: string | null;
          restricted: boolean;
          starts_at: string | null;
          tier_id: string | null;
          type: string;
          usage_limit_per_user: number;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          description?: string | null;
          ends_at?: string | null;
          first_order_only?: boolean;
          id?: string;
          min_order?: number;
          restaurant_id?: string | null;
          restricted?: boolean;
          starts_at?: string | null;
          tier_id?: string | null;
          type: string;
          usage_limit_per_user?: number;
          value?: number;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          description?: string | null;
          ends_at?: string | null;
          first_order_only?: boolean;
          id?: string;
          min_order?: number;
          restaurant_id?: string | null;
          restricted?: boolean;
          starts_at?: string | null;
          tier_id?: string | null;
          type?: string;
          usage_limit_per_user?: number;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_coupons_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_coupons_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'reward_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_ledger: {
        Row: {
          amount: number;
          created_at: string;
          description: string;
          expires_at: string | null;
          id: number;
          idem_key: string;
          kind: string;
          profile_id: string;
          ref_id: string | null;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          description: string;
          expires_at?: string | null;
          id?: never;
          idem_key: string;
          kind: string;
          profile_id: string;
          ref_id?: string | null;
          source: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          description?: string;
          expires_at?: string | null;
          id?: never;
          idem_key?: string;
          kind?: string;
          profile_id?: string;
          ref_id?: string | null;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_ledger_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_mission_progress: {
        Row: {
          claimed_at: string | null;
          completed_at: string | null;
          mission_id: string;
          period_key: string;
          profile_id: string;
          progress: number;
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string | null;
          completed_at?: string | null;
          mission_id: string;
          period_key: string;
          profile_id: string;
          progress?: number;
        };
        Update: {
          claimed_at?: string | null;
          completed_at?: string | null;
          mission_id?: string;
          period_key?: string;
          profile_id?: string;
          progress?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_mission_progress_mission_id_fkey';
            columns: ['mission_id'];
            isOneToOne: false;
            referencedRelation: 'reward_missions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_mission_progress_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_missions: {
        Row: {
          active: boolean;
          description: string;
          ends_at: string | null;
          goal: number;
          icon: string;
          id: string;
          metric: string;
          period: string;
          position: number;
          reward_points: number;
          starts_at: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          description: string;
          ends_at?: string | null;
          goal: number;
          icon?: string;
          id?: string;
          metric: string;
          period?: string;
          position?: number;
          reward_points: number;
          starts_at?: string | null;
          title: string;
        };
        Update: {
          active?: boolean;
          description?: string;
          ends_at?: string | null;
          goal?: number;
          icon?: string;
          id?: string;
          metric?: string;
          period?: string;
          position?: number;
          reward_points?: number;
          starts_at?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      reward_prizes: {
        Row: {
          active: boolean;
          benefit: Json | null;
          category: string;
          conditions: string[];
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          partner_name: string | null;
          partner_restaurant_id: string | null;
          photo_path: string | null;
          points_cost: number;
          position: number;
          stock: number | null;
          validity_days: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          benefit?: Json | null;
          category: string;
          conditions?: string[];
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          partner_name?: string | null;
          partner_restaurant_id?: string | null;
          photo_path?: string | null;
          points_cost: number;
          position?: number;
          stock?: number | null;
          validity_days?: number;
        };
        Update: {
          active?: boolean;
          benefit?: Json | null;
          category?: string;
          conditions?: string[];
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          partner_name?: string | null;
          partner_restaurant_id?: string | null;
          photo_path?: string | null;
          points_cost?: number;
          position?: number;
          stock?: number | null;
          validity_days?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_prizes_partner_restaurant_id_fkey';
            columns: ['partner_restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_redemptions: {
        Row: {
          code: string;
          created_at: string;
          expires_at: string;
          id: string;
          points: number;
          prize_id: string;
          profile_id: string;
          status: string;
          used_at: string | null;
          used_order_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          points: number;
          prize_id: string;
          profile_id: string;
          status?: string;
          used_at?: string | null;
          used_order_id?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          points?: number;
          prize_id?: string;
          profile_id?: string;
          status?: string;
          used_at?: string | null;
          used_order_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_redemptions_prize_id_fkey';
            columns: ['prize_id'];
            isOneToOne: false;
            referencedRelation: 'reward_prizes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_redemptions_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reward_redemptions_used_order_id_fkey';
            columns: ['used_order_id'];
            isOneToOne: false;
            referencedRelation: 'food_orders';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_rules: {
        Row: {
          created_by: string | null;
          expiry_months: number;
          id: string;
          max_points_pct_order: number;
          min_points_redeem: number;
          pending_until: string;
          points_per_real: number;
          redeem_value_cents_per_point: number;
          valid_from: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          created_by?: string | null;
          expiry_months: number;
          id?: string;
          max_points_pct_order: number;
          min_points_redeem: number;
          pending_until?: string;
          points_per_real: number;
          redeem_value_cents_per_point: number;
          valid_from?: string;
          version: string;
        };
        Update: {
          created_by?: string | null;
          expiry_months?: number;
          id?: string;
          max_points_pct_order?: number;
          min_points_redeem?: number;
          pending_until?: string;
          points_per_real?: number;
          redeem_value_cents_per_point?: number;
          valid_from?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reward_rules_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reward_tiers: {
        Row: {
          benefits: NonNullable<Json>;
          color: string | null;
          free_deliveries_month: number | null;
          free_delivery_min_order: number | null;
          id: string;
          min_points_12m: number;
          multiplier: number;
          name: string;
          points_expire: boolean;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          benefits?: NonNullable<Json>;
          color?: string | null;
          free_deliveries_month?: number | null;
          free_delivery_min_order?: number | null;
          id?: string;
          min_points_12m: number;
          multiplier: number;
          name: string;
          points_expire?: boolean;
          position?: number;
        };
        Update: {
          benefits?: NonNullable<Json>;
          color?: string | null;
          free_deliveries_month?: number | null;
          free_delivery_min_order?: number | null;
          id?: string;
          min_points_12m?: number;
          multiplier?: number;
          name?: string;
          points_expire?: boolean;
          position?: number;
        };
        Relationships: [];
      };
      route_cache: {
        Row: {
          created_at: string;
          from_lat: number;
          from_lng: number;
          km: number;
          minutes: number | null;
          to_lat: number;
          to_lng: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          from_lat: number;
          from_lng: number;
          km: number;
          minutes?: number | null;
          to_lat: number;
          to_lng: number;
        };
        Update: {
          created_at?: string;
          from_lat?: number;
          from_lng?: number;
          km?: number;
          minutes?: number | null;
          to_lat?: number;
          to_lng?: number;
        };
        Relationships: [];
      };
      shifts: {
        Row: {
          address_id: string;
          cancel_reason: string | null;
          city_id: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string;
          created_at: string;
          customer_id: string;
          date: string;
          end_time: string;
          extra_amount: number;
          extra_hours: number;
          fees: number;
          fuel_amount: number;
          fuel_included: boolean;
          id: string;
          notes: string | null;
          origin: string;
          per_delivery_amount: number;
          per_delivery_fee_included: boolean;
          processing_fee: number;
          respond_by: string;
          source_slug: string | null;
          start_time: string;
          status: Database['public']['Enums']['shift_status'];
          total: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_id: string;
          cancel_reason?: string | null;
          city_id: string;
          company_id?: string | null;
          courier_amount: number;
          courier_id: string;
          created_at?: string;
          customer_id: string;
          date: string;
          end_time: string;
          extra_amount?: number;
          extra_hours?: number;
          fees: number;
          fuel_amount?: number;
          fuel_included: boolean;
          id?: string;
          notes?: string | null;
          origin?: string;
          per_delivery_amount?: number;
          per_delivery_fee_included: boolean;
          processing_fee?: number;
          respond_by: string;
          source_slug?: string | null;
          start_time: string;
          status?: Database['public']['Enums']['shift_status'];
          total: number;
          updated_at?: string;
        };
        Update: {
          address_id?: string;
          cancel_reason?: string | null;
          city_id?: string;
          company_id?: string | null;
          courier_amount?: number;
          courier_id?: string;
          created_at?: string;
          customer_id?: string;
          date?: string;
          end_time?: string;
          extra_amount?: number;
          extra_hours?: number;
          fees?: number;
          fuel_amount?: number;
          fuel_included?: boolean;
          id?: string;
          notes?: string | null;
          origin?: string;
          per_delivery_amount?: number;
          per_delivery_fee_included?: boolean;
          processing_fee?: number;
          respond_by?: string;
          source_slug?: string | null;
          start_time?: string;
          status?: Database['public']['Enums']['shift_status'];
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shifts_address_id_fkey';
            columns: ['address_id'];
            isOneToOne: false;
            referencedRelation: 'addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shifts_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'shifts_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      support_tickets: {
        Row: {
          assignee_id: string | null;
          category: string;
          created_at: string;
          id: string;
          opener_id: string;
          order_id: string | null;
          priority: Database['public']['Enums']['ticket_priority'];
          shift_id: string | null;
          status: Database['public']['Enums']['ticket_status'];
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignee_id?: string | null;
          category: string;
          created_at?: string;
          id?: string;
          opener_id: string;
          order_id?: string | null;
          priority?: Database['public']['Enums']['ticket_priority'];
          shift_id?: string | null;
          status?: Database['public']['Enums']['ticket_status'];
          subject: string;
          updated_at?: string;
        };
        Update: {
          assignee_id?: string | null;
          category?: string;
          created_at?: string;
          id?: string;
          opener_id?: string;
          order_id?: string | null;
          priority?: Database['public']['Enums']['ticket_priority'];
          shift_id?: string | null;
          status?: Database['public']['Enums']['ticket_status'];
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_tickets_assignee_id_fkey';
            columns: ['assignee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'support_tickets_opener_id_fkey';
            columns: ['opener_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'support_tickets_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'support_tickets_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
      threads: {
        Row: {
          created_at: string;
          food_order_id: string | null;
          id: string;
          order_id: string | null;
          shift_id: string | null;
          ticket_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          food_order_id?: string | null;
          id?: string;
          order_id?: string | null;
          shift_id?: string | null;
          ticket_id?: string | null;
        };
        Update: {
          created_at?: string;
          food_order_id?: string | null;
          id?: string;
          order_id?: string | null;
          shift_id?: string | null;
          ticket_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'threads_food_order_id_fkey';
            columns: ['food_order_id'];
            isOneToOne: true;
            referencedRelation: 'food_orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'threads_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'threads_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: true;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'threads_ticket_id_fkey';
            columns: ['ticket_id'];
            isOneToOne: true;
            referencedRelation: 'support_tickets';
            referencedColumns: ['id'];
          },
        ];
      };
      wallet_entries: {
        Row: {
          amount: number;
          courier_id: string;
          created_at: string;
          description: string | null;
          id: string;
          kind: Database['public']['Enums']['wallet_kind'];
          order_id: string | null;
          payout_id: string | null;
          referral_commission_id: string | null;
          shift_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          courier_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          kind: Database['public']['Enums']['wallet_kind'];
          order_id?: string | null;
          payout_id?: string | null;
          referral_commission_id?: string | null;
          shift_id?: string | null;
        };
        Update: {
          amount?: number;
          courier_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['wallet_kind'];
          order_id?: string | null;
          payout_id?: string | null;
          referral_commission_id?: string | null;
          shift_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'wallet_entries_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'wallet_entries_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'wallet_entries_payout_id_fkey';
            columns: ['payout_id'];
            isOneToOne: false;
            referencedRelation: 'payouts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'wallet_entries_referral_commission_id_fkey';
            columns: ['referral_commission_id'];
            isOneToOne: false;
            referencedRelation: 'referral_commissions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'wallet_entries_shift_id_fkey';
            columns: ['shift_id'];
            isOneToOne: false;
            referencedRelation: 'shifts';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      courier_wallet_balance: {
        Row: {
          balance: number | null;
          courier_id: string | null;
          last_entry_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'wallet_entries_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['profile_id'];
          },
        ];
      };
    };
    Functions: {
      add_order_bonus: {
        Args: { p_amount: number; p_order_id: string };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_pix_key: {
        Args: {
          p_key: string;
          p_type: Database['public']['Enums']['pix_key_type'];
        };
        Returns: {
          courier_id: string;
          created_at: string;
          id: string;
          key_encrypted: string;
          key_masked: string;
          type: Database['public']['Enums']['pix_key_type'];
          verified: boolean;
        };
        SetofOptions: {
          from: '*';
          to: 'pix_keys';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_campaign_days: { Args: { p_campaign: string }; Returns: Json };
      admin_campaign_duplicate: {
        Args: { p_id: string };
        Returns: {
          activated_at: string | null;
          banner_image: string | null;
          banner_text: string | null;
          banner_title: string;
          budget: number;
          budget_alerted_at: string | null;
          city_id: string | null;
          config: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          kind: string;
          name: string;
          rules: string | null;
          starts_at: string;
          status: string;
          ui: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'campaigns';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_campaign_reward_action: {
        Args: { p_action: string; p_id: string; p_note?: string };
        Returns: {
          amount: number;
          campaign_id: string;
          courier_id: string;
          created_at: string;
          decided_by: string | null;
          id: string;
          kind: string;
          note: string | null;
          prize: string | null;
          related_id: string | null;
          release_at: string;
          status: string;
          tier: number;
          updated_at: string;
          wallet_entry_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'campaign_rewards';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_campaign_rewards: { Args: { p_campaign: string }; Returns: Json };
      admin_campaign_save: {
        Args: { p: Json };
        Returns: {
          activated_at: string | null;
          banner_image: string | null;
          banner_text: string | null;
          banner_title: string;
          budget: number;
          budget_alerted_at: string | null;
          city_id: string | null;
          config: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          kind: string;
          name: string;
          rules: string | null;
          starts_at: string;
          status: string;
          ui: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'campaigns';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_campaign_status: {
        Args: { p_id: string; p_status: string };
        Returns: {
          activated_at: string | null;
          banner_image: string | null;
          banner_text: string | null;
          banner_title: string;
          budget: number;
          budget_alerted_at: string | null;
          city_id: string | null;
          config: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          kind: string;
          name: string;
          rules: string | null;
          starts_at: string;
          status: string;
          ui: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'campaigns';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_campaigns: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_city_weather: { Args: { p_city: string }; Returns: Json };
      admin_confirm_invoice: {
        Args: { p_company: string; p_month: string };
        Returns: number;
      };
      admin_courier_detail: { Args: { p_courier: string }; Returns: Json };
      admin_couriers: {
        Args: { p_filter?: string; p_q?: string };
        Returns: Json;
      };
      admin_customers: { Args: { p_q?: string }; Returns: Json };
      admin_fail_payout: {
        Args: { p_payout: string; p_reason: string };
        Returns: {
          amount: number;
          courier_id: string;
          failure_reason: string | null;
          fee: number;
          id: string;
          paid_at: string | null;
          pix_key_id: string;
          provider_ref: string | null;
          requested_at: string;
          status: Database['public']['Enums']['payout_status'];
        };
        SetofOptions: {
          from: '*';
          to: 'payouts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_finance: { Args: { p_from: string; p_to: string }; Returns: Json };
      admin_food_cancel: {
        Args: { p_order: string; p_reason: string };
        Returns: {
          accept_deadline: string;
          accept_reminders: number;
          accepted_at: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          code: string;
          coupon_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          delivered_by: string;
          delivery_discount: number;
          delivery_fee: number;
          delivery_order_id: string | null;
          discount_coupon: number;
          discount_points: number;
          dropoff_address_id: string;
          id: string;
          idem_key: string | null;
          items: NonNullable<Json>;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          points_earned: number;
          points_used: number;
          prep_minutes: number | null;
          ready_at: string | null;
          redemption_id: string | null;
          restaurant_id: string;
          scheduled_for: string | null;
          status: string;
          subtotal: number;
          tier_free_delivery: boolean;
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'food_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_food_orders: { Args: { p_filter?: string }; Returns: Json };
      admin_food_rewards_report: {
        Args: { p_from: string; p_to: string };
        Returns: Json;
      };
      admin_live: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_publish_referral_rules: {
        Args: { p_months: number; p_pct: number; p_release_days: number };
        Returns: {
          id: string;
          months: number;
          pct: number;
          published_at: string;
          published_by: string | null;
          release_days: number;
          starts_on: string;
          version: string;
        };
        SetofOptions: {
          from: '*';
          to: 'referral_rule_versions';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_referral_action: {
        Args: { p_action: string; p_note?: string; p_referral: string };
        Returns: undefined;
      };
      admin_referrals: { Args: { p_month?: string }; Returns: Json };
      admin_reports: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_restaurant_create: {
        Args: {
          p_category: string;
          p_city: string;
          p_name: string;
          p_owner_phone: string;
          p_slug: string;
        };
        Returns: Json;
      };
      admin_restaurant_set: {
        Args: {
          p_is_demo?: boolean;
          p_reason?: string;
          p_restaurant: string;
          p_status?: string;
        };
        Returns: undefined;
      };
      admin_restaurants: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_review_document: {
        Args: {
          p_approve: boolean;
          p_doc: string;
          p_expires?: string;
          p_reason?: string;
        };
        Returns: {
          courier_id: string;
          created_at: string;
          expires_at: string | null;
          id: string;
          kind: Database['public']['Enums']['document_kind'];
          reason: string | null;
          reviewed_at: string | null;
          reviewer_id: string | null;
          status: Database['public']['Enums']['document_status'];
          storage_path: string;
        };
        SetofOptions: {
          from: '*';
          to: 'courier_documents';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_reward_accounts: { Args: { p_search: string }; Returns: Json };
      admin_reward_adjust: {
        Args: { p_amount: number; p_profile: string; p_reason: string };
        Returns: Json;
      };
      admin_reward_rule_new: {
        Args: { p_rule: Json };
        Returns: {
          created_by: string | null;
          expiry_months: number;
          id: string;
          max_points_pct_order: number;
          min_points_redeem: number;
          pending_until: string;
          points_per_real: number;
          redeem_value_cents_per_point: number;
          valid_from: string;
          version: string;
        };
        SetofOptions: {
          from: '*';
          to: 'reward_rules';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_company_free_until: {
        Args: { p_company: string; p_until: string };
        Returns: undefined;
      };
      admin_set_courier_status: {
        Args: {
          p_courier: string;
          p_reason?: string;
          p_status: Database['public']['Enums']['courier_status'];
        };
        Returns: {
          bio: string | null;
          created_at: string;
          daily_goal: number;
          deliveries_count: number;
          docs_pending: boolean;
          last_lat: number | null;
          last_lng: number | null;
          last_seen_at: string | null;
          online: boolean;
          online_day: string | null;
          online_day_seconds: number;
          online_since: string | null;
          profile_id: string;
          rating_avg: number;
          rating_count: number;
          show_rate: number;
          status: Database['public']['Enums']['courier_status'];
          updated_at: string;
          verified_at: string | null;
          years_exp: number;
        };
        SetofOptions: {
          from: '*';
          to: 'couriers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_rain: {
        Args: { p_city: string; p_raining: boolean };
        Returns: Json;
      };
      admin_set_role: {
        Args: {
          p_profile: string;
          p_role: Database['public']['Enums']['admin_role'];
        };
        Returns: undefined;
      };
      admin_set_setting: {
        Args: { p_key: string; p_value: Json };
        Returns: undefined;
      };
      admin_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_team: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_tickets: { Args: { p_status?: string }; Returns: Json };
      admin_unblock_referral_code: {
        Args: { p_courier: string };
        Returns: undefined;
      };
      attach_phone: {
        Args: {
          p_phone: string;
          p_role: Database['public']['Enums']['user_role'];
          p_user: string;
        };
        Returns: undefined;
      };
      campaigns_close_expired: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      campaigns_notice_tick: { Args: Record<PropertyKey, never>; Returns: number };
      campaigns_tick: { Args: Record<PropertyKey, never>; Returns: number };
      clear_history: {
        Args: { p_kinds: string[] };
        Returns: undefined;
      };
      cancel_shift: {
        Args: { p_reason?: string; p_shift: string };
        Returns: {
          address_id: string;
          cancel_reason: string | null;
          city_id: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string;
          created_at: string;
          customer_id: string;
          date: string;
          end_time: string;
          extra_amount: number;
          extra_hours: number;
          fees: number;
          fuel_amount: number;
          fuel_included: boolean;
          id: string;
          notes: string | null;
          origin: string;
          per_delivery_amount: number;
          per_delivery_fee_included: boolean;
          processing_fee: number;
          respond_by: string;
          source_slug: string | null;
          start_time: string;
          status: Database['public']['Enums']['shift_status'];
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shifts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      chat_reply_minutes: { Args: { p_restaurant?: string }; Returns: number };
      claim_restaurant_invites: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      cnpj_available: { Args: { p_cnpj: string }; Returns: boolean };
      company_daily_notices: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      company_dashboard: { Args: { p_company: string }; Returns: Json };
      company_decide_order: {
        Args: { p_approve: boolean; p_order: string };
        Returns: Json;
      };
      company_team: { Args: { p_company: string }; Returns: Json };
      complete_shifts: { Args: Record<PropertyKey, never>; Returns: number };
      complete_signup: {
        Args: {
          p_cpf?: string;
          p_email?: string;
          p_full_name: string;
          p_terms_version?: string;
        };
        Returns: {
          admin_role: Database['public']['Enums']['admin_role'] | null;
          avatar_url: string | null;
          city_id: string | null;
          contact_email: string | null;
          cpf_encrypted: string | null;
          cpf_index: string | null;
          cpf_masked: string | null;
          created_at: string;
          deleted_at: string | null;
          full_name: string;
          id: string;
          notification_prefs: NonNullable<Json>;
          phone: string | null;
          role: Database['public']['Enums']['user_role'];
          theme: Database['public']['Enums']['theme_pref'];
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_payment: {
        Args: { p_order_id: string; p_provider_ref: string };
        Returns: undefined;
      };
      courier_campaign_activate: { Args: { p_campaign: string }; Returns: Json };
      courier_campaigns: { Args: Record<PropertyKey, never>; Returns: Json };
      courier_catalog: {
        Args: { p_city: string; p_lat?: number; p_lng?: number };
        Returns: {
          avatar_url: string;
          bio: string;
          courier_id: string;
          deliveries_count: number;
          distance_km: number;
          equipment: string[];
          extra_hour: number;
          fuel_rule: Database['public']['Enums']['fuel_rule'];
          full_name: string;
          online: boolean;
          rating_avg: number;
          rating_count: number;
          shift_hours: number;
          shift_price: number;
          show_rate: number;
          vehicle_model: string;
          years_exp: number;
        }[];
      };
      courier_claim_referral: { Args: { p_code: string }; Returns: Json };
      courier_dashboard: { Args: Record<PropertyKey, never>; Returns: Json };
      demand_zones: {
        Args: Record<PropertyKey, never>;
        Returns: { lat: number; lng: number; pedidos: number }[];
      };
      courier_next_shift: { Args: Record<PropertyKey, never>; Returns: Json };
      courier_onboarding: { Args: Record<PropertyKey, never>; Returns: Json };
      courier_referral_status: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      courier_upcoming_scheduled: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      create_company: {
        Args: {
          p_cnpj: string;
          p_district: string;
          p_lat?: number;
          p_legal_name: string;
          p_lng?: number;
          p_monthly_limit?: number;
          p_number: string;
          p_referral_code?: string;
          p_street: string;
          p_trade_name: string;
        };
        Returns: {
          city_id: string | null;
          cnpj: string;
          created_at: string;
          created_by: string | null;
          free_until: string | null;
          id: string;
          legal_name: string;
          main_address_id: string | null;
          monthly_limit_default: number | null;
          trade_name: string;
        };
        SetofOptions: {
          from: '*';
          to: 'companies';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_direct_order: {
        Args: {
          p_category: Database['public']['Enums']['delivery_category'];
          p_company_id?: string;
          p_courier: string;
          p_dropoff: Json;
          p_notes?: string;
          p_payment_method?: Database['public']['Enums']['payment_method'];
          p_pickup: Json;
          p_recipient_name: string;
          p_recipient_phone?: string;
          p_scheduled_for?: string;
          p_size: Database['public']['Enums']['package_size'];
          p_slug: string;
        };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_express_order: {
        Args: {
          p_category: Database['public']['Enums']['delivery_category'];
          p_company_id?: string;
          p_dropoff: Json;
          p_notes?: string;
          p_payment_method?: Database['public']['Enums']['payment_method'];
          p_pickup: Json;
          p_recipient_name: string;
          p_recipient_phone?: string;
          p_rrule?: string;
          p_scheduled_for?: string;
          p_size: Database['public']['Enums']['package_size'];
        };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_shift: {
        Args: {
          p_address: Json;
          p_company?: string;
          p_courier: string;
          p_date: string;
          p_end: string;
          p_include_per_delivery?: boolean;
          p_notes?: string;
          p_start: string;
        };
        Returns: {
          address_id: string;
          cancel_reason: string | null;
          city_id: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string;
          created_at: string;
          customer_id: string;
          date: string;
          end_time: string;
          extra_amount: number;
          extra_hours: number;
          fees: number;
          fuel_amount: number;
          fuel_included: boolean;
          id: string;
          notes: string | null;
          origin: string;
          per_delivery_amount: number;
          per_delivery_fee_included: boolean;
          processing_fee: number;
          respond_by: string;
          source_slug: string | null;
          start_time: string;
          status: Database['public']['Enums']['shift_status'];
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shifts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_shift_direct: {
        Args: {
          p_address: Json;
          p_company?: string;
          p_courier: string;
          p_date: string;
          p_end: string;
          p_include_per_delivery?: boolean;
          p_notes?: string;
          p_slug: string;
          p_start: string;
        };
        Returns: {
          address_id: string;
          cancel_reason: string | null;
          city_id: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string;
          created_at: string;
          customer_id: string;
          date: string;
          end_time: string;
          extra_amount: number;
          extra_hours: number;
          fees: number;
          fuel_amount: number;
          fuel_included: boolean;
          id: string;
          notes: string | null;
          origin: string;
          per_delivery_amount: number;
          per_delivery_fee_included: boolean;
          processing_fee: number;
          respond_by: string;
          source_slug: string | null;
          start_time: string;
          status: Database['public']['Enums']['shift_status'];
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shifts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      custom_access_token_hook: { Args: { event: Json }; Returns: Json };
      customer_referral_claim: {
        Args: { p_code: string; p_device?: string };
        Returns: Json;
      };
      customer_referral_preview: { Args: { p_code: string }; Returns: Json };
      delete_my_account: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      dev_simulate_shift: {
        Args: { p_shift: string };
        Returns: {
          address_id: string;
          cancel_reason: string | null;
          city_id: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string;
          created_at: string;
          customer_id: string;
          date: string;
          end_time: string;
          extra_amount: number;
          extra_hours: number;
          fees: number;
          fuel_amount: number;
          fuel_included: boolean;
          id: string;
          notes: string | null;
          origin: string;
          per_delivery_amount: number;
          per_delivery_fee_included: boolean;
          processing_fee: number;
          respond_by: string;
          source_slug: string | null;
          start_time: string;
          status: Database['public']['Enums']['shift_status'];
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shifts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      dev_simulate_step: { Args: { p_order_id: string }; Returns: Json };
      direct_order_options: { Args: { p_order: string }; Returns: Json };
      expire_company_approvals: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      expire_offers: { Args: Record<PropertyKey, never>; Returns: number };
      food_accept_reminders: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      food_accept_timeout: { Args: Record<PropertyKey, never>; Returns: number };
      food_for_delivery: { Args: { p_order: string }; Returns: Json };
      food_last_orders: { Args: { p_limit?: number }; Returns: Json };
      food_store_coupons: { Args: Record<PropertyKey, never>; Returns: Json };
      food_order_cancel: {
        Args: { p_order: string; p_reason?: string };
        Returns: {
          accept_deadline: string;
          accept_reminders: number;
          accepted_at: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          code: string;
          coupon_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          delivered_by: string;
          delivery_discount: number;
          delivery_fee: number;
          delivery_order_id: string | null;
          discount_coupon: number;
          discount_points: number;
          dropoff_address_id: string;
          id: string;
          idem_key: string | null;
          items: NonNullable<Json>;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          points_earned: number;
          points_used: number;
          prep_minutes: number | null;
          ready_at: string | null;
          redemption_id: string | null;
          restaurant_id: string;
          scheduled_for: string | null;
          status: string;
          subtotal: number;
          tier_free_delivery: boolean;
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'food_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      food_order_create: {
        Args: {
          p_coupon?: string;
          p_dropoff: Json;
          p_idem?: string;
          p_items: Json;
          p_notes?: string;
          p_payment_method?: Database['public']['Enums']['payment_method'];
          p_points?: number;
          p_redemption?: string;
          p_restaurant: string;
          p_tier_delivery?: boolean;
        };
        Returns: {
          accept_deadline: string;
          accept_reminders: number;
          accepted_at: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          code: string;
          coupon_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          delivered_by: string;
          delivery_discount: number;
          delivery_fee: number;
          delivery_order_id: string | null;
          discount_coupon: number;
          discount_points: number;
          dropoff_address_id: string;
          id: string;
          idem_key: string | null;
          items: NonNullable<Json>;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          points_earned: number;
          points_used: number;
          prep_minutes: number | null;
          ready_at: string | null;
          redemption_id: string | null;
          restaurant_id: string;
          scheduled_for: string | null;
          status: string;
          subtotal: number;
          tier_free_delivery: boolean;
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'food_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      food_order_transition: {
        Args: {
          p_order: string;
          p_prep_minutes?: number;
          p_reason?: string;
          p_to: string;
        };
        Returns: {
          accept_deadline: string;
          accept_reminders: number;
          accepted_at: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          code: string;
          coupon_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          delivered_by: string;
          delivery_discount: number;
          delivery_fee: number;
          delivery_order_id: string | null;
          discount_coupon: number;
          discount_points: number;
          dropoff_address_id: string;
          id: string;
          idem_key: string | null;
          items: NonNullable<Json>;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          points_earned: number;
          points_used: number;
          prep_minutes: number | null;
          ready_at: string | null;
          redemption_id: string | null;
          restaurant_id: string;
          scheduled_for: string | null;
          status: string;
          subtotal: number;
          tier_free_delivery: boolean;
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'food_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      food_quote: {
        Args: {
          p_coupon?: string;
          p_dropoff?: Json;
          p_items: Json;
          p_points?: number;
          p_redemption?: string;
          p_restaurant: string;
          p_tier_delivery?: boolean;
        };
        Returns: Json;
      };
      food_redispatch: {
        Args: { p_order: string };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      food_restaurants: {
        Args: { p_lat?: number; p_lng?: number };
        Returns: Json;
      };
      food_retry_dispatch_tick: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      food_store_delivers: {
        Args: { p_order: string };
        Returns: {
          accept_deadline: string;
          accept_reminders: number;
          accepted_at: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          code: string;
          coupon_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          delivered_by: string;
          delivery_discount: number;
          delivery_fee: number;
          delivery_order_id: string | null;
          discount_coupon: number;
          discount_points: number;
          dropoff_address_id: string;
          id: string;
          idem_key: string | null;
          items: NonNullable<Json>;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          points_earned: number;
          points_used: number;
          prep_minutes: number | null;
          ready_at: string | null;
          redemption_id: string | null;
          restaurant_id: string;
          scheduled_for: string | null;
          status: string;
          subtotal: number;
          tier_free_delivery: boolean;
          total: number;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'food_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      get_security_code: { Args: { p_order_id: string }; Returns: string };
      haversine_km: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number };
        Returns: number;
      };
      invite_company_member: {
        Args: { p_company: string; p_monthly_limit?: number; p_phone: string };
        Returns: {
          accepted_at: string | null;
          company_id: string;
          created_at: string;
          id: string;
          invited_by: string | null;
          monthly_limit: number | null;
          phone: string;
        };
        SetofOptions: {
          from: '*';
          to: 'company_invites';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      invite_restaurant_member: {
        Args: { p_phone: string; p_restaurant: string; p_role?: string };
        Returns: {
          accepted_at: string | null;
          created_at: string;
          id: string;
          invited_by: string | null;
          phone: string;
          restaurant_id: string;
          role: string;
        };
        SetofOptions: {
          from: '*';
          to: 'restaurant_invites';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      is_valid_cnpj: { Args: { p: string }; Returns: boolean };
      is_valid_cpf: { Args: { p: string }; Returns: boolean };
      mark_notifications_read: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      mark_notifications_read_ids: {
        Args: { p_ids: string[] };
        Returns: number;
      };
      mark_thread_read: { Args: { p_thread: string }; Returns: number };
      my_conversations: { Args: Record<PropertyKey, never>; Returns: Json };
      my_customer_referral: { Args: Record<PropertyKey, never>; Returns: Json };
      my_missions: { Args: Record<PropertyKey, never>; Returns: Json };
      my_page_stats: { Args: { p_days?: number }; Returns: Json };
      my_pending_actions: { Args: Record<PropertyKey, never>; Returns: Json };
      my_pending_referral_commissions: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      my_redemptions: { Args: Record<PropertyKey, never>; Returns: Json };
      my_referral_code: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          blocked_reason: string | null;
          code: string;
          courier_id: string;
          created_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'referral_codes';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_referral_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      my_referrals: { Args: Record<PropertyKey, never>; Returns: Json };
      my_restaurants: { Args: Record<PropertyKey, never>; Returns: Json };
      my_rewards: { Args: Record<PropertyKey, never>; Returns: Json };
      my_unread_messages: { Args: Record<PropertyKey, never>; Returns: number };
      nearby_couriers: {
        Args: { p_city: string };
        Returns: {
          lat: number;
          lng: number;
        }[];
      };
      notification_refs: {
        Args: { p_orders: string[]; p_shifts?: string[] };
        Returns: Json;
      };
      open_direct_order: {
        Args: { p_order: string };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      open_ticket: {
        Args: {
          p_category: string;
          p_message: string;
          p_order?: string;
          p_shift?: string;
          p_subject: string;
        };
        Returns: Json;
      };
      order_customers: { Args: { p_orders: string[] }; Returns: Json };
      otp_consume: {
        Args: { p_code: string; p_phone: string };
        Returns: string;
      };
      otp_issue: { Args: { p_phone: string }; Returns: string };
      profile_id_by_phone: { Args: { p_phone: string }; Returns: string };
      public_page: { Args: { p_slug: string }; Returns: Json };
      publish_page: {
        Args: {
          p_display_name: string;
          p_services: string[];
          p_slug: string;
          p_status?: string;
        };
        Returns: {
          courier_id: string;
          created_at: string;
          display_name: string;
          published_at: string | null;
          services: string[];
          slug: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'courier_public_pages';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      push_vapid_keys: { Args: Record<PropertyKey, never>; Returns: Json };
      quote_direct: {
        Args: {
          p_at?: string;
          p_distance_km: number;
          p_size: Database['public']['Enums']['package_size'];
        };
        Returns: Json;
      };
      quote_express: {
        Args: {
          p_at?: string;
          p_city: string;
          p_distance_km: number;
          p_size: Database['public']['Enums']['package_size'];
        };
        Returns: Json;
      };
      quote_shift: {
        Args: {
          p_courier: string;
          p_end: string;
          p_include_per_delivery?: boolean;
          p_start: string;
        };
        Returns: Json;
      };
      quote_shift_direct: {
        Args: {
          p_courier: string;
          p_end: string;
          p_include_per_delivery?: boolean;
          p_start: string;
        };
        Returns: Json;
      };
      record_page_event: {
        Args: { p_kind: string; p_session?: string; p_slug: string };
        Returns: undefined;
      };
      referral_code_owner: { Args: { p_code: string }; Returns: Json };
      referral_detail: { Args: { p_referral: string }; Returns: Json };
      refresh_all_docs_pending: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      release_scheduled_orders: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      request_payout: {
        Args: { p_amount: number; p_pix_key?: string };
        Returns: {
          amount: number;
          courier_id: string;
          failure_reason: string | null;
          fee: number;
          id: string;
          paid_at: string | null;
          pix_key_id: string;
          provider_ref: string | null;
          requested_at: string;
          status: Database['public']['Enums']['payout_status'];
        };
        SetofOptions: {
          from: '*';
          to: 'payouts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reschedule_direct_order: {
        Args: { p_at: string; p_order: string };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      respond_offer: {
        Args: { p_accept: boolean; p_offer_id: string };
        Returns: {
          amount: number;
          courier_id: string;
          created_at: string;
          distance_km: number | null;
          expires_at: string;
          id: string;
          order_id: string | null;
          responded_at: string | null;
          response: Database['public']['Enums']['offer_response'] | null;
          shift_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'order_offers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      restaurant_chat: { Args: { p_food_order: string }; Returns: Json };
      restaurant_orders: { Args: { p_restaurant: string }; Returns: Json };
      restaurant_redemption_check: {
        Args: { p_code: string; p_restaurant: string };
        Returns: Json;
      };
      restaurant_redemption_use: {
        Args: { p_code: string; p_restaurant: string };
        Returns: Json;
      };
      restaurant_reorder: {
        Args: { p_ids: string[]; p_kind: string; p_restaurant: string };
        Returns: undefined;
      };
      restaurant_set_address: {
        Args: {
          p_complement?: string;
          p_district: string;
          p_lat?: number;
          p_lng?: number;
          p_number: string;
          p_restaurant: string;
          p_street: string;
        };
        Returns: {
          city_id: string;
          company_id: string | null;
          complement: string | null;
          created_at: string;
          district: string;
          id: string;
          is_favorite: boolean;
          label: string | null;
          lat: number;
          lng: number;
          notes: string | null;
          number: string;
          owner_profile_id: string | null;
          street: string;
        };
        SetofOptions: {
          from: '*';
          to: 'addresses';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      restaurant_set_available: {
        Args: { p_available: boolean; p_id: string; p_kind: string };
        Returns: undefined;
      };
      restaurant_set_open: {
        Args: { p_open: boolean; p_restaurant: string };
        Returns: undefined;
      };
      restaurant_team: { Args: { p_restaurant: string }; Returns: Json };
      restaurant_unread: { Args: { p_restaurant: string }; Returns: Json };
      rewards_claim_mission: { Args: { p_mission: string }; Returns: Json };
      rewards_daily: { Args: Record<PropertyKey, never>; Returns: Json };
      rewards_redeem: { Args: { p_prize: string }; Returns: Json };
      search_places: {
        Args: { p_city?: string; p_query: string };
        Returns: {
          address_id: string;
          district: string;
          label: string;
          lat: number;
          lng: number;
          number: string;
          source: string;
          street: string;
        }[];
      };
      set_my_cpf: { Args: { p_cpf: string }; Returns: undefined };
      shift_parties: { Args: { p_shift: string }; Returns: Json };
      slug_available: { Args: { p_slug: string }; Returns: boolean };
      submit_courier_application: {
        Args: Record<PropertyKey, never>;
        Returns: Database['public']['Enums']['courier_status'];
      };
      ticket_thread: { Args: { p_ticket: string }; Returns: Json };
      transition_order: {
        Args: {
          p_lat?: number;
          p_lng?: number;
          p_order_id: string;
          p_reason?: string;
          p_to: Database['public']['Enums']['order_status'];
        };
        Returns: {
          accepted_at: string | null;
          approval_deadline: string | null;
          approval_status: string | null;
          campaign_bonus: number;
          campaign_id: string | null;
          campaign_platform: number;
          cancel_reason: string | null;
          cancelled_by: string | null;
          category: Database['public']['Enums']['delivery_category'];
          city_id: string;
          code: string;
          company_id: string | null;
          courier_amount: number;
          courier_id: string | null;
          created_at: string;
          customer_id: string;
          delivered_at: string | null;
          direct_courier_id: string | null;
          distance_km: number;
          dropoff_address_id: string;
          duration_min: number | null;
          expired_offers: number;
          food_order_id: string | null;
          id: string;
          notes: string | null;
          origin: string;
          paid_at: string | null;
          parent_order_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          payment_status: Database['public']['Enums']['payment_status'];
          picked_up_at: string | null;
          pickup_address_id: string;
          platform_amount: number;
          price_base: number;
          price_bonus: number;
          price_distance: number;
          price_fees: number;
          price_night: number;
          price_service: number;
          price_total: number;
          pricing_rule_id: string | null;
          processing_fee: number;
          recipient_id: string | null;
          recipient_name: string;
          recipient_phone: string | null;
          recurrence_rule: string | null;
          refunded_at: string | null;
          scheduled_for: string | null;
          simulated: boolean;
          size: Database['public']['Enums']['package_size'];
          source_slug: string | null;
          status: Database['public']['Enums']['order_status'];
          type: Database['public']['Enums']['order_type'];
          updated_at: string;
          weight_kg: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      verify_security_code: {
        Args: { p_code: string; p_order_id: string };
        Returns: Json;
      };
      weather_tick: { Args: Record<PropertyKey, never>; Returns: number };
    };
    Enums: {
      admin_role: 'super_admin' | 'operacao' | 'financeiro' | 'suporte';
      availability_kind: 'disponivel' | 'bloqueado';
      courier_status: 'pendente' | 'em_analise' | 'aprovado' | 'bloqueado';
      delivery_category: 'documentos' | 'compras' | 'pecas' | 'presente' | 'outros';
      document_kind: 'cnh_frente' | 'cnh_verso' | 'crlv' | 'selfie';
      document_status: 'enviado' | 'em_analise' | 'aprovado' | 'recusado';
      fuel_rule: 'incluso' | 'parte';
      member_role: 'admin' | 'solicitante';
      notification_channel: 'push' | 'whatsapp' | 'sms';
      notification_status: 'pendente' | 'enviada' | 'falhou' | 'simulada';
      offer_response: 'aceita' | 'recusada' | 'expirada';
      order_status:
        | 'pendente'
        | 'buscando'
        | 'aceita'
        | 'a_caminho_retirada'
        | 'coletado'
        | 'em_transito'
        | 'entregue'
        | 'cancelada'
        | 'sem_profissionais';
      order_type: 'express' | 'empresa' | 'agendada' | 'recorrente' | 'food';
      package_size: 'P' | 'M' | 'G';
      payment_method: 'pix' | 'cartao' | 'dinheiro' | 'faturado';
      payment_status: 'pendente' | 'autorizado' | 'pago' | 'estornado' | 'falhou';
      payout_status: 'solicitado' | 'processando' | 'pago' | 'falhou';
      pix_key_type: 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';
      report_status: 'aberta' | 'em_analise' | 'resolvida' | 'descartada';
      shift_status: 'aguardando' | 'confirmado' | 'recusado' | 'cancelado' | 'concluido';
      theme_pref: 'claro' | 'escuro' | 'sistema';
      ticket_priority: 'baixa' | 'media' | 'alta';
      ticket_status: 'aberto' | 'em_andamento' | 'aguardando_usuario' | 'resolvido';
      user_role: 'cliente' | 'empresa_membro' | 'motoboy' | 'admin';
      wallet_kind: 'ganho' | 'taxa' | 'saque' | 'ajuste' | 'indicacao';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      admin_role: ['super_admin', 'operacao', 'financeiro', 'suporte'],
      availability_kind: ['disponivel', 'bloqueado'],
      courier_status: ['pendente', 'em_analise', 'aprovado', 'bloqueado'],
      delivery_category: ['documentos', 'compras', 'pecas', 'presente', 'outros'],
      document_kind: ['cnh_frente', 'cnh_verso', 'crlv', 'selfie'],
      document_status: ['enviado', 'em_analise', 'aprovado', 'recusado'],
      fuel_rule: ['incluso', 'parte'],
      member_role: ['admin', 'solicitante'],
      notification_channel: ['push', 'whatsapp', 'sms'],
      notification_status: ['pendente', 'enviada', 'falhou', 'simulada'],
      offer_response: ['aceita', 'recusada', 'expirada'],
      order_status: [
        'pendente',
        'buscando',
        'aceita',
        'a_caminho_retirada',
        'coletado',
        'em_transito',
        'entregue',
        'cancelada',
        'sem_profissionais',
      ],
      order_type: ['express', 'empresa', 'agendada', 'recorrente', 'food'],
      package_size: ['P', 'M', 'G'],
      payment_method: ['pix', 'cartao', 'dinheiro', 'faturado'],
      payment_status: ['pendente', 'autorizado', 'pago', 'estornado', 'falhou'],
      payout_status: ['solicitado', 'processando', 'pago', 'falhou'],
      pix_key_type: ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'],
      report_status: ['aberta', 'em_analise', 'resolvida', 'descartada'],
      shift_status: ['aguardando', 'confirmado', 'recusado', 'cancelado', 'concluido'],
      theme_pref: ['claro', 'escuro', 'sistema'],
      ticket_priority: ['baixa', 'media', 'alta'],
      ticket_status: ['aberto', 'em_andamento', 'aguardando_usuario', 'resolvido'],
      user_role: ['cliente', 'empresa_membro', 'motoboy', 'admin'],
      wallet_kind: ['ganho', 'taxa', 'saque', 'ajuste', 'indicacao'],
    },
  },
} as const;
