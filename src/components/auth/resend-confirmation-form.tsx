"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Mail, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthError } from "@/components/auth/auth-error";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

/** Pede um link de confirmação novo para o e-mail informado. */
export function ResendConfirmationForm() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError(null);
    const { error: resendError } = await createBrowserSupabaseClient().auth.resend({
      type: "signup",
      email: email.trim(),
      // Reserva para quando o template do painel ainda usa o link padrão.
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setSending(false);
    if (resendError) {
      setError(
        resendError.status === 429
          ? "Muitos pedidos seguidos. Espere um minuto e tente de novo."
          : "Não conseguimos reenviar agora. Confira o e-mail e tente de novo."
      );
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="panel panel-soft flex animate-in fade-in items-start gap-3 p-4 text-sm duration-300">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
        <p className="text-muted-foreground">
          Pronto! Se <span className="font-medium text-foreground">{email}</span> tiver uma conta esperando
          confirmação, um link novo chega em instantes. Confira também o spam.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="resend-email">E-mail do cadastro</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="resend-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com"
            className="h-11 pl-10"
          />
        </div>
      </div>
      {error && <AuthError>{error}</AuthError>}
      <Button type="submit" size="lg" disabled={sending}>
        {sending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Enviar link novo
      </Button>
    </form>
  );
}
