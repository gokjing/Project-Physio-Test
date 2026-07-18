// Auto-generated Supabase types from database schema
// Generated at: 2026-05-21T05:16:23.671Z

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      appointments: {
        Row: {
          id: string
          location_id: string
          patient_id: string
          therapist_id: string | null
          service_id: string | null
          scheduled_at: string
          status: Database['public']['Enums']['appointment_status']
          revenue: number
          import_log_id: string | null
          created_at: string
          end_at: string | null
          patient_arrived: boolean | null
          did_not_arrive: boolean | null
          cancellation_time: string | null
          archived: boolean
          archived_at: string | null
        }
        Insert: {
          id?: string
          location_id: string
          patient_id: string
          therapist_id?: string | null
          service_id?: string | null
          scheduled_at: string
          status?: Database['public']['Enums']['appointment_status']
          revenue?: number
          import_log_id?: string | null
          created_at?: string
          end_at?: string | null
          patient_arrived?: boolean | null
          did_not_arrive?: boolean | null
          cancellation_time?: string | null
          archived?: boolean
          archived_at?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          patient_id?: string
          therapist_id?: string | null
          service_id?: string | null
          scheduled_at?: string
          status?: Database['public']['Enums']['appointment_status']
          revenue?: number
          import_log_id?: string | null
          created_at?: string
          end_at?: string | null
          patient_arrived?: boolean | null
          did_not_arrive?: boolean | null
          cancellation_time?: string | null
          archived?: boolean
          archived_at?: string | null
        }
      }
      audit_logs: {
        Row: {
          id: string
          location_id: string
          user_id: string | null
          action: string
          table_name: string
          record_id: string
          old_data: Json | null
          new_data: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          user_id?: string | null
          action: string
          table_name: string
          record_id: string
          old_data?: Json | null
          new_data?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          user_id?: string | null
          action?: string
          table_name?: string
          record_id?: string
          old_data?: Json | null
          new_data?: Json | null
          created_at?: string
        }
      }
      client_source_mapping: {
        Row: {
          id: string
          referral_type: string | null
          referral_extra_information: string | null
          applies_to_category: string | null
          match_scope: string
          match_type: string
          client_source_category: string
          client_source_label: string
          client_source_detail: string | null
          client_source_raw: string | null
          label_rule: string
          detail_rule: string
          priority: number
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          referral_type?: string | null
          referral_extra_information?: string | null
          applies_to_category?: string | null
          match_scope?: string
          match_type?: string
          client_source_category: string
          client_source_label: string
          client_source_detail?: string | null
          client_source_raw?: string | null
          label_rule?: string
          detail_rule?: string
          priority?: number
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          referral_type?: string | null
          referral_extra_information?: string | null
          applies_to_category?: string | null
          match_scope?: string
          match_type?: string
          client_source_category?: string
          client_source_label?: string
          client_source_detail?: string | null
          client_source_raw?: string | null
          label_rule?: string
          detail_rule?: string
          priority?: number
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      contact_mapping: {
        Row: {
          id: string
          location_id: string
          erp_contact_ref: string
          contact_id: string
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          erp_contact_ref: string
          contact_id: string
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          erp_contact_ref?: string
          contact_id?: string
          created_at?: string
        }
      }
      contacts: {
        Row: {
          id: string
          location_id: string
          partner_id: string | null
          first_name: string
          last_name: string
          email: string | null
          phone: string | null
          job_title: string | null
          status: string
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          location_id: string
          partner_id?: string | null
          first_name: string
          last_name: string
          email?: string | null
          phone?: string | null
          job_title?: string | null
          status?: string
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          partner_id?: string | null
          first_name?: string
          last_name?: string
          email?: string | null
          phone?: string | null
          job_title?: string | null
          status?: string
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      crm_activities: {
        Row: {
          id: string
          location_id: string
          partner_id: string | null
          contact_id: string | null
          opportunity_id: string | null
          title: string
          type: Database['public']['Enums']['activity_type']
          status: Database['public']['Enums']['activity_status']
          start_time: string
          end_time: string
          location_text: string | null
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          title: string
          type?: Database['public']['Enums']['activity_type']
          status?: Database['public']['Enums']['activity_status']
          start_time: string
          end_time: string
          location_text?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          title?: string
          type?: Database['public']['Enums']['activity_type']
          status?: Database['public']['Enums']['activity_status']
          start_time?: string
          end_time?: string
          location_text?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
      }
      crm_documents: {
        Row: {
          id: string
          location_id: string
          partner_id: string | null
          contact_id: string | null
          opportunity_id: string | null
          file_name: string
          file_path: string
          mime_type: string | null
          uploaded_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          file_name: string
          file_path: string
          mime_type?: string | null
          uploaded_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          file_name?: string
          file_path?: string
          mime_type?: string | null
          uploaded_by?: string | null
          created_at?: string
        }
      }
      crm_notes: {
        Row: {
          id: string
          location_id: string
          partner_id: string | null
          contact_id: string | null
          opportunity_id: string | null
          content: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          content: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          content?: string
          created_by?: string | null
          created_at?: string
        }
      }
      crm_opportunities: {
        Row: {
          id: string
          location_id: string
          partner_id: string | null
          contact_id: string | null
          title: string
          stage: Database['public']['Enums']['opportunity_stage']
          value: number
          probability: number
          expected_close_date: string | null
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          location_id: string
          partner_id?: string | null
          contact_id?: string | null
          title: string
          stage?: Database['public']['Enums']['opportunity_stage']
          value?: number
          probability?: number
          expected_close_date?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          partner_id?: string | null
          contact_id?: string | null
          title?: string
          stage?: Database['public']['Enums']['opportunity_stage']
          value?: number
          probability?: number
          expected_close_date?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      crm_tasks: {
        Row: {
          id: string
          location_id: string
          partner_id: string | null
          contact_id: string | null
          opportunity_id: string | null
          assigned_to: string | null
          title: string
          description: string | null
          status: Database['public']['Enums']['crm_task_status']
          priority: Database['public']['Enums']['crm_task_priority']
          due_date: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          assigned_to?: string | null
          title: string
          description?: string | null
          status?: Database['public']['Enums']['crm_task_status']
          priority?: Database['public']['Enums']['crm_task_priority']
          due_date?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          partner_id?: string | null
          contact_id?: string | null
          opportunity_id?: string | null
          assigned_to?: string | null
          title?: string
          description?: string | null
          status?: Database['public']['Enums']['crm_task_status']
          priority?: Database['public']['Enums']['crm_task_priority']
          due_date?: string | null
          created_by?: string | null
          created_at?: string
        }
      }
      import_logs: {
        Row: {
          id: string
          location_id: string
          user_id: string | null
          file_name: string
          detected_type: string
          status: Database['public']['Enums']['import_status']
          row_count: number
          error_summary: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          user_id?: string | null
          file_name: string
          detected_type: string
          status?: Database['public']['Enums']['import_status']
          row_count?: number
          error_summary?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          user_id?: string | null
          file_name?: string
          detected_type?: string
          status?: Database['public']['Enums']['import_status']
          row_count?: number
          error_summary?: Json | null
          created_at?: string
        }
      }
      invoice_item_category_mapping: {
        Row: {
          id: string
          item_name: string
          item_type: string | null
          analytics_category: string
          service_category: string | null
          package_type: string | null
          sessions_sold: number
          created_at: string
        }
        Insert: {
          id?: string
          item_name: string
          item_type?: string | null
          analytics_category: string
          service_category?: string | null
          package_type?: string | null
          sessions_sold?: number
          created_at?: string
        }
        Update: {
          id?: string
          item_name?: string
          item_type?: string | null
          analytics_category?: string
          service_category?: string | null
          package_type?: string | null
          sessions_sold?: number
          created_at?: string
        }
      }
      invoice_items: {
        Row: {
          id: string
          location_id: string
          invoice_id: string | null
          patient_id: string
          invoice_item_code: string | null
          invoice_number: string
          invoice_date: string
          item_code: string | null
          name: string
          type: string
          unit_price: number | null
          quantity: number | null
          total: number
          practitioner_id: string | null
          practitioner: string | null
          business: string | null
          archived: boolean
          archived_at: string | null
          import_log_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          invoice_id?: string | null
          patient_id: string
          invoice_item_code?: string | null
          invoice_number: string
          invoice_date: string
          item_code?: string | null
          name: string
          type: string
          unit_price?: number | null
          quantity?: number | null
          total?: number
          practitioner_id?: string | null
          practitioner?: string | null
          business?: string | null
          archived?: boolean
          archived_at?: string | null
          import_log_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          invoice_id?: string | null
          patient_id?: string
          invoice_item_code?: string | null
          invoice_number?: string
          invoice_date?: string
          item_code?: string | null
          name?: string
          type?: string
          unit_price?: number | null
          quantity?: number | null
          total?: number
          practitioner_id?: string | null
          practitioner?: string | null
          business?: string | null
          archived?: boolean
          archived_at?: string | null
          import_log_id?: string | null
          created_at?: string
        }
      }
      invoices: {
        Row: {
          id: string
          location_id: string
          patient_id: string
          appointment_id: string | null
          invoice_number: string
          amount: number
          issued_at: string
          import_log_id: string | null
          created_at: string
          business: string | null
          status: string | null
          archived: boolean
          archived_at: string | null
        }
        Insert: {
          id?: string
          location_id: string
          patient_id: string
          appointment_id?: string | null
          invoice_number: string
          amount?: number
          issued_at: string
          import_log_id?: string | null
          created_at?: string
          business?: string | null
          status?: string | null
          archived?: boolean
          archived_at?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          patient_id?: string
          appointment_id?: string | null
          invoice_number?: string
          amount?: number
          issued_at?: string
          import_log_id?: string | null
          created_at?: string
          business?: string | null
          status?: string | null
          archived?: boolean
          archived_at?: string | null
        }
      }
      locations: {
        Row: {
          id: string
          name: string
          address: string | null
          timezone: string
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          address?: string | null
          timezone?: string
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          address?: string | null
          timezone?: string
          status?: string
          created_at?: string
        }
      }
      monthly_targets: {
        Row: {
          id: string
          location_id: string
          target_month: string
          product_type: string
          service_category: string | null
          target_revenue: number | null
          target_sessions: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          location_id: string
          target_month: string
          product_type?: string
          service_category?: string | null
          target_revenue?: number | null
          target_sessions?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          target_month?: string
          product_type?: string
          service_category?: string | null
          target_revenue?: number | null
          target_sessions?: number | null
          created_at?: string
          updated_at?: string
        }
      }
      partner_mapping: {
        Row: {
          id: string
          location_id: string
          erp_partner_name: string
          partner_id: string
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          erp_partner_name: string
          partner_id: string
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          erp_partner_name?: string
          partner_id?: string
          created_at?: string
        }
      }
      partners: {
        Row: {
          id: string
          location_id: string
          company_name: string
          industry: string | null
          partner_type: string | null
          status: string
          address: string | null
          website: string | null
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
          commission_rate: number
          preferred_name: string | null
          referral_id: string | null
          partner_category: string | null
          partner_stage: string | null
          referred_name: string | null
        }
        Insert: {
          id?: string
          location_id: string
          company_name: string
          industry?: string | null
          partner_type?: string | null
          status?: string
          address?: string | null
          website?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          commission_rate?: number
          preferred_name?: string | null
          referral_id?: string | null
          partner_category?: string | null
          partner_stage?: string | null
          referred_name?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          company_name?: string
          industry?: string | null
          partner_type?: string | null
          status?: string
          address?: string | null
          website?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          commission_rate?: number
          preferred_name?: string | null
          referral_id?: string | null
          partner_category?: string | null
          partner_stage?: string | null
          referred_name?: string | null
        }
      }
      patients: {
        Row: {
          id: string
          location_id: string
          patient_code: string
          patient_no: string | null
          phone_number: string | null
          first_name: string
          last_name: string
          date_of_birth: string | null
          gender: string | null
          source_partner_id: string | null
          patient_acquired_at: string | null
          created_at: string
          referral_type: string | null
          referral_extra_information: string | null
          referring_doctor: string | null
          client_source_category: string | null
          client_source_label: string | null
          client_source_detail: string | null
          client_source_raw: string | null
          archived: boolean
          archived_at: string | null
        }
        Insert: {
          id?: string
          location_id: string
          patient_code: string
          patient_no?: string | null
          phone_number?: string | null
          first_name: string
          last_name: string
          date_of_birth?: string | null
          gender?: string | null
          source_partner_id?: string | null
          patient_acquired_at?: string | null
          created_at?: string
          referral_type?: string | null
          referral_extra_information?: string | null
          referring_doctor?: string | null
          client_source_category?: string | null
          client_source_label?: string | null
          client_source_detail?: string | null
          client_source_raw?: string | null
          archived?: boolean
          archived_at?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          patient_code?: string
          patient_no?: string | null
          phone_number?: string | null
          first_name?: string
          last_name?: string
          date_of_birth?: string | null
          gender?: string | null
          source_partner_id?: string | null
          patient_acquired_at?: string | null
          created_at?: string
          referral_type?: string | null
          referral_extra_information?: string | null
          referring_doctor?: string | null
          client_source_category?: string | null
          client_source_label?: string | null
          client_source_detail?: string | null
          client_source_raw?: string | null
          archived?: boolean
          archived_at?: string | null
        }
      }
      payments: {
        Row: {
          id: string
          location_id: string
          invoice_id: string
          amount_paid: number
          payment_method: string | null
          paid_at: string
          import_log_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          invoice_id: string
          amount_paid?: number
          payment_method?: string | null
          paid_at: string
          import_log_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          invoice_id?: string
          amount_paid?: number
          payment_method?: string | null
          paid_at?: string
          import_log_id?: string | null
          created_at?: string
        }
      }
      service_mapping: {
        Row: {
          id: string
          location_id: string
          erp_service_code: string
          service_id: string
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          erp_service_code: string
          service_id: string
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          erp_service_code?: string
          service_id?: string
          created_at?: string
        }
      }
      services: {
        Row: {
          id: string
          location_id: string
          service_code: string
          name: string
          category: string | null
          default_price: number
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          service_code: string
          name: string
          category?: string | null
          default_price?: number
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          service_code?: string
          name?: string
          category?: string | null
          default_price?: number
          created_at?: string
        }
      }
      staging_appointments: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          patient_code: string | null
          therapist_code: string | null
          service_code: string | null
          scheduled_at: string | null
          status: string | null
          revenue: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
          end_at: string | null
          patient_arrived: string | null
          did_not_arrive: string | null
          cancellation_time: string | null
          archived: string | null
          archived_at: string | null
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          patient_code?: string | null
          therapist_code?: string | null
          service_code?: string | null
          scheduled_at?: string | null
          status?: string | null
          revenue?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
          end_at?: string | null
          patient_arrived?: string | null
          did_not_arrive?: string | null
          cancellation_time?: string | null
          archived?: string | null
          archived_at?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          patient_code?: string | null
          therapist_code?: string | null
          service_code?: string | null
          scheduled_at?: string | null
          status?: string | null
          revenue?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
          end_at?: string | null
          patient_arrived?: string | null
          did_not_arrive?: string | null
          cancellation_time?: string | null
          archived?: string | null
          archived_at?: string | null
        }
      }
      staging_invoice_items: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          invoice_item_code: string | null
          invoice_number: string | null
          invoice_date: string | null
          patient_code: string | null
          item_code: string | null
          name: string | null
          type: string | null
          unit_price: string | null
          quantity: string | null
          total: string | null
          practitioner_id: string | null
          practitioner: string | null
          business: string | null
          archived: string | null
          archived_at: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          invoice_item_code?: string | null
          invoice_number?: string | null
          invoice_date?: string | null
          patient_code?: string | null
          item_code?: string | null
          name?: string | null
          type?: string | null
          unit_price?: string | null
          quantity?: string | null
          total?: string | null
          practitioner_id?: string | null
          practitioner?: string | null
          business?: string | null
          archived?: string | null
          archived_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          invoice_item_code?: string | null
          invoice_number?: string | null
          invoice_date?: string | null
          patient_code?: string | null
          item_code?: string | null
          name?: string | null
          type?: string | null
          unit_price?: string | null
          quantity?: string | null
          total?: string | null
          practitioner_id?: string | null
          practitioner?: string | null
          business?: string | null
          archived?: string | null
          archived_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
      }
      staging_invoices: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          patient_code: string | null
          invoice_number: string | null
          amount: string | null
          issued_at: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
          business: string | null
          status: string | null
          issue_time: string | null
          archived: string | null
          archived_at: string | null
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          patient_code?: string | null
          invoice_number?: string | null
          amount?: string | null
          issued_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
          business?: string | null
          status?: string | null
          issue_time?: string | null
          archived?: string | null
          archived_at?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          patient_code?: string | null
          invoice_number?: string | null
          amount?: string | null
          issued_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
          business?: string | null
          status?: string | null
          issue_time?: string | null
          archived?: string | null
          archived_at?: string | null
        }
      }
      staging_patients: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          patient_code: string | null
          patient_no: string | null
          phone_number: string | null
          first_name: string | null
          last_name: string | null
          date_of_birth: string | null
          gender: string | null
          source_partner_name: string | null
          patient_acquired_at: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
          referral_type: string | null
          referral_extra_information: string | null
          referring_doctor: string | null
          archived: string | null
          archived_at: string | null
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          patient_code?: string | null
          patient_no?: string | null
          phone_number?: string | null
          first_name?: string | null
          last_name?: string | null
          date_of_birth?: string | null
          gender?: string | null
          source_partner_name?: string | null
          patient_acquired_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
          referral_type?: string | null
          referral_extra_information?: string | null
          referring_doctor?: string | null
          archived?: string | null
          archived_at?: string | null
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          patient_code?: string | null
          patient_no?: string | null
          phone_number?: string | null
          first_name?: string | null
          last_name?: string | null
          date_of_birth?: string | null
          gender?: string | null
          source_partner_name?: string | null
          patient_acquired_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
          referral_type?: string | null
          referral_extra_information?: string | null
          referring_doctor?: string | null
          archived?: string | null
          archived_at?: string | null
        }
      }
      staging_payments: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          invoice_number: string | null
          amount_paid: string | null
          payment_method: string | null
          paid_at: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          invoice_number?: string | null
          amount_paid?: string | null
          payment_method?: string | null
          paid_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          invoice_number?: string | null
          amount_paid?: string | null
          payment_method?: string | null
          paid_at?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
      }
      staging_services: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          service_code: string | null
          name: string | null
          category: string | null
          default_price: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          service_code?: string | null
          name?: string | null
          category?: string | null
          default_price?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          service_code?: string | null
          name?: string | null
          category?: string | null
          default_price?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
      }
      staging_therapists: {
        Row: {
          id: string
          location_id: string
          import_log_id: string
          therapist_code: string | null
          full_name: string | null
          specialization: string | null
          status: string | null
          is_valid: boolean
          validation_errors: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          import_log_id: string
          therapist_code?: string | null
          full_name?: string | null
          specialization?: string | null
          status?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          import_log_id?: string
          therapist_code?: string | null
          full_name?: string | null
          specialization?: string | null
          status?: string | null
          is_valid?: boolean
          validation_errors?: Json | null
          created_at?: string
        }
      }
      therapist_mapping: {
        Row: {
          id: string
          location_id: string
          erp_therapist_code: string
          therapist_id: string
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          erp_therapist_code: string
          therapist_id: string
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          erp_therapist_code?: string
          therapist_id?: string
          created_at?: string
        }
      }
      therapists: {
        Row: {
          id: string
          location_id: string
          therapist_code: string
          full_name: string
          specialization: string | null
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          location_id: string
          therapist_code: string
          full_name: string
          specialization?: string | null
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          therapist_code?: string
          full_name?: string
          specialization?: string | null
          status?: string
          created_at?: string
        }
      }
      user_function_permissions: {
        Row: {
          user_id: string
          permission_key: Database['public']['Enums']['app_function_permission']
          granted_by: string | null
          created_at: string
        }
        Insert: {
          user_id: string
          permission_key: Database['public']['Enums']['app_function_permission']
          granted_by?: string | null
          created_at?: string
        }
        Update: {
          user_id?: string
          permission_key?: Database['public']['Enums']['app_function_permission']
          granted_by?: string | null
          created_at?: string
        }
      }
      user_profiles: {
        Row: {
          id: string
          location_id: string | null
          full_name: string
          role: Database['public']['Enums']['user_role']
          avatar_url: string | null
          created_at: string
        }
        Insert: {
          id?: string
          location_id?: string | null
          full_name: string
          role?: Database['public']['Enums']['user_role']
          avatar_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          location_id?: string | null
          full_name?: string
          role?: Database['public']['Enums']['user_role']
          avatar_url?: string | null
          created_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      activity_status: 'planned' | 'completed' | 'cancelled'
      activity_type: 'call' | 'meeting' | 'email' | 'task' | 'other'
      app_function_permission: 'analytics.overview.read' | 'analytics.daily.read' | 'analytics.therapists.read' | 'analytics.clients_profile.read' | 'analytics.insights.read' | 'clinics.read' | 'operations.daily.read' | 'operations.appointments.read' | 'operations.backlog.read' | 'operations.channeling.read' | 'documents.read' | 'documents.write' | 'crm.partners.read' | 'crm.partners.write' | 'crm.contacts.read' | 'crm.contacts.write' | 'crm.calendar.read' | 'crm.calendar.write' | 'crm.pipeline.read' | 'crm.pipeline.write' | 'crm.tasks.read' | 'crm.tasks.write' | 'crm.reports.read' | 'crm.referral_performance.read' | 'reports.read' | 'reports.om_commissions.read' | 'reports.partners_commissions.read' | 'reports.therapists_abr.read' | 'reports.pdf_export.read' | 'hr.employees.read' | 'hr.employees.write' | 'hr.abr.read' | 'hr.leave.read' | 'admin.users.read' | 'admin.users.write' | 'admin.import.read' | 'import.upload' | 'import.preview' | 'import.validate' | 'import.commit' | 'import.delete' | 'import.mapping.read' | 'import.mapping.write' | 'import.logs.read' | 'audit.logs.read'
      appointment_status: 'completed' | 'cancelled' | 'no_show'
      crm_task_priority: 'low' | 'medium' | 'high' | 'critical'
      crm_task_status: 'todo' | 'in_progress' | 'done' | 'archived'
      import_status: 'pending' | 'validated' | 'failed' | 'committed'
      opportunity_stage: 'prospect' | 'first_contact' | 'discussion' | 'agreement_pending' | 'active_referrer' | 'inactive'
      user_role: 'super_admin' | 'admin' | 'manager' | 'staff'
    }
  }
}
