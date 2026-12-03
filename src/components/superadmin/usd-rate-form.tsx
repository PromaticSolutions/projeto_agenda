"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveUsdRateAction } from "@/app/superadmin/ia/actions";

/** A cotação que converte o custo em dólar para reais na tela. */
export function UsdRateForm({ rate }: { rate: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(rate.toFixed(2).replace(".", ","));
  const [pending, startTransition] = useTransition();

  function save() {
    const parsed = Number(value.replace(",", "."));
    startTransition(async () => {
      const result = await saveUsdRateAction(parsed);
      if (result.ok) {
        toast.success(result.message);
        setEditing(false);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  if (!editing) {
    return (
      <p className="text-xs text-muted-foreground">
        Reais pela cotação de R$ {rate.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} por dólar ·{" "}
        <button type="button" onClick={() => setEditing(true)} className="font-medium text-primary hover:underline">
          alterar
        </button>
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>R$ por dólar</span>
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="decimal"
        aria-label="Cotação do dólar em reais"
        className="h-8 w-24"
      />
      <Button type="button" size="sm" onClick={save} disabled={pending}>
        {pending && <Loader2 className="size-3.5 animate-spin" />}
        Salvar
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)} disabled={pending}>
        Cancelar
      </Button>
    </div>
  );
}
