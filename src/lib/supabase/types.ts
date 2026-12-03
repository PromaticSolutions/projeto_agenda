/**
 * Tipos do schema Supabase, escritos à mão a partir de
 * supabase/migrations/0001_init.sql (não há projeto Supabase vivo ainda
 * para gerar via `supabase gen types`). Quando plugar as chaves reais, rode:
 *   npx supabase gen types typescript --project-id <id> > src/lib/supabase/types.ts
 * e reconcilie manualmente com os campos usados no app.
 *
 * `Relationships: []` e `Views/Functions: {}` são exigidos pelo
 * GenericSchema do @supabase/supabase-js (>=2.110) para o client tipado
 * funcionar — sem eles toda query resolve para `never`.
 */

export type BookingStatus =
  | "agendado"
  | "em_atendimento"
  | "finalizado"
  | "cancelado"
  /** 0029 — a cliente não veio. Ocupa o horário, mas não conta como visita. */
  | "faltou";

/** Gesto da cliente pelo link de cancelar/remarcar — 0029. */
export type BookingClientAction = "cancelou" | "remarcou";

/** enums da fila de mensagens — 0010_message_outbox.sql */
export type MessageOutboxKind =
  | "lembrete"
  | "novo_agendamento"
  /** 0012 — mensagem disparada à mão pelo dono em /app/whatsapp. */
  | "manual"
  /** 0013 — aviso de lead da pesquisa da landing, para o dono da plataforma. */
  | "lead"
  /** 0031 — mensagem de uma campanha do salão. */
  | "campanha";

/** 0031 — quem a campanha alcança. */
export type CampaignAudience = "todas" | "selecionadas" | "sumidas";

export type MessageOutboxStatus =
  | "pendente"
  | "enviando"
  | "enviado"
  | "falhou"
  | "cancelado";

/** 0026 — agente de IA. */
export type AgentProvider = "gemini" | "groq" | "openrouter" | "openai" | "anthropic" | "custom";
export type TranscriptionProvider = "desligado" | "groq" | "openai" | "custom";
export type AgentTone = "acolhedor" | "profissional" | "descontraido";
/** 0028 — chamados de suporte. */
export type SupportTicketStatus = "aberto" | "em_andamento" | "resolvido";
export type SupportTicketCategory = "problema" | "duvida" | "financeiro" | "sugestao";
export type SupportAuthor = "cliente" | "suporte";
/** 0027 — um modelo lido do provedor. `kind` separa conversa de transcrição. */
export interface IntegrationModel {
  id: string;
  name: string;
  kind: "chat" | "audio" | "other";
  free: boolean;
  /** 0030 — US$ por token de entrada/saída, quando o provedor informa (OpenRouter). */
  promptUsd?: number | null;
  completionUsd?: number | null;
  /** 0030 — tamanho máximo da conversa, em tokens. */
  contextLength?: number | null;
}
export type AgentRunStatus = "respondeu" | "pausado" | "humano" | "limite" | "erro" | "simulacao";

/** enum `lead_interest` — 0013_market_research_leads.sql */
export type LeadInterest = "sim" | "talvez" | "saber_mais" | "nao";

/** enums `data_request_*` — 0016_data_subject_requests.sql */
export type DataRequestKind = "acesso" | "correcao" | "exclusao" | "oposicao";

export type DataRequestStatus = "aberta" | "em_andamento" | "concluida" | "recusada";

/** enum `whatsapp_connection_status` — 0009_whatsapp_connections.sql */
export type WhatsAppConnectionStatus =
  | "desconectado"
  | "conectando"
  | "conectado"
  | "erro";

/** enums `whatsapp_message_*` — 0019_whatsapp_messages.sql */
export type WhatsAppMessageDirection = "recebida" | "enviada";

export type WhatsAppMessageType =
  | "texto"
  | "imagem"
  | "video"
  | "audio"
  | "documento"
  | "figurinha"
  | "localizacao"
  | "contato"
  | "outro";

/** enums de cobrança — 0011_billing.sql */
export type PlanInterval = "mensal" | "anual";

export type SubscriptionStatus =
  | "trial"
  | "ativa"
  | "inadimplente"
  | "pausada"
  | "cancelada";

export type InvoiceStatus =
  | "aberta"
  | "paga"
  | "vencida"
  | "cancelada"
  | "reembolsada";

export type PaymentMethod = "pix" | "cartao_credito" | "boleto";

export type PaymentStatus =
  | "pendente"
  | "aprovado"
  | "recusado"
  | "estornado"
  | "expirado";

/** Gateways previstos. `manual` = baixa dada à mão pelo admin (TED, cortesia). */
export type BillingGateway =
  | "abacatepay"
  | "mercadopago"
  | "asaas"
  | "stripe"
  | "pagarme"
  | "manual";

export interface Database {
  public: {
    Tables: {
      studios: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          slug: string;
          whatsapp: string;
          brand_color: string;
          logo_url: string | null;
          /** 0006_studio_profile.sql */
          banner_url: string | null;
          owner_name: string | null;
          /** Somente dígitos. Dado pessoal — ver comentário na migração 0006. */
          owner_cpf: string | null;
          /** `date` do Postgres chega como "YYYY-MM-DD". */
          owner_birth_date: string | null;
          acquired_at: string | null;
          /**
           * 0024_salons.sql — salão da atendente. NULL é estado final válido:
           * profissional autônoma, que é como o sistema nasceu e continua
           * funcionando.
           */
          salon_id: string | null;
          /** 0024 — não-nulo tira a página pública do ar. Não afeta o login. */
          deactivated_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          slug: string;
          whatsapp: string;
          brand_color?: string;
          logo_url?: string | null;
          banner_url?: string | null;
          owner_name?: string | null;
          owner_cpf?: string | null;
          owner_birth_date?: string | null;
          acquired_at?: string | null;
          salon_id?: string | null;
          deactivated_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["studios"]["Insert"]>;
        Relationships: [];
      };
      services: {
        Row: {
          id: string;
          studio_id: string;
          name: string;
          price_cents: number;
          duration_min: number;
          color: string;
          active: boolean;
          /** 0005_services_notes_archive.sql — observações internas, opcional. */
          notes: string | null;
          /** Não-nulo = serviço arquivado (tinha bookings e não pode ser apagado). */
          archived_at: string | null;
          created_at: string;
          /** 0029 — minutos de preparo depois do atendimento (0 a 120). */
          buffer_min: number;
        };
        Insert: {
          id?: string;
          studio_id: string;
          name: string;
          price_cents: number;
          duration_min: number;
          color?: string;
          active?: boolean;
          notes?: string | null;
          archived_at?: string | null;
          created_at?: string;
          buffer_min?: number;
        };
        Update: Partial<Database["public"]["Tables"]["services"]["Insert"]>;
        Relationships: [];
      };
      /** 0020_service_attachments.sql — fotos e anexos internos do serviço. */
      service_attachments: {
        Row: {
          id: string;
          studio_id: string;
          service_id: string;
          /** Caminho no bucket privado `service-attachments`, prefixado por `<studio_id>/`. */
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          /** 0032 — a dona marcou para aparecer na página pública. */
          show_public: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          service_id: string;
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          show_public?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["service_attachments"]["Insert"]>;
        Relationships: [];
      };
      working_hours: {
        Row: {
          id: string;
          studio_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["working_hours"]["Insert"]
        >;
        Relationships: [];
      };
      blocks: {
        Row: {
          id: string;
          studio_id: string;
          start_at: string;
          end_at: string;
          reason: string | null;
        };
        Insert: {
          id?: string;
          studio_id: string;
          start_at: string;
          end_at: string;
          reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["blocks"]["Insert"]>;
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          studio_id: string;
          service_id: string;
          client_id: string | null;
          client_name: string;
          client_phone: string;
          start_at: string;
          end_at: string;
          status: BookingStatus;
          created_at: string;
          /** 0029 — preço do serviço no momento do agendamento (gatilho no banco). */
          price_cents: number;
          /** 0029 — tempo de preparo depois do atendimento, fotografado do serviço. */
          buffer_min: number;
          /** 0029 — credencial do link de cancelar/remarcar da cliente. */
          manage_token: string;
          client_action: BookingClientAction | null;
          client_action_at: string | null;
        };
        Insert: {
          id?: string;
          studio_id: string;
          service_id: string;
          client_id?: string | null;
          client_name: string;
          client_phone: string;
          start_at: string;
          end_at: string;
          status?: BookingStatus;
          created_at?: string;
          price_cents?: number;
          buffer_min?: number;
          manage_token?: string;
          client_action?: BookingClientAction | null;
          client_action_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["bookings"]["Insert"]>;
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          studio_id: string;
          name: string;
          phone: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          name: string;
          phone: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["clients"]["Insert"]>;
        Relationships: [];
      };
      /** 0008_reminder_settings.sql — 1 linha por estúdio (studio_id é a PK). */
      reminder_settings: {
        Row: {
          studio_id: string;
          enabled: boolean;
          lead_time_minutes: number;
          message_template: string;
          include_link: boolean;
          link_url: string | null;
          updated_at: string;
        };
        Insert: {
          studio_id: string;
          enabled?: boolean;
          lead_time_minutes?: number;
          message_template?: string;
          include_link?: boolean;
          link_url?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["reminder_settings"]["Insert"]>;
        Relationships: [];
      };
      /** 0009_whatsapp_connections.sql — estrutura sem integração ativa. */
      whatsapp_connections: {
        Row: {
          studio_id: string;
          status: WhatsAppConnectionStatus;
          instance_name: string | null;
          connected_phone: string | null;
          last_error: string | null;
          last_connected_at: string | null;
          updated_at: string;
        };
        Insert: {
          studio_id: string;
          status?: WhatsAppConnectionStatus;
          instance_name?: string | null;
          connected_phone?: string | null;
          last_error?: string | null;
          last_connected_at?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_connections"]["Insert"]>;
        Relationships: [];
      };
      /** 0010_message_outbox.sql — fila de envio de WhatsApp. */
      message_outbox: {
        Row: {
          id: string;
          /** Nulo = mensagem da plataforma (0017). */
          studio_id: string | null;
          booking_id: string | null;
          /** 0031 — a campanha que gerou a mensagem. */
          campaign_id: string | null;
          kind: MessageOutboxKind;
          to_phone: string;
          body: string;
          scheduled_for: string;
          status: MessageOutboxStatus;
          attempts: number;
          last_error: string | null;
          provider_message_id: string | null;
          sent_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          studio_id?: string | null;
          booking_id?: string | null;
          campaign_id?: string | null;
          kind: MessageOutboxKind;
          to_phone: string;
          body: string;
          scheduled_for: string;
          status?: MessageOutboxStatus;
          attempts?: number;
          last_error?: string | null;
          provider_message_id?: string | null;
          sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["message_outbox"]["Insert"]>;
        Relationships: [];
      };
      /** 0017_platform_whatsapp.sql — linha única: o remetente da plataforma. */
      platform_whatsapp: {
        Row: {
          id: boolean;
          status: WhatsAppConnectionStatus;
          instance_name: string | null;
          connected_phone: string | null;
          /** Destino do aviso de lead. Nulo = ninguém é avisado. */
          notify_phone: string | null;
          last_error: string | null;
          last_connected_at: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          status?: WhatsAppConnectionStatus;
          instance_name?: string | null;
          connected_phone?: string | null;
          notify_phone?: string | null;
          last_error?: string | null;
          last_connected_at?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["platform_whatsapp"]["Insert"]>;
        Relationships: [];
      };
      /** 0019_whatsapp_messages.sql — conversas com clientes cadastradas. */
      whatsapp_messages: {
        Row: {
          id: string;
          studio_id: string;
          /** 0021 — nulo quando o número não é de uma cliente cadastrada. */
          client_id: string | null;
          /** 0021 — JID do WhatsApp: `<numero>@s.whatsapp.net` ou `<id>@g.us`. */
          chat_id: string;
          /** Só dígitos; nulo em grupo. */
          chat_phone: string | null;
          /** pushName do contato ou assunto do grupo, quando o evento traz. */
          chat_name: string | null;
          /** Em grupo, quem falou. */
          sender_name: string | null;
          is_group: boolean;
          direction: WhatsAppMessageDirection;
          message_type: WhatsAppMessageType;
          /** Texto, legenda ou nome do arquivo. Nulo para mídia sem legenda. */
          body: string | null;
          /** `key.id` do WhatsApp — único por estúdio. */
          provider_message_id: string;
          sent_at: string;
          read_at: string | null;
          created_at: string;
          /** 0022 — objeto no bucket conversation-media; nulo = não guardado. */
          media_path: string | null;
          media_mime: string | null;
          /** 0022 — nulo = não tentado; "salva"; "indisponivel". */
          media_status: "salva" | "indisponivel" | null;
          /** 0026 — quem mandou a resposta; nulo = recebida ou digitada no celular. */
          sent_by: "agente" | "painel" | null;
          /** 0026 — texto do áudio transcrito para o agente. */
          transcript: string | null;
        };
        Insert: {
          id?: string;
          studio_id: string;
          client_id?: string | null;
          chat_id: string;
          chat_phone?: string | null;
          chat_name?: string | null;
          sender_name?: string | null;
          is_group?: boolean;
          direction: WhatsAppMessageDirection;
          message_type?: WhatsAppMessageType;
          body?: string | null;
          provider_message_id: string;
          sent_at: string;
          read_at?: string | null;
          created_at?: string;
          media_path?: string | null;
          media_mime?: string | null;
          media_status?: "salva" | "indisponivel" | null;
          sent_by?: "agente" | "painel" | null;
          transcript?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_messages"]["Insert"]>;
        Relationships: [];
      };
      /** 0016_data_subject_requests.sql — canal do art. 18 da LGPD. */
      data_subject_requests: {
        Row: {
          id: string;
          studio_id: string;
          kind: DataRequestKind;
          client_name: string;
          client_phone: string;
          message: string | null;
          status: DataRequestStatus;
          resolution_note: string | null;
          resolved_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          kind: DataRequestKind;
          client_name: string;
          client_phone: string;
          message?: string | null;
          status?: DataRequestStatus;
          resolution_note?: string | null;
          resolved_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["data_subject_requests"]["Insert"]>;
        Relationships: [];
      };
      /** 0015_consents.sql — prova datada de consentimento do titular (LGPD). */
      consents: {
        Row: {
          id: string;
          studio_id: string;
          /** Nulos quando a linha de origem foi excluída: apagar um
           *  agendamento não pode apagar a prova de que houve consentimento. */
          booking_id: string | null;
          client_id: string | null;
          /** Desnormalizado e obrigatório — é por ele que se acha o registro
           *  depois que `clients` já não tem a linha. */
          client_phone: string;
          /** Bate com POLICY_VERSION em `lib/consent.ts`. */
          policy_version: string;
          consented_at: string;
          ip_address: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          booking_id?: string | null;
          client_id?: string | null;
          client_phone: string;
          policy_version: string;
          consented_at?: string;
          ip_address?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["consents"]["Insert"]>;
        Relationships: [];
      };
      /** 0013_market_research_leads.sql — pesquisa de mercado da landing. */
      market_research_leads: {
        Row: {
          id: string;
          name: string;
          phone: string;
          instagram: string | null;
          business_name: string | null;
          email: string | null;
          profession: string;
          /** 0014 — opcionais: coletados depois do envio, sem travar o funil. */
          team_size: string | null;
          agenda_tools: string[];
          pain_points: string[];
          weekly_volume: string | null;
          whatsapp_reliance: string | null;
          improvement_wish: string | null;
          interest: LeadInterest | null;
          hours_lost_band: string | null;
          contact_allowed: boolean;
          privacy_accepted_at: string | null;
          source: string;
          utm: Record<string, string> | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          phone: string;
          instagram?: string | null;
          business_name?: string | null;
          email?: string | null;
          profession: string;
          team_size?: string | null;
          agenda_tools?: string[];
          pain_points?: string[];
          weekly_volume?: string | null;
          whatsapp_reliance?: string | null;
          improvement_wish?: string | null;
          interest?: LeadInterest | null;
          hours_lost_band?: string | null;
          contact_allowed?: boolean;
          privacy_accepted_at?: string | null;
          source?: string;
          utm?: Record<string, string> | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["market_research_leads"]["Insert"]>;
        Relationships: [];
      };
      /** 0011_billing.sql — catálogo comercial da plataforma. */
      plans: {
        Row: {
          id: string;
          code: string;
          name: string;
          tagline: string | null;
          price_cents: number;
          billing_interval: PlanInterval;
          trial_days: number;
          /** Nulo = ilimitado. */
          max_bookings_per_month: number | null;
          max_services: number | null;
          includes_whatsapp: boolean;
          active: boolean;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          tagline?: string | null;
          price_cents: number;
          billing_interval?: PlanInterval;
          trial_days?: number;
          max_bookings_per_month?: number | null;
          max_services?: number | null;
          includes_whatsapp?: boolean;
          active?: boolean;
          sort_order?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["plans"]["Insert"]>;
        Relationships: [];
      };
      /** 0011_billing.sql — contrato estúdio ↔ plataforma. */
      subscriptions: {
        Row: {
          id: string;
          studio_id: string;
          plan_id: string;
          status: SubscriptionStatus;
          /** Valor travado na contratação, em centavos. */
          amount_cents: number;
          started_at: string;
          trial_ends_at: string | null;
          current_period_start: string;
          current_period_end: string;
          cancel_at_period_end: boolean;
          canceled_at: string | null;
          cancel_reason: string | null;
          gateway: BillingGateway | null;
          gateway_customer_id: string | null;
          gateway_subscription_id: string | null;
          default_payment_method: PaymentMethod | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          plan_id: string;
          status?: SubscriptionStatus;
          amount_cents: number;
          started_at?: string;
          trial_ends_at?: string | null;
          current_period_start?: string;
          current_period_end?: string;
          cancel_at_period_end?: boolean;
          canceled_at?: string | null;
          cancel_reason?: string | null;
          gateway?: BillingGateway | null;
          gateway_customer_id?: string | null;
          gateway_subscription_id?: string | null;
          default_payment_method?: PaymentMethod | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["subscriptions"]["Insert"]>;
        Relationships: [];
      };
      /** 0011_billing.sql — o que foi cobrado do estúdio. */
      invoices: {
        Row: {
          id: string;
          studio_id: string;
          subscription_id: string | null;
          /** Sequência humana ("#1043"), gerada pelo banco. */
          seq: number;
          amount_cents: number;
          discount_cents: number;
          /** Coluna gerada (amount - discount) — só leitura. */
          total_cents: number;
          status: InvoiceStatus;
          description: string | null;
          period_start: string | null;
          period_end: string | null;
          due_date: string;
          issued_at: string;
          paid_at: string | null;
          canceled_at: string | null;
          gateway: string | null;
          gateway_invoice_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          subscription_id?: string | null;
          amount_cents: number;
          discount_cents?: number;
          status?: InvoiceStatus;
          description?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          due_date: string;
          issued_at?: string;
          paid_at?: string | null;
          canceled_at?: string | null;
          gateway?: string | null;
          gateway_invoice_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["invoices"]["Insert"]>;
        Relationships: [];
      };
      /** 0011_billing.sql — tentativas de pagar uma fatura. */
      payments: {
        Row: {
          id: string;
          invoice_id: string;
          studio_id: string;
          amount_cents: number;
          fee_cents: number;
          refunded_cents: number;
          method: PaymentMethod;
          status: PaymentStatus;
          installments: number;
          card_brand: string | null;
          /** Só os 4 últimos — ver cabeçalho da 0011. */
          card_last4: string | null;
          pix_expires_at: string | null;
          paid_at: string | null;
          failure_code: string | null;
          failure_reason: string | null;
          gateway: string | null;
          gateway_payment_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          invoice_id: string;
          studio_id: string;
          amount_cents: number;
          fee_cents?: number;
          refunded_cents?: number;
          method: PaymentMethod;
          status?: PaymentStatus;
          installments?: number;
          card_brand?: string | null;
          card_last4?: string | null;
          pix_expires_at?: string | null;
          paid_at?: string | null;
          failure_code?: string | null;
          failure_reason?: string | null;
          gateway?: string | null;
          gateway_payment_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["payments"]["Insert"]>;
        Relationships: [];
      };
      /** 0011_billing.sql — log cru de webhook do gateway. */
      billing_events: {
        Row: {
          id: string;
          gateway: string;
          event_type: string;
          external_event_id: string | null;
          studio_id: string | null;
          invoice_id: string | null;
          payment_id: string | null;
          payload: Record<string, unknown>;
          processed_at: string | null;
          process_error: string | null;
          received_at: string;
        };
        Insert: {
          id?: string;
          gateway: string;
          event_type: string;
          external_event_id?: string | null;
          studio_id?: string | null;
          invoice_id?: string | null;
          payment_id?: string | null;
          payload?: Record<string, unknown>;
          processed_at?: string | null;
          process_error?: string | null;
          received_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["billing_events"]["Insert"]>;
        Relationships: [];
      };
      /** 0026 — agente de IA do WhatsApp, por estúdio. Só service_role. */
      studio_agents: {
        Row: {
          studio_id: string;
          enabled: boolean;
          provider: AgentProvider;
          base_url: string | null;
          model: string | null;
          api_key_encrypted: string | null;
          api_key_last4: string | null;
          transcription_provider: TranscriptionProvider;
          transcription_base_url: string | null;
          transcription_model: string | null;
          transcription_key_encrypted: string | null;
          transcription_key_last4: string | null;
          assistant_name: string | null;
          tone: AgentTone;
          instructions: string | null;
          can_book: boolean;
          handoff_hours: number;
          max_replies_per_day: number;
          /** 0027 */
          integration_id: string | null;
          transcription_integration_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          studio_id: string;
          enabled?: boolean;
          provider?: AgentProvider;
          base_url?: string | null;
          model?: string | null;
          api_key_encrypted?: string | null;
          api_key_last4?: string | null;
          transcription_provider?: TranscriptionProvider;
          transcription_base_url?: string | null;
          transcription_model?: string | null;
          transcription_key_encrypted?: string | null;
          transcription_key_last4?: string | null;
          assistant_name?: string | null;
          tone?: AgentTone;
          instructions?: string | null;
          can_book?: boolean;
          handoff_hours?: number;
          max_replies_per_day?: number;
          integration_id?: string | null;
          transcription_integration_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["studio_agents"]["Insert"]>;
        Relationships: [];
      };
      /** 0027 — chaves de API de IA, com os modelos de cada uma. */
      ai_integrations: {
        Row: {
          id: string;
          name: string;
          provider: AgentProvider;
          base_url: string | null;
          api_key_encrypted: string;
          api_key_last4: string;
          models: IntegrationModel[];
          models_updated_at: string | null;
          last_error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          provider: AgentProvider;
          base_url?: string | null;
          api_key_encrypted: string;
          api_key_last4: string;
          models?: IntegrationModel[];
          models_updated_at?: string | null;
          last_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["ai_integrations"]["Insert"]>;
        Relationships: [];
      };
      /** 0026 — pausa do agente por conversa. */
      agent_chat_state: {
        Row: {
          studio_id: string;
          chat_id: string;
          paused_until: string | null;
          paused_reason: string | null;
          updated_at: string;
        };
        Insert: {
          studio_id: string;
          chat_id: string;
          paused_until?: string | null;
          paused_reason?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["agent_chat_state"]["Insert"]>;
        Relationships: [];
      };
      /** 0026 — registro de cada ação do agente. */
      agent_runs: {
        Row: {
          id: string;
          studio_id: string;
          chat_id: string;
          status: AgentRunStatus;
          detail: string | null;
          reply: string | null;
          tools_used: string[];
          input_tokens: number | null;
          output_tokens: number | null;
          duration_ms: number | null;
          /** 0030 — o modelo que respondeu e quanto custou. */
          model: string | null;
          cost_usd: number | null;
          cost_estimated: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          chat_id: string;
          status: AgentRunStatus;
          detail?: string | null;
          reply?: string | null;
          tools_used?: string[];
          input_tokens?: number | null;
          output_tokens?: number | null;
          duration_ms?: number | null;
          model?: string | null;
          cost_usd?: number | null;
          cost_estimated?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["agent_runs"]["Insert"]>;
        Relationships: [];
      };
      /** 0031 — campanha de WhatsApp do salão. */
      campaigns: {
        Row: {
          id: string;
          studio_id: string;
          name: string;
          message: string;
          image_url: string | null;
          audience: CampaignAudience;
          audience_days: number | null;
          recipients: number;
          canceled_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          name: string;
          message: string;
          image_url?: string | null;
          audience: CampaignAudience;
          audience_days?: number | null;
          recipients?: number;
          canceled_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["campaigns"]["Insert"]>;
        Relationships: [];
      };
      /** 0030 — linha única: a IA padrão do sistema e a cotação do dólar. */
      platform_ai_settings: {
        Row: {
          id: boolean;
          integration_id: string | null;
          model: string | null;
          usd_brl: number;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          integration_id?: string | null;
          model?: string | null;
          usd_brl?: number;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["platform_ai_settings"]["Insert"]>;
        Relationships: [];
      };
      /** 0028 — chamado de suporte aberto pelo dono do estúdio. */
      support_tickets: {
        Row: {
          id: string;
          number: number;
          studio_id: string;
          opened_by: string | null;
          subject: string;
          category: SupportTicketCategory;
          status: SupportTicketStatus;
          last_message_at: string;
          last_message_by: SupportAuthor;
          client_seen_at: string | null;
          support_seen_at: string | null;
          resolved_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          studio_id: string;
          opened_by?: string | null;
          subject: string;
          category?: SupportTicketCategory;
          status?: SupportTicketStatus;
          last_message_at?: string;
          last_message_by?: SupportAuthor;
          client_seen_at?: string | null;
          support_seen_at?: string | null;
          resolved_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["support_tickets"]["Insert"]>;
        Relationships: [];
      };
      /** 0028 — cada mensagem de um chamado. */
      support_ticket_messages: {
        Row: {
          id: string;
          ticket_id: string;
          studio_id: string;
          author: SupportAuthor;
          author_id: string | null;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          studio_id: string;
          author: SupportAuthor;
          author_id?: string | null;
          body: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["support_ticket_messages"]["Insert"]>;
        Relationships: [];
      };
      platform_admins: {
        Row: {
          user_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["platform_admins"]["Insert"]>;
        Relationships: [];
      };
      /** 0024_salons.sql — o salão que agrupa atendentes. */
      salons: {
        Row: {
          id: string;
          name: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["salons"]["Insert"]>;
        Relationships: [];
      };
      /**
       * 0024_salons.sql — quem gerencia qual salão. Fechada para o browser,
       * como `platform_admins`: só o servidor lê, com a service_role key.
       */
      salon_managers: {
        Row: {
          user_id: string;
          salon_id: string;
          name: string | null;
          email: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          salon_id: string;
          name?: string | null;
          email?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["salon_managers"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: {
      /** 0019 — última mensagem e não lidas por cliente (security_invoker). */
      whatsapp_conversations: {
        Row: {
          studio_id: string;
          /** JID que identifica a conversa — é o id na URL de /app/conversations. */
          chat_id: string;
          chat_phone: string | null;
          is_group: boolean;
          /** Preenchido quando o telefone bate com uma cliente do estúdio. */
          client_id: string | null;
          /** Nome do cadastro, ou o do WhatsApp, ou o próprio número. */
          display_name: string;
          last_body: string | null;
          last_type: WhatsAppMessageType;
          last_direction: WhatsAppMessageDirection;
          last_at: string;
          unread_count: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      /** 0010_message_outbox.sql — reivindicação atômica do lote a enviar. */
      claim_pending_messages: {
        Args: { p_limit: number };
        Returns: Database["public"]["Tables"]["message_outbox"]["Row"][];
      };
      /** 0024_salons.sql — salão da gerente autenticada. Sem parâmetro. */
      my_salon_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      /** 0024_salons.sql — estúdios do salão da gerente autenticada. */
      salon_studio_ids: {
        Args: Record<string, never>;
        Returns: string[];
      };
    };
  };
}
