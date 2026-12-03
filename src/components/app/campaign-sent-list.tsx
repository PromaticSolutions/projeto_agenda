"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarCheck, Image as ImageIcon, Loader2, Megaphone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cancelCampaignAction } from "@/app/app/(dashboard)/campanhas/actions";
import { cn } from "@/lib/utils";

export interface SentCampaign {
  id: string;
  name: string;
  message: string;
  hasImage: boolean;
  createdAt: string;
  recipients: number;
  queued: number;
  sent: number;
  failed: number;
  canceled: number;
  returned: number;
  finishAt: string | null;
  status: "enviando" | "concluida" | "cancelada";
}

const STATUS = {
  enviando: { label: "Enviando", className: "bg-primary/10 text-primary" },
  concluida: { label: "Concluída", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  cancelada: { label: "Cancelada", className: "bg-muted text-muted-foreground" },
} as const;

function when(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

export function CampaignSentList({ campaigns }: { campaigns: SentCampaign[] }) {
  if (campaigns.length === 0) {
    return (
      <div className="panel panel-soft flex flex-col items-center gap-3 p-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Megaphone className="size-5" />
        </span>
        <p className="font-medium text-foreground">Nenhuma campanha ainda</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Quando você enviar uma, ela aparece aqui com o andamento e quantas clientes marcaram horário depois.
        </p>
        <Button render={<Link href="/app/campanhas?aba=criar" />}>Criar campanha</Button>
      </div>
    );
  }

  return (
    <ul className="grid gap-4">
      {campaigns.map((c) => (
        <CampaignRow key={c.id} campaign={c} />
      ))}
    </ul>
  );
}

function CampaignRow({ campaign: c }: { campaign: SentCampaign }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const done = c.sent + c.failed + c.canceled;
  const pct = c.recipients > 0 ? Math.round((c.sent / c.recipients) * 100) : 0;
  const status = STATUS[c.status];

  function cancel() {
    startTransition(async () => {
      const result = await cancelCampaignAction(c.id);
      setConfirm(false);
      if (result.ok) {
        toast.success(result.canceled > 0 ? `${result.canceled} mensagens não serão mais enviadas.` : "Campanha cancelada.");
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <li className="panel panel-soft card-lift flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-medium text-foreground">{c.name}</h3>
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", status.className)}>{status.label}</span>
            {c.hasImage && <ImageIcon className="size-3.5 text-muted-foreground" aria-label="Com foto" />}
          </div>
          <p className="text-xs text-muted-foreground">Criada em {when(c.createdAt)}</p>
        </div>
        {c.status === "enviando" &&
          (confirm ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Parar o que falta?</span>
              <Button size="sm" variant="destructive" onClick={cancel} disabled={pending}>
                {pending && <Loader2 className="size-3.5 animate-spin" />} Parar
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirm(false)} disabled={pending}>
                Não
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setConfirm(true)}>
              <XCircle className="size-4" /> Cancelar envio
            </Button>
          ))}
      </div>

      <p className="line-clamp-2 text-sm text-muted-foreground">{c.message}</p>

      <div className="flex flex-col gap-1.5">
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${Math.max(pct, done > 0 ? 2 : 0)}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>
            <span className="font-medium tabular-nums text-foreground">{c.sent}</span> de {c.recipients} enviadas
            {c.failed > 0 && <span className="text-destructive"> · {c.failed} falharam</span>}
            {c.canceled > 0 && <span> · {c.canceled} canceladas</span>}
          </span>
          {c.status === "enviando" && c.finishAt && <span>termina por volta de {when(c.finishAt)}</span>}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl bg-emerald-500/8 px-3 py-2 text-sm">
        <CalendarCheck className="size-4 text-emerald-600" />
        <span className="text-foreground">
          <span className="font-semibold tabular-nums">{c.returned}</span>{" "}
          {c.returned === 1 ? "cliente marcou horário" : "clientes marcaram horário"} em até 7 dias depois de receber
        </span>
      </div>
    </li>
  );
}
