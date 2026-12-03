"use client";

import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface ChoiceOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

/**
 * Lista de escolha no visual do Timely — o substituto do `<select>` nativo,
 * cuja lista aberta é desenhada pelo sistema operacional e não segue o tema.
 *
 * Mesma forma de uso do nativo: um valor em texto e a lista de opções. Com
 * `name`, o valor vai no FormData do formulário como o nativo iria.
 */
export function ChoiceSelect({
  id,
  name,
  value,
  onValueChange,
  options,
  placeholder = "Escolha…",
  disabled,
  required,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: ChoiceOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const selected = options.find((o) => o.value === value);
  return (
    <Select
      name={name}
      value={value}
      onValueChange={(next) => onValueChange(String(next ?? ""))}
      disabled={disabled}
      required={required}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={cn("w-full", className)}>
        <SelectValue>
          {() => (selected ? selected.label : <span className="text-muted-foreground">{placeholder}</span>)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
