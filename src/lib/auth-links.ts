/**
 * Regras dos links que chegam por e-mail (confirmar cadastro, nova senha).
 *
 * O link do e-mail aponta para /auth/confirm com um `next` dizendo para onde
 * ir depois. Esse `next` vem da URL, e a URL pode ser montada por qualquer
 * um: aceitar um endereço externo transformaria o link de confirmação do
 * Timely num jeito de mandar a pessoa, já logada, para um site falso.
 */

export type EmailOtpType = "email" | "signup" | "recovery" | "invite" | "magiclink" | "email_change";

const OTP_TYPES: EmailOtpType[] = ["email", "signup", "recovery", "invite", "magiclink", "email_change"];

export function parseOtpType(value: string | null): EmailOtpType | null {
  return value && (OTP_TYPES as string[]).includes(value) ? (value as EmailOtpType) : null;
}

/** Só caminho do próprio site: começa com uma barra, e nunca com duas. */
export function safeNextPath(value: string | null, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

/** Para onde a pessoa vai depois que o link deu certo. */
export function confirmDestination(type: EmailOtpType | null, next: string | null): string {
  const fallback = type === "recovery" ? "/reset-password" : "/auth/confirmado";
  return safeNextPath(next, fallback);
}
