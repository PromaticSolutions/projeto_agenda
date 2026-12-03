import Link from "next/link";
import { ArrowRight, LinkIcon } from "lucide-react";
import { AuthShell, AuthSwitch } from "@/components/auth/auth-shell";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Link expirado — Timely" };

interface PageProps {
  searchParams: Promise<{ motivo?: string; tipo?: string }>;
}

/**
 * Link de e-mail que não deu certo: vencido, já usado, ou aberto num
 * navegador diferente do cadastro. Nunca uma página de erro crua — sempre o
 * próximo passo na mesma tela.
 */
export default async function InvalidLinkPage({ searchParams }: PageProps) {
  const { motivo, tipo } = await searchParams;
  const isPassword = tipo === "senha";
  const otherBrowser = motivo === "outro-navegador";

  return (
    <AuthShell>
      <span className="mb-7 flex size-14 animate-in zoom-in-75 fade-in items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 duration-300">
        <LinkIcon className="size-6" aria-hidden />
      </span>

      <h1 className="text-[1.875rem] leading-[1.15] font-semibold text-balance text-foreground">
        {otherBrowser ? "Quase lá" : "Este link não vale mais"}
      </h1>
      <p className="mt-2.5 mb-8 text-[0.9375rem] leading-6 text-muted-foreground">
        {otherBrowser
          ? "Você abriu o link num navegador diferente do cadastro. Seu e-mail provavelmente já foi confirmado — é só entrar com e-mail e senha."
          : isPassword
            ? "O link para criar uma senha nova venceu ou já foi usado. Peça outro, leva um minuto."
            : "O link de confirmação venceu ou já foi usado. Se você já confirmou, é só entrar. Se não, peça um link novo abaixo."}
      </p>

      {otherBrowser ? (
        <Button size="lg" className="w-full" render={<Link href="/login" />}>
          Entrar <ArrowRight className="size-4" aria-hidden />
        </Button>
      ) : isPassword ? (
        <Button size="lg" className="w-full" render={<Link href="/forgot-password" />}>
          Pedir um link novo <ArrowRight className="size-4" aria-hidden />
        </Button>
      ) : (
        <ResendConfirmationForm />
      )}

      <AuthSwitch question="Já tem a conta ativa?" href="/login" action="Entrar" />
    </AuthShell>
  );
}
