import { describe, expect, it } from "vitest";
import { confirmDestination, parseOtpType, safeNextPath } from "@/lib/auth-links";

describe("safeNextPath", () => {
  it("aceita caminho interno", () => {
    expect(safeNextPath("/app/onboarding", "/x")).toBe("/app/onboarding");
    expect(safeNextPath("/reset-password?a=1", "/x")).toBe("/reset-password?a=1");
  });
  it("recusa site externo e truques de URL", () => {
    for (const evil of ["https://evil.com", "//evil.com", "/\\evil.com", "evil.com", "javascript:alert(1)", " /app"]) {
      expect(safeNextPath(evil, "/fallback")).toBe("/fallback");
    }
  });
  it("vazio cai no padrão", () => {
    expect(safeNextPath(null, "/fallback")).toBe("/fallback");
  });
});

describe("parseOtpType", () => {
  it("aceita os tipos de link de e-mail do Supabase", () => {
    expect(parseOtpType("email")).toBe("email");
    expect(parseOtpType("signup")).toBe("signup");
    expect(parseOtpType("recovery")).toBe("recovery");
  });
  it("recusa o resto", () => {
    expect(parseOtpType("sms")).toBeNull();
    expect(parseOtpType(null)).toBeNull();
  });
});

describe("confirmDestination", () => {
  it("cadastro vai para a tela de confirmado; recuperação vai para nova senha", () => {
    expect(confirmDestination("email", null)).toBe("/auth/confirmado");
    expect(confirmDestination("signup", null)).toBe("/auth/confirmado");
    expect(confirmDestination("recovery", null)).toBe("/reset-password");
  });
  it("respeita o next interno", () => {
    expect(confirmDestination("email", "/app/onboarding")).toBe("/app/onboarding");
    expect(confirmDestination("email", "https://evil.com")).toBe("/auth/confirmado");
  });
});
