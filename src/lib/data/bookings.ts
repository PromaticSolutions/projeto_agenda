import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  mockCreateBooking,
  mockGetBooking,
  mockGetBookingByToken,
  mockListBookings,
  mockPatchBooking,
  mockSearchBookings,
  mockUpdateBookingSchedule,
  mockUpdateBookingStatus,
} from "@/lib/mock/store";
import {
  bookingBusyIntervals,
  getAvailableSlots,
  isSlotStillAvailable,
  localDayRangeUtc,
  nextLocalDate,
  utcToLocalDate,
} from "@/lib/availability";
import { detachRemindersFromBooking } from "@/lib/data/outbox";
import { listPublicWorkingHours } from "@/lib/data/workingHours";
import { listPublicBlocksInRange } from "@/lib/data/blocks";
import { getPublicService } from "@/lib/data/services";
import { upsertClientFromBooking } from "@/lib/data/clients";
import type { Booking, BookingStatus } from "@/lib/types";

export async function listBookingsForDay(studioId: string, date: string): Promise<Booking[]> {
  const range = localDayRangeUtc(date);
  return listBookingsInRangeOwner(studioId, range.start.toISOString(), range.end.toISOString());
}

export async function listBookingsForMonth(
  studioId: string,
  year: number,
  month: number
): Promise<Booking[]> {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const rangeStart = localDayRangeUtc(from).start;
  const rangeEnd = localDayRangeUtc(to).end;
  return listBookingsInRangeOwner(studioId, rangeStart.toISOString(), rangeEnd.toISOString());
}

/**
 * Agendamentos do estúdio entre duas datas locais, INCLUSIVE nas duas pontas
 * — a fonte do módulo /app/bookings.
 *
 * Recebe datas de calendário ("YYYY-MM-DD") em vez de instantes porque o
 * filtro da tela é por dia; a conversão para o intervalo UTC correspondente
 * fica aqui, num lugar só, como em `listBookingsForDay`.
 */
export async function listBookingsForRange(
  studioId: string,
  fromDate: string,
  toDate: string
): Promise<Booking[]> {
  const start = localDayRangeUtc(fromDate).start;
  const end = localDayRangeUtc(toDate).end;
  return listBookingsInRangeOwner(studioId, start.toISOString(), end.toISOString());
}

async function listBookingsInRangeOwner(
  studioId: string,
  fromIso: string,
  toIso: string
): Promise<Booking[]> {
  if (!isSupabaseConfigured) {
    return mockListBookings(studioId, { from: fromIso, to: toIso });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("studio_id", studioId)
    .lt("start_at", toIso)
    .gt("end_at", fromIso)
    .order("start_at");
  if (error) throw error;
  return data;
}

/** Bookings que intersectam [from, to) — usado no cálculo de disponibilidade pública. */
export async function listPublicBookingsInRange(
  studioId: string,
  fromIso: string,
  toIso: string
): Promise<Booking[]> {
  if (!isSupabaseConfigured) {
    return mockListBookings(studioId, { from: fromIso, to: toIso });
  }

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("studio_id", studioId)
    .lt("start_at", toIso)
    .gt("end_at", fromIso);
  if (error) throw error;
  return data;
}

/** Histórico de agendamentos de um cliente — usado em /app/clients/[id]. */
export async function listBookingsForClient(studioId: string, clientId: string): Promise<Booking[]> {
  if (!isSupabaseConfigured) {
    return mockListBookings(studioId).filter((b) => b.client_id === clientId);
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("studio_id", studioId)
    .eq("client_id", clientId)
    .order("start_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function searchBookings(studioId: string, query: string): Promise<Booking[]> {
  if (!isSupabaseConfigured) return mockSearchBookings(studioId, query);

  const q = query.trim();
  const digits = q.replace(/\D/g, "");
  const supabase = await createServerSupabaseClient();
  let builder = supabase.from("bookings").select("*").eq("studio_id", studioId);
  if (digits.length > 0 && digits === q.replace(/[()\s-]/g, "")) {
    builder = builder.ilike("client_phone", `%${digits}%`);
  } else {
    builder = builder.ilike("client_name", `%${q}%`);
  }
  const { data, error } = await builder.order("start_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data;
}

export async function updateBookingStatus(id: string, status: BookingStatus): Promise<Booking> {
  if (!isSupabaseConfigured) return mockUpdateBookingStatus(id, status);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({ status })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/** Usado pelo dono (painel) para carregar um booking antes de editar. */
export async function getMyBooking(studioId: string, id: string): Promise<Booking | null> {
  if (!isSupabaseConfigured) {
    const booking = mockGetBooking(id);
    return booking && booking.studio_id === studioId ? booking : null;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", id)
    .eq("studio_id", studioId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export interface CreateBookingInput {
  studioId: string;
  serviceId: string;
  clientName: string;
  clientPhone: string;
  startAt: Date;
}

export type CreateBookingOutcome =
  | { ok: true; booking: Booking }
  | { ok: false; error: "conflict" | "service_not_found" };

/**
 * Único caminho de criação de booking do sistema (chamado pela API route).
 * Revalida a disponibilidade no servidor usando os MESMOS dados que geraram
 * a sugestão no cliente, e ainda depende da exclusion constraint do Postgres
 * como última linha de defesa contra corrida (ver RISKS.md).
 */
/**
 * Quantos agendamentos este estúdio recebeu pela página pública na janela
 * recente. Usado como teto anti-abuso em `/api/bookings`.
 *
 * `head: true` traz só a contagem — nenhum dado de cliente atravessa a rede
 * para decidir um número.
 */
export async function countRecentBookings(
  studioId: string,
  windowMinutes: number
): Promise<number> {
  if (!isSupabaseConfigured) return 0;

  const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
  const supabase = createServiceRoleSupabaseClient();
  const { count, error } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("studio_id", studioId)
    .gte("created_at", since);
  if (error) throw error;
  return count ?? 0;
}

export async function createBookingServerSide(
  input: CreateBookingInput
): Promise<CreateBookingOutcome> {
  const service = await getPublicService(input.studioId, input.serviceId);
  if (!service || !service.active) return { ok: false, error: "service_not_found" };

  const endAt = new Date(input.startAt.getTime() + service.duration_min * 60_000);
  const dateStr = utcToLocalDate(input.startAt);
  const from = localDayRangeUtc(dateStr).start;
  const to = localDayRangeUtc(nextLocalDate(dateStr)).end;

  const [workingHours, blocks, existingBookings] = await Promise.all([
    listPublicWorkingHours(input.studioId),
    listPublicBlocksInRange(input.studioId, from.toISOString(), to.toISOString()),
    listPublicBookingsInRange(input.studioId, from.toISOString(), to.toISOString()),
  ]);

  const stillAvailable = isSlotStillAvailable(
    { start: input.startAt, end: endAt },
    {
      date: dateStr,
      durationMin: service.duration_min,
      bufferMin: service.buffer_min,
      workingHours,
      blocks: blocks.map((b) => ({ start: new Date(b.start_at), end: new Date(b.end_at) })),
      bookings: bookingBusyIntervals(existingBookings),
      now: new Date(),
    }
  );
  if (!stillAvailable) return { ok: false, error: "conflict" };

  const client = await upsertClientFromBooking(input.studioId, input.clientName, input.clientPhone);

  if (!isSupabaseConfigured) {
    const result = mockCreateBooking({
      studio_id: input.studioId,
      service_id: input.serviceId,
      client_id: client.id,
      client_name: input.clientName,
      client_phone: input.clientPhone,
      start_at: input.startAt.toISOString(),
      end_at: endAt.toISOString(),
    });
    if (!result.ok) return { ok: false, error: "conflict" };
    return { ok: true, booking: result.booking };
  }

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      studio_id: input.studioId,
      service_id: input.serviceId,
      client_id: client.id,
      client_name: input.clientName,
      client_phone: input.clientPhone,
      start_at: input.startAt.toISOString(),
      end_at: endAt.toISOString(),
      status: "agendado",
    })
    .select("*")
    .single();

  if (error) {
    // 23P01 = exclusion_violation: outro request venceu a corrida entre a
    // revalidação acima e o INSERT. É o cinturão-e-suspensório da seção 8.
    if ((error as { code?: string }).code === "23P01") {
      return { ok: false, error: "conflict" };
    }
    throw error;
  }
  return { ok: true, booking: data };
}

export interface CreateOwnerBookingInput {
  studioId: string;
  serviceId: string;
  clientName: string;
  clientPhone: string;
  startAt: Date;
  durationMin: number;
  /**
   * Encaixe: aceita horário fora do expediente e por cima de bloqueios.
   * NUNCA aceita sobrepor outro agendamento ativo — isso continua barrado
   * aqui e, em última instância, pela exclusion constraint do Postgres.
   */
  allowOffGrid: boolean;
}

/**
 * Criação manual, feita pelo DONO dentro do painel (/app). Diferente do
 * caminho público, aqui a grade de horários é só o modo padrão: com
 * `allowOffGrid` o dono encaixa um cliente em qualquer horário, e a única
 * regra que permanece inegociável é não haver dois atendimentos ao mesmo
 * tempo no mesmo estúdio.
 *
 * O INSERT usa o client autenticado (não o service role), então a policy
 * "owner manages own bookings" ainda vale como checagem de tenant.
 */
export async function createOwnerBooking(
  input: CreateOwnerBookingInput
): Promise<CreateBookingOutcome> {
  const service = await getPublicService(input.studioId, input.serviceId);
  if (!service) return { ok: false, error: "service_not_found" };

  const endAt = new Date(input.startAt.getTime() + input.durationMin * 60_000);
  const dateStr = utcToLocalDate(input.startAt);
  const from = localDayRangeUtc(dateStr).start;
  const to = localDayRangeUtc(nextLocalDate(dateStr)).end;

  const [workingHours, blocks, existingBookings] = await Promise.all([
    listPublicWorkingHours(input.studioId),
    listPublicBlocksInRange(input.studioId, from.toISOString(), to.toISOString()),
    listPublicBookingsInRange(input.studioId, from.toISOString(), to.toISOString()),
  ]);

  if (input.allowOffGrid) {
    /* O encaixe ignora também o tempo de preparo: é a dona decidindo, de
       olho na própria sala, que dá para emendar. O que ele nunca aceita é
       dois atendimentos ao mesmo tempo — por isso a conta aqui é sem preparo,
       a mesma da exclusion constraint. */
    const overlaps = bookingBusyIntervals(
      existingBookings.map((b) => ({ ...b, buffer_min: 0 }))
    ).some((b) => input.startAt < b.end && b.start < endAt);
    if (overlaps) return { ok: false, error: "conflict" };
  } else {
    const stillAvailable = isSlotStillAvailable(
      { start: input.startAt, end: endAt },
      {
        date: dateStr,
        durationMin: input.durationMin,
        bufferMin: service.buffer_min,
        workingHours,
        blocks: blocks.map((b) => ({ start: new Date(b.start_at), end: new Date(b.end_at) })),
        bookings: bookingBusyIntervals(existingBookings),
        now: new Date(),
      }
    );
    if (!stillAvailable) return { ok: false, error: "conflict" };
  }

  // Mesmo vindo do painel, o agendamento precisa alimentar a ficha do cliente
  // — senão o histórico em /app/clients ficaria cego para tudo que o dono
  // marcou na mão.
  const client = await upsertClientFromBooking(input.studioId, input.clientName, input.clientPhone);

  if (!isSupabaseConfigured) {
    const result = mockCreateBooking({
      studio_id: input.studioId,
      service_id: input.serviceId,
      client_id: client.id,
      client_name: input.clientName,
      client_phone: input.clientPhone,
      start_at: input.startAt.toISOString(),
      end_at: endAt.toISOString(),
    });
    if (!result.ok) return { ok: false, error: "conflict" };
    return { ok: true, booking: result.booking };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      studio_id: input.studioId,
      service_id: input.serviceId,
      client_id: client.id,
      client_name: input.clientName,
      client_phone: input.clientPhone,
      start_at: input.startAt.toISOString(),
      end_at: endAt.toISOString(),
      status: "agendado",
    })
    .select("*")
    .single();

  if (error) {
    if ((error as { code?: string }).code === "23P01") {
      return { ok: false, error: "conflict" };
    }
    throw error;
  }
  return { ok: true, booking: data };
}

export interface UpdateBookingScheduleInput {
  studioId: string;
  bookingId: string;
  serviceId: string;
  startAt: Date;
  /**
   * Quem está remarcando. A cliente (pelo link ou pelo agente de IA) não tem
   * sessão, então a escrita vai pela service role nos dois casos — o que muda
   * é o registro em `client_action`, que a atendente vê no cartão.
   */
  by?: "estudio" | "cliente";
}

/**
 * Reagenda um booking existente (dono, painel). Mesma revalidação de
 * disponibilidade de `createBookingServerSide`, mas excluindo o próprio
 * booking da lista de conflitos — senão ele sempre colidiria consigo mesmo.
 * A exclusion constraint do Postgres já ignora a própria linha num UPDATE,
 * então nenhum tratamento extra é necessário na camada do banco.
 */
export async function updateBookingSchedule(
  input: UpdateBookingScheduleInput
): Promise<CreateBookingOutcome> {
  const service = await getPublicService(input.studioId, input.serviceId);
  if (!service || !service.active) return { ok: false, error: "service_not_found" };

  const endAt = new Date(input.startAt.getTime() + service.duration_min * 60_000);
  const dateStr = utcToLocalDate(input.startAt);
  const from = localDayRangeUtc(dateStr).start;
  const to = localDayRangeUtc(nextLocalDate(dateStr)).end;

  const [workingHours, blocks, existingBookings] = await Promise.all([
    listPublicWorkingHours(input.studioId),
    listPublicBlocksInRange(input.studioId, from.toISOString(), to.toISOString()),
    listPublicBookingsInRange(input.studioId, from.toISOString(), to.toISOString()),
  ]);

  const stillAvailable = isSlotStillAvailable(
    { start: input.startAt, end: endAt },
    {
      date: dateStr,
      durationMin: service.duration_min,
      bufferMin: service.buffer_min,
      workingHours,
      blocks: blocks.map((b) => ({ start: new Date(b.start_at), end: new Date(b.end_at) })),
      bookings: bookingBusyIntervals(existingBookings, input.bookingId),
      now: new Date(),
    }
  );
  if (!stillAvailable) return { ok: false, error: "conflict" };

  const clientAction =
    input.by === "cliente"
      ? { client_action: "remarcou" as const, client_action_at: new Date().toISOString() }
      : {};

  if (!isSupabaseConfigured) {
    const result = mockUpdateBookingSchedule(input.bookingId, {
      serviceId: input.serviceId,
      startAt: input.startAt.toISOString(),
      endAt: endAt.toISOString(),
    });
    if (!result.ok) return { ok: false, error: "conflict" };
    if (input.by === "cliente") {
      return { ok: true, booking: mockPatchBooking(input.bookingId, clientAction) };
    }
    return { ok: true, booking: result.booking };
  }

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({
      service_id: input.serviceId,
      start_at: input.startAt.toISOString(),
      end_at: endAt.toISOString(),
      ...clientAction,
    })
    .eq("id", input.bookingId)
    .eq("studio_id", input.studioId)
    .select("*")
    .single();

  if (error) {
    if ((error as { code?: string }).code === "23P01") {
      return { ok: false, error: "conflict" };
    }
    throw error;
  }

  // O lembrete do horário antigo não pode sair, e o do novo precisa poder
  // entrar — ver `detachRemindersFromBooking`.
  await detachRemindersFromBooking(input.bookingId);
  return { ok: true, booking: data };
}

/** Horários livres do estúdio do dono para um serviço/data — alimenta a grade do agendamento manual. */
export async function listOwnerAvailableSlots(
  studioId: string,
  serviceId: string,
  date: string
): Promise<{ start: string; end: string }[] | null> {
  const service = await getPublicService(studioId, serviceId);
  if (!service) return null;

  const range = localDayRangeUtc(date);
  const [workingHours, blocks, bookings] = await Promise.all([
    listPublicWorkingHours(studioId),
    listPublicBlocksInRange(studioId, range.start.toISOString(), range.end.toISOString()),
    listPublicBookingsInRange(studioId, range.start.toISOString(), range.end.toISOString()),
  ]);

  return getAvailableSlots({
    date,
    durationMin: service.duration_min,
    bufferMin: service.buffer_min,
    workingHours,
    blocks: blocks.map((b) => ({ start: new Date(b.start_at), end: new Date(b.end_at) })),
    bookings: bookingBusyIntervals(bookings),
    now: new Date(),
  }).map((slot) => ({ start: slot.start.toISOString(), end: slot.end.toISOString() }));
}

// ---------------------------------------------------------------------------
// A cliente mexe no próprio agendamento (link da confirmação / lembrete)
// ---------------------------------------------------------------------------

/**
 * O agendamento dono daquele token, ou null.
 *
 * Service role porque quem chega aqui é a cliente, sem sessão. O token é a
 * credencial (0029): a consulta é por igualdade exata nele, então um token
 * errado não acha nada — não existe "quase".
 */
export async function getBookingByManageToken(token: string): Promise<Booking | null> {
  // Formato de uuid antes de ir ao banco: um texto qualquer faria o Postgres
  // responder erro de sintaxe, e o erro viraria 500 em vez de "link inválido".
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return null;
  if (!isSupabaseConfigured) return mockGetBookingByToken(token);

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("manage_token", token)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Até quando a cliente pode mexer sozinha: até o horário começar.
 *
 * Sem antecedência mínima de propósito. Cancelar cinco minutos antes ainda é
 * melhor do que não aparecer — a atendente pelo menos fica sabendo, e o
 * horário sai da conta de faltas.
 */
export type ClientChangeBlock = "status" | "passado";

export function clientChangeBlockedBy(
  booking: Pick<Booking, "status" | "start_at">,
  now = new Date()
): ClientChangeBlock | null {
  if (booking.status !== "agendado") return "status";
  if (new Date(booking.start_at) <= now) return "passado";
  return null;
}

export type ClientCancelOutcome =
  | { ok: true; booking: Booking }
  | { ok: false; error: ClientChangeBlock };

/** A cliente desiste do horário. Libera a agenda na hora. */
export async function cancelBookingByClient(booking: Booking): Promise<ClientCancelOutcome> {
  const blocked = clientChangeBlockedBy(booking);
  if (blocked) return { ok: false, error: blocked };

  const patch = {
    status: "cancelado" as const,
    client_action: "cancelou" as const,
    client_action_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) return { ok: true, booking: mockPatchBooking(booking.id, patch) };

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .update(patch)
    .eq("id", booking.id)
    // Só cancela se ainda estiver como a cliente viu: se a atendente marcou
    // "em atendimento" nesse meio-tempo, o update não acha linha.
    .eq("status", "agendado")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ok: false, error: "status" };

  // O cron também cancela o lembrete de agendamento cancelado, mas só na
  // próxima rodada; aqui ele sai da fila já.
  await detachRemindersFromBooking(booking.id);
  return { ok: true, booking: data };
}

export type ClientRescheduleOutcome =
  | CreateBookingOutcome
  | { ok: false; error: ClientChangeBlock };

/** A cliente troca o horário do mesmo serviço. */
export async function rescheduleBookingByClient(
  booking: Booking,
  startAt: Date
): Promise<ClientRescheduleOutcome> {
  const blocked = clientChangeBlockedBy(booking);
  if (blocked) return { ok: false, error: blocked };

  return updateBookingSchedule({
    studioId: booking.studio_id,
    bookingId: booking.id,
    serviceId: booking.service_id,
    startAt,
    by: "cliente",
  });
}

/**
 * Agendamentos de VÁRIOS estúdios num intervalo — a leitura do planejador de
 * lembretes. Uma consulta só, em vez de uma por estúdio: os intervalos de
 * antecedência diferem entre salões, então o disparador busca a janela mais
 * larga de todas e recorta cada estúdio em memória.
 */
export async function listBookingsForStudiosInRange(
  studioIds: string[],
  fromIso: string,
  toIso: string
): Promise<Booking[]> {
  if (studioIds.length === 0) return [];
  const supabase = createServiceRoleSupabaseClient();

  /* Paginado, e não um `select` solto: o PostgREST corta em 1000 linhas sem
     avisar, e aqui o corte não apareceria como página faltando — apareceria
     como lembrete que ninguém planejou. A janela é a maior antecedência
     configurada entre TODOS os estúdios, então cresce com a base.

     O desempate por `id` é o que torna a paginação estável: dois agendamentos
     no mesmo instante podem trocar de ordem entre uma página e outra, e a
     linha que troca some do resultado. */
  return fetchAllPages<Booking>((from, to) =>
    supabase
      .from("bookings")
      .select("*")
      .in("studio_id", studioIds)
      .gte("start_at", fromIso)
      .lte("start_at", toIso)
      .order("start_at")
      .order("id")
      .range(from, to)
  );
}
