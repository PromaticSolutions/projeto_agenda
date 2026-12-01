"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, MessageCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDurationMin, formatTimeLocal } from "@/lib/format";
import { utcToLocalDate } from "@/lib/availability";
import { formatLongDate } from "@/lib/public-booking";
import {
  BRAND_BUTTON,
  DateStrip,
  OUTLINE_BUTTON,
  SlotGroups,
  SlotsSkeleton,
  todayLocal,
  type DayAvailability,
  type Slot,
} from "@/components/public/booking-flow";
import type { ClientChangeBlock } from "@/lib/data/bookings";
import type { BookingStatus } from "@/lib/types";

/** Mesma faixa da página de agendamento. */
const WINDOW_DAYS = 21;

type View = "resumo" | "remarcar" | "cancelar" | "cancelado" | "remarcado";

function whenLabel(iso: string): string {
  const start = new Date(iso);
  return `${formatLongDate(utcToLocalDate(start))} às ${formatTimeLocal(start)}`;
}

/**
 * O que a cliente faz com o horário dela. Tudo numa tela só, em passos: ver,
 * escolher outro horário OU confirmar o cancelamento, e o resultado.
 *
 * O cancelamento pede confirmação dentro da própria página, e não num
 * `confirm()` do navegador: no celular aquela caixa parece golpe, e é no
 * celular que este link é aberto.
 */
export function ManageBooking({
  token,
  studio,
  service,
  booking,
  blockedBy,
  canReschedule,
}: {
  token: string;
  studio: { slug: string; name: string; whatsapp: string };
  service: { id: string; name: string; durationMin: number } | null;
  booking: { status: BookingStatus; start: string; end: string; clientName: string };
  blockedBy: ClientChangeBlock | null;
  canReschedule: boolean;
}) {
  const [view, setView] = useState<View>(booking.status === "cancelado" ? "cancelado" : "resumo");
  const [start, setStart] = useState(booking.start);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [days, setDays] = useState<DayAvailability[]>([]);
  const [loadingDays, setLoadingDays] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const requestId = useRef(0);

  const whatsappUrl = `https://wa.me/${studio.whatsapp}`;
  const selectedDay = days.find((d) => d.date === selectedDate) ?? null;

  async function openReschedule() {
    if (!service) return;
    setView("remarcar");
    setError(null);
    setSelectedSlot(null);
    const id = ++requestId.current;
    setLoadingDays(true);
    try {
      const params = new URLSearchParams({
        slug: studio.slug,
        serviceId: service.id,
        date: todayLocal(),
        days: String(WINDOW_DAYS),
        token,
      });
      const res = await fetch(`/api/availability?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao buscar horários");
      if (id !== requestId.current) return;
      const loaded: DayAvailability[] = data.days ?? [];
      setDays(loaded);
      // Abre no dia do horário atual, que é onde a maioria procura primeiro.
      const current = utcToLocalDate(new Date(start));
      const sameDay = loaded.find((d) => d.date === current && d.slots.length > 0);
      setSelectedDate(sameDay?.date ?? loaded.find((d) => d.slots.length > 0)?.date ?? null);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : "Erro ao buscar horários");
    } finally {
      if (id === requestId.current) setLoadingDays(false);
    }
  }

  async function submit(body: { action: "cancelar" } | { action: "remarcar"; startAt: string }) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...body }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Não foi possível concluir. Tente novamente.");
        // Horário tomado no meio do caminho: recarrega a grade já atualizada.
        if (data.code === "conflict") void openReschedule();
        return;
      }
      if (body.action === "cancelar") {
        setView("cancelado");
      } else {
        setStart(data.booking.startAt);
        setView("remarcado");
      }
    } catch {
      setError("Erro de conexão. Verifique sua internet e tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  if (view === "cancelado") {
    return (
      <Outcome
        icon={<XCircle className="size-12 text-muted-foreground" aria-hidden />}
        title="Horário cancelado"
        text={`O horário ficou livre e ${studio.name} já vê o cancelamento na agenda.`}
      >
        {canReschedule && (
          <Link href={`/${studio.slug}`} className={BRAND_BUTTON}>
            Marcar outro horário
          </Link>
        )}
      </Outcome>
    );
  }

  if (view === "remarcado") {
    return (
      <Outcome
        icon={<CheckCircle2 className="size-12 text-wa" aria-hidden />}
        title="Horário remarcado"
        text={`${service?.name ?? "Seu atendimento"} ficou para ${whenLabel(start)}. ${studio.name} já vê a mudança na agenda.`}
      >
        <button type="button" onClick={() => setView("resumo")} className={OUTLINE_BUTTON}>
          Ver meu horário
        </button>
      </Outcome>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold text-balance">
          {view === "remarcar" ? "Escolha o novo horário" : `Seu horário, ${booking.clientName.split(" ")[0]}`}
        </h1>
        {view === "resumo" && (
          <p className="mt-2 text-muted-foreground">Em {studio.name}.</p>
        )}
      </div>

      <dl className="divide-y divide-border rounded-xl border border-border">
        <Row label="Serviço" value={service?.name ?? "Atendimento"} />
        <Row
          label={view === "remarcar" ? "Horário atual" : "Quando"}
          value={`${whenLabel(start)}${service ? ` · ${formatDurationMin(service.durationMin)}` : ""}`}
        />
      </dl>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {view === "resumo" &&
        (blockedBy ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-5">
            <p className="text-sm text-muted-foreground">
              {blockedBy === "passado"
                ? "Este horário já passou."
                : "Este horário não pode mais ser alterado por aqui."}{" "}
              Para qualquer mudança, fale com {studio.name}.
            </p>
            <WhatsAppLink href={whatsappUrl} />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {canReschedule && service && (
              <button type="button" onClick={() => void openReschedule()} className={BRAND_BUTTON}>
                <CalendarClock className="size-4" aria-hidden />
                Remarcar
              </button>
            )}
            <button type="button" onClick={() => setView("cancelar")} className={OUTLINE_BUTTON}>
              Cancelar horário
            </button>
          </div>
        ))}

      {view === "cancelar" && (
        <div className="flex flex-col gap-4 rounded-xl border border-border p-5">
          <p className="text-sm text-foreground">
            Cancelar o horário de {whenLabel(start)}? Ele fica livre para outra pessoa marcar.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit({ action: "cancelar" })}
              className={cn(OUTLINE_BUTTON, "border-destructive/40 text-destructive hover:bg-destructive/5")}
            >
              {submitting ? "Cancelando..." : "Sim, cancelar"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setView("resumo")}
              className={OUTLINE_BUTTON}
            >
              Voltar
            </button>
          </div>
        </div>
      )}

      {view === "remarcar" && (
        <div className="flex flex-col gap-5">
          <DateStrip
            days={days}
            loading={loadingDays}
            selected={selectedDate}
            onSelect={(date) => {
              setSelectedDate(date);
              setSelectedSlot(null);
            }}
          />

          {loadingDays ? (
            <SlotsSkeleton />
          ) : selectedDay && selectedDay.slots.length > 0 ? (
            <SlotGroups
              slots={selectedDay.slots}
              selected={selectedSlot?.start ?? null}
              onSelect={setSelectedSlot}
            />
          ) : (
            <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-5">
              <p className="text-sm text-muted-foreground">
                {days.some((d) => d.slots.length > 0)
                  ? "Nenhum horário livre neste dia. Escolha outro na faixa acima."
                  : `Nenhum horário livre nos próximos ${WINDOW_DAYS} dias. Fale com ${studio.name}.`}
              </p>
              <WhatsAppLink href={whatsappUrl} />
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!selectedSlot || submitting || selectedSlot.start === start}
              onClick={() => selectedSlot && void submit({ action: "remarcar", startAt: selectedSlot.start })}
              className={BRAND_BUTTON}
            >
              {submitting
                ? "Remarcando..."
                : selectedSlot
                  ? `Trocar para ${whenLabel(selectedSlot.start)}`
                  : "Escolha um horário"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setView("resumo");
                setError(null);
              }}
              className="self-center text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Manter o horário atual
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium text-foreground first-letter:uppercase">{value}</dd>
    </div>
  );
}

function WhatsAppLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={OUTLINE_BUTTON}>
      <MessageCircle className="size-4 text-wa" aria-hidden />
      Falar no WhatsApp
    </a>
  );
}

function Outcome({
  icon,
  title,
  text,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center animate-in fade-in-0 duration-300">
      {icon}
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="mt-2 text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}
