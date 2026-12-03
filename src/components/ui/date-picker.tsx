"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { ptBR } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Campo de data no visual do Timely, no lugar do `<input type="date">` — que
 * cada navegador desenha de um jeito (e o do Chrome é o mês em inglês num
 * quadradinho cinza).
 *
 * Trabalha com a data em texto "AAAA-MM-DD", como o resto do app. Funciona
 * controlado (`value` + `onChange`) ou dentro de formulário (`name` +
 * `defaultValue`): nesse caso um input escondido leva o valor no FormData,
 * e a Server Action não precisa saber que o campo mudou.
 */

function toDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  // Meio-dia: longe da virada do dia em qualquer fuso.
  return new Date(`${value}T12:00:00`);
}

function toValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function label(value: string, withWeekday: boolean): string {
  const date = toDate(value);
  if (!date) return "";
  // O ano só aparece quando não é o atual: "qui., 03 de dez." basta.
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("pt-BR", {
    ...(withWeekday ? { weekday: "short" } : {}),
    day: "2-digit",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function DatePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder = "Escolher data",
  withWeekday = true,
  yearPicker = false,
  align = "start",
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Datas fora do intervalo aparecem apagadas e não podem ser escolhidas. */
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  withWeekday?: boolean;
  /** Mês e ano em lista — para data de nascimento e afins, longe de hoje. */
  yearPicker?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [inner, setInner] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const current = value ?? inner;
  const selected = toDate(current);
  const minDate = min ? toDate(min) : undefined;
  const maxDate = max ? toDate(max) : undefined;

  function pick(date: Date | undefined) {
    if (!date) return;
    const next = toValue(date);
    if (value === undefined) setInner(next);
    onChange?.(next);
    setOpen(false);
  }

  return (
    <>
      {name && <input type="hidden" name={name} value={current} required={required} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          disabled={disabled}
          render={
            <button
              id={id}
              type="button"
              className={cn(
                "flex h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm shadow-[0_1px_1px_rgb(74_44_60/0.04)] outline-none transition-colors hover:border-primary/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[popup-open]:border-primary/50 dark:bg-input/30",
                className
              )}
            />
          }
        >
          <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className={cn("inline-block truncate first-letter:uppercase", !current && "text-muted-foreground")}>
            {current ? label(current, withWeekday) : placeholder}
          </span>
        </PopoverTrigger>
        <PopoverContent align={align} className="w-auto p-0">
          <Calendar
            mode="single"
            locale={ptBR}
            selected={selected}
            defaultMonth={selected ?? minDate ?? new Date()}
            onSelect={pick}
            captionLayout={yearPicker ? "dropdown" : "label"}
            startMonth={yearPicker ? new Date(1930, 0) : undefined}
            endMonth={yearPicker ? new Date() : undefined}
            disabled={[
              ...(minDate ? [{ before: minDate }] : []),
              ...(maxDate ? [{ after: maxDate }] : []),
            ]}
          />
        </PopoverContent>
      </Popover>
    </>
  );
}
