import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { confirmDestination, parseOtpType, safeNextPath } from "@/lib/auth-links";

/**
 * GET /auth/confirm — onde chega o clique do e-mail (confirmar cadastro ou
 * criar nova senha).
 *
 * Dois formatos de link, os dois terminam com a pessoa LOGADA:
 *  - `token_hash` + `type` (o do template do Timely): a confirmação é feita
 *    aqui no servidor, então funciona em qualquer aparelho — cadastrar no
 *    computador e abrir o e-mail no celular dá certo;
 *  - `code` (o link padrão do Supabase, se o template do painel não tiver sido
 *    trocado): só funciona no mesmo navegador do cadastro, porque depende de
 *    um segredo guardado nele. Fica como reserva.
 *
 * A sessão é gravada nos cookies desta resposta, e o redirecionamento leva a
 * pessoa para a tela de "confirmado" (ou de nova senha). Link vencido ou já
 * usado vai para uma tela que explica e deixa pedir outro, nunca para um erro
 * cru.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const type = parseOtpType(searchParams.get("type"));
  const tokenHash = searchParams.get("token_hash");
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  const invalid = (reason: string) => {
    const url = new URL("/auth/link-invalido", request.url);
    url.searchParams.set("motivo", reason);
    if (type === "recovery" || safeNextPath(next, "") === "/reset-password") url.searchParams.set("tipo", "senha");
    return NextResponse.redirect(url);
  };

  if (!isSupabaseConfigured) return invalid("indisponivel");

  const supabase = await createServerSupabaseClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error) {
      console.error("[auth/confirm] verifyOtp", error.message);
      return invalid("expirado");
    }
    return NextResponse.redirect(new URL(confirmDestination(type, next), request.url));
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth/confirm] exchangeCode", error.message);
      // O caso mais comum aqui: abriu o e-mail num navegador diferente do
      // cadastro. O e-mail JÁ foi confirmado pelo Supabase antes de chegar;
      // falta só entrar.
      return invalid("outro-navegador");
    }
    return NextResponse.redirect(new URL(confirmDestination(type, next), request.url));
  }

  return invalid("incompleto");
}
