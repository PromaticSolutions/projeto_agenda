import Link from "next/link";
import { ArrowRight, CalendarClock, Check, Link2, Store } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getMyStudio } from "@/lib/data/studios";

export const metadata = { title: "E-mail confirmado — Timely" };

const NEXT_STEPS = [
  { icon: Store, title: "Cadastre o seu salão", detail: "Nome, WhatsApp e logo. Leva uns 2 minutos." },
  { icon: CalendarClock, title: "Monte serviços e horários", detail: "Preço, duração e os dias em que você atende." },
  { icon: Link2, title: "Compartilhe o seu link", detail: "As clientes marcam sozinhas, a qualquer hora." },
];

/**
 * Onde a pessoa cai depois de clicar em "Confirmar meu e-mail".
 *
 * Normalmente ela já chega LOGADA (/auth/confirm gravou a sessão), e o botão
 * leva direto ao cadastro do salão — ou ao painel, se o salão já existe. Sem
 * sessão (cookies bloqueados, aba anônima que fechou), o e-mail continua
 * confirmado e o botão leva ao login.
 */
export default async function EmailConfirmedPage() {
  let loggedIn = false;
  let hasStudio = false;
  if (isSupabaseConfigured) {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.auth.getUser();
    loggedIn = Boolean(data.user);
    if (loggedIn) hasStudio = Boolean(await getMyStudio().catch(() => null));
  }

  const href = !loggedIn ? "/login" : hasStudio ? "/app" : "/app/onboarding";
  const action = !loggedIn ? "Entrar na minha conta" : hasStudio ? "Ir para o painel" : "Cadastrar meu salão";

  return (
    <AuthShell>
      <div className="flex flex-col items-start">
        <span className="relative mb-7 flex size-16 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20 [animation-iteration-count:2]" aria-hidden />
          <span className="relative flex size-16 animate-in zoom-in-50 fade-in items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_10px_30px_-10px_rgb(16_185_129/0.7)] duration-500">
            <Check className="size-8" strokeWidth={2.5} aria-hidden />
          </span>
        </span>

        <h1 className="text-[1.875rem] leading-[1.15] font-semibold text-balance text-foreground">
          E-mail confirmado!
        </h1>
        <p className="mt-2.5 text-[0.9375rem] leading-6 text-muted-foreground">
          {loggedIn
            ? "Sua conta no Timely está ativa. Agora falta pouco para a sua agenda funcionar sozinha."
            : "Sua conta no Timely está ativa. Entre com o e-mail e a senha que você cadastrou para continuar."}
        </p>

        {loggedIn && !hasStudio && (
          <ol className="panel panel-soft mt-8 w-full divide-y divide-border overflow-hidden">
            {NEXT_STEPS.map((step, i) => (
              <li
                key={step.title}
                className="flex animate-in fade-in slide-in-from-bottom-2 items-start gap-3 p-4 fill-mode-both duration-500"
                style={{ animationDelay: `${150 + i * 120}ms` }}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:text-violet-300">
                  <step.icon className="size-4" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    {i + 1}. {step.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">{step.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        )}

        <Button size="lg" className="mt-8 w-full" render={<Link href={href} />}>
          {action} <ArrowRight className="size-4" aria-hidden />
        </Button>

        {loggedIn && !hasStudio && (
          <p className="mt-4 w-full text-center text-xs text-muted-foreground">
            30 dias grátis, sem cartão de crédito.
          </p>
        )}
      </div>
    </AuthShell>
  );
}
