"use client";

import { useState, useTransition } from "react";
import { Check, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendComeBackMessageAction } from "@/app/app/(dashboard)/clients/actions";

/**
 * "Chamar de volta" de uma cliente sumida.
 *
 * A mensagem chega pronta mas EDITÁVEL: é a voz da atendente indo para uma
 * cliente que ela conhece pelo nome, e um texto de robô igual para todas é o
 * que faz a cliente ignorar. Nada sai sem ela ler e apertar Enviar.
 *
 * Sem WhatsApp conectado, o botão vira um link do wa.me com o mesmo texto: ela
 * manda do celular dela, e a lista continua servindo.
 */
export function ComeBackDialog({
  clientId,
  clientName,
  phone,
  defaultMessage,
  canSend,
}: {
  clientId: string;
  clientName: string;
  phone: string;
  defaultMessage: string;
  /** WhatsApp do estúdio conectado — dá para enviar daqui. */
  canSend: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(defaultMessage);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function send() {
    setError(null);
    startTransition(async () => {
      const result = await sendComeBackMessageAction(clientId, message);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSent(true);
      setOpen(false);
      toast.success(`Mensagem enviada para ${clientName}`);
    });
  }

  if (sent) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <Check className="size-4 text-wa" aria-hidden />
        Enviada
      </span>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="gap-1.5" />}>
        <MessageCircle className="size-3.5 text-wa" aria-hidden />
        Chamar de volta
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chamar {clientName} de volta</DialogTitle>
          <DialogDescription>
            Revise o texto antes de enviar. O link leva direto para a sua página de agendamento.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor={`come-back-${clientId}`}>Mensagem</Label>
          <Textarea
            id={`come-back-${clientId}`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            maxLength={1000}
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {!canSend && (
          <p className="text-sm text-muted-foreground">
            Seu WhatsApp não está conectado ao Timely, então a mensagem abre no seu
            WhatsApp para você enviar de lá.
          </p>
        )}

        <DialogFooter>
          {canSend ? (
            <Button
              type="button"
              onClick={send}
              disabled={pending || message.trim().length === 0}
              className="bg-cta text-primary-foreground hover:opacity-90"
            >
              {pending ? "Enviando..." : "Enviar pelo WhatsApp"}
            </Button>
          ) : (
            <a
              href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                setSent(true);
                setOpen(false);
              }}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-wa px-3 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              <MessageCircle className="size-4" aria-hidden />
              Abrir no WhatsApp
            </a>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
