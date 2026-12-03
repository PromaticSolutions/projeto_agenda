"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  ImagePlus,
  Loader2,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createCampaignAction, uploadCampaignImageAction } from "@/app/app/(dashboard)/campanhas/actions";
import {
  CAMPAIGN_IDEAS,
  CAMPAIGN_TOKENS,
  planCampaignSchedule,
  renderCampaignMessage,
} from "@/lib/campaigns";
import { formatPhoneDisplay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CampaignAudience } from "@/lib/supabase/types";

export interface ComposerClient {
  id: string;
  name: string;
  phone: string;
  /** Dias desde a última visita; nulo = nunca veio. */
  daysAway: number | null;
}

const MAX_MESSAGE = 1500;
/** Lado maior da foto enviada. O WhatsApp reduz para menos que isso de qualquer jeito. */
const MAX_IMAGE_SIDE = 1280;

/**
 * Reduz a foto no navegador antes de subir: uma foto de celular de 4 MB vira
 * ~200 KB, que é o que o WhatsApp mostra de qualquer forma — e o bucket do
 * plano grátis agradece.
 */
async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) return file;
  return new File([blob], "campanha.jpg", { type: "image/jpeg" });
}

function timeLabel(date: Date, now: Date): string {
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const sameDay =
    date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) ===
    now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  if (sameDay) return `hoje às ${time}`;
  return `${date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })} às ${time}`;
}

export function CampaignComposer({
  clients,
  studioName,
  bookingUrl,
  connected,
  initial,
}: {
  clients: ComposerClient[];
  studioName: string;
  bookingUrl: string;
  connected: boolean;
  initial: {
    name: string;
    message: string;
    audience: CampaignAudience;
    audienceDays: number | null;
    selectedIds: string[];
  };
}) {
  const router = useRouter();
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initial.name);
  const [message, setMessage] = useState(initial.message);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<"todas" | "escolher">(initial.audience === "todas" ? "todas" : "escolher");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial.selectedIds));
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sending, startSending] = useTransition();

  const recipients = mode === "todas" ? clients : clients.filter((c) => selected.has(c.id));
  const previewClient = recipients[0] ?? clients[0] ?? null;
  const preview = renderCampaignMessage(message || " ", {
    clientName: previewClient?.name ?? "Ana",
    studioName,
    bookingUrl,
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    const digits = q.replace(/\D/g, "");
    return clients.filter((c) => c.name.toLowerCase().includes(q) || (digits && c.phone.includes(digits)));
  }, [clients, query]);

  const [now] = useState(() => new Date());
  const schedule = useMemo(
    () => (recipients.length > 0 ? planCampaignSchedule(recipients.length, now, () => 0.5) : []),
    [recipients.length, now]
  );

  function insertToken(marker: string) {
    const el = messageRef.current;
    const start = el?.selectionStart ?? message.length;
    const end = el?.selectionEnd ?? message.length;
    const next = `${message.slice(0, start)}${marker}${message.slice(end)}`.slice(0, MAX_MESSAGE);
    setMessage(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + marker.length, start + marker.length);
    });
  }

  function applyIdea(id: string) {
    const idea = CAMPAIGN_IDEAS.find((i) => i.id === id);
    if (!idea) return;
    setMessage(idea.message);
    if (!name.trim() || CAMPAIGN_IDEAS.some((i) => i.title === name)) setName(idea.title);
  }

  async function pickImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const small = await compressImage(file);
      const form = new FormData();
      form.set("file", small);
      const result = await uploadCampaignImageAction(form);
      if (result.ok) setImageUrl(result.url);
      else toast.error(result.error);
    } catch {
      toast.error("Não foi possível ler essa foto. Tente outra.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function selectVisible(on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const c of visible) {
        if (on) next.add(c.id);
        else next.delete(c.id);
      }
      return next;
    });
  }

  function send() {
    startSending(async () => {
      const result = await createCampaignAction({
        name,
        message,
        imageUrl,
        audience: mode === "todas" ? "todas" : initial.audience === "sumidas" ? "sumidas" : "selecionadas",
        audienceDays: initial.audience === "sumidas" ? initial.audienceDays : null,
        clientIds: recipients.map((c) => c.id),
      });
      setConfirming(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Campanha na fila: ${result.recipients} clientes. Começa ${timeLabel(new Date(result.firstAt), new Date())}.`);
      router.push("/app/campanhas?aba=enviadas");
    });
  }

  const allVisibleSelected = visible.length > 0 && visible.every((c) => selected.has(c.id));
  const canSend = connected && recipients.length > 0 && message.trim().length >= 5 && name.trim().length > 0 && !uploading;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-5">
        {/* --- Mensagem --- */}
        <section className="panel panel-soft flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-medium text-foreground">Mensagem</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Cada cliente recebe com o próprio nome. Use as etiquetas para personalizar.
              </p>
            </div>
            <Select value="" onValueChange={(v) => applyIdea(String(v))}>
              <SelectTrigger className="min-w-52" aria-label="Usar uma ideia pronta">
                <SelectValue>
                  {() => (
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="size-3.5 text-primary" /> Usar uma ideia pronta
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CAMPAIGN_IDEAS.map((idea) => (
                  <SelectItem key={idea.id} value={idea.id}>
                    <span className="flex flex-col">
                      <span>{idea.title}</span>
                      <span className="text-xs text-muted-foreground">{idea.description}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="campaign-name">Nome da campanha</Label>
            <Input
              id="campaign-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Ex.: Volta às aulas, Feriado de dezembro"
              className="h-9 max-w-md"
            />
            <p className="text-xs text-muted-foreground">Só você vê. Serve para achar a campanha depois.</p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="campaign-message">Texto</Label>
              <div className="flex flex-wrap gap-1.5">
                {CAMPAIGN_TOKENS.map((token) => (
                  <button
                    key={token.marker}
                    type="button"
                    onClick={() => insertToken(token.marker)}
                    className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  >
                    + {token.label}
                  </button>
                ))}
              </div>
            </div>
            <Textarea
              id="campaign-message"
              ref={messageRef}
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_MESSAGE))}
              rows={7}
              placeholder="Oi, {nome}! ..."
            />
            <p className="self-end text-xs tabular-nums text-muted-foreground">
              {message.length}/{MAX_MESSAGE}
            </p>
          </div>
        </section>

        {/* --- Foto --- */}
        <section className="panel panel-soft flex flex-col gap-4 p-5">
          <div>
            <h2 className="font-medium text-foreground">Foto (opcional)</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Vai junto, com o texto como legenda. Reduzimos o tamanho antes de enviar.
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => pickImage(e.target.files?.[0])}
          />
          {imageUrl ? (
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia de upload do próprio salão. */}
              <img src={imageUrl} alt="Foto da campanha" className="size-24 rounded-xl object-cover shadow-[var(--shadow-panel)]" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  Trocar foto
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setImageUrl(null)} disabled={uploading}>
                  <Trash2 className="size-4" /> Remover
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="flex h-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/30 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
            >
              {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
              {uploading ? "Enviando foto…" : "Escolher foto"}
            </button>
          )}
        </section>

        {/* --- Destinatárias --- */}
        <section className="panel panel-soft flex flex-col gap-4 p-5">
          <div>
            <h2 className="font-medium text-foreground">Para quem</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {initial.audience === "sumidas" && initial.audienceDays
                ? `Já marcamos quem não vem há mais de ${initial.audienceDays} dias. Ajuste se quiser.`
                : "Todas as clientes do cadastro, ou só as que você escolher."}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                { key: "todas", icon: Users, title: "Todas as clientes", detail: `${clients.length} no cadastro` },
                { key: "escolher", icon: UserCheck, title: "Escolher", detail: `${selected.size} selecionadas` },
              ] as const
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setMode(option.key)}
                aria-pressed={mode === option.key}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                  mode === option.key
                    ? "border-primary bg-primary/5 shadow-[var(--shadow-panel)]"
                    : "border-border hover:border-primary/30 hover:bg-muted/40"
                )}
              >
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-lg",
                    mode === option.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}
                >
                  <option.icon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-foreground">{option.title}</span>
                  <span className="block text-xs text-muted-foreground">{option.detail}</span>
                </span>
              </button>
            ))}
          </div>

          {mode === "escolher" && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-48 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar por nome ou telefone"
                    aria-label="Buscar cliente"
                    className="h-9 pl-8"
                  />
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => selectVisible(!allVisibleSelected)}>
                  {allVisibleSelected ? "Desmarcar estas" : `Marcar ${query ? "estas" : "todas"}`}
                </Button>
              </div>
              <ul className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain rounded-xl border border-border">
                {visible.length === 0 && (
                  <li className="p-6 text-center text-sm text-muted-foreground">Ninguém com esse nome.</li>
                )}
                {visible.map((client) => {
                  const on = selected.has(client.id);
                  return (
                    <li key={client.id}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition-colors",
                          on ? "bg-primary/5" : "hover:bg-muted/40"
                        )}
                      >
                        <Checkbox checked={on} onCheckedChange={(v) => toggle(client.id, Boolean(v))} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground">{client.name}</span>
                          <span className="block text-xs text-muted-foreground">{formatPhoneDisplay(client.phone)}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {client.daysAway === null ? "nunca veio" : `veio há ${client.daysAway} dias`}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* --- Prévia flutuante --- */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
        <section className="panel panel-soft overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-border bg-emerald-700 px-4 py-3 text-white dark:bg-emerald-900">
            <span className="flex size-8 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">
              {(previewClient?.name ?? "A").charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{previewClient?.name ?? "Cliente"}</span>
              <span className="block text-xs text-white/75">prévia do WhatsApp</span>
            </span>
          </div>
          <div className="flex min-h-56 flex-col justify-end bg-[#efeae2] p-3 dark:bg-[#0b141a]">
            <div className="ml-auto max-w-[85%] overflow-hidden rounded-lg rounded-tr-none bg-[#d9fdd3] text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
              {imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- prévia.
                <img src={imageUrl} alt="" className="max-h-56 w-full object-cover" />
              )}
              <p className="whitespace-pre-wrap break-words px-2.5 py-1.5 text-[13px] leading-snug">{preview}</p>
              <p className="flex items-center justify-end gap-1 px-2 pb-1 text-[10px] opacity-60">
                {now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                <Check className="size-3" />
              </p>
            </div>
          </div>
        </section>

        <section className="panel panel-soft flex flex-col gap-3 p-4">
          <p className="text-sm text-foreground">
            <span className="text-2xl font-semibold tabular-nums">{recipients.length}</span>{" "}
            {recipients.length === 1 ? "cliente vai receber" : "clientes vão receber"}
          </p>
          {schedule.length > 0 && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Sai uma por vez, com intervalo de 20 a 60 segundos, das 9h às 20h. Começa{" "}
              {timeLabel(schedule[0], now)} e termina por volta de {timeLabel(schedule[schedule.length - 1], now)}.
            </p>
          )}
          {!connected && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Conecte o WhatsApp do salão para enviar.
            </p>
          )}
          <Button type="button" size="lg" onClick={() => setConfirming(true)} disabled={!canSend}>
            <Send className="size-4" /> Enviar campanha
          </Button>
        </section>
      </aside>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar para {recipients.length} {recipients.length === 1 ? "cliente" : "clientes"}?</DialogTitle>
            <DialogDescription>
              As mensagens saem aos poucos pelo WhatsApp do salão. Dá para cancelar o que ainda não saiu na aba
              Enviadas.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={sending}>
              Voltar
            </Button>
            <Button type="button" onClick={send} disabled={sending}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Enviar agora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
