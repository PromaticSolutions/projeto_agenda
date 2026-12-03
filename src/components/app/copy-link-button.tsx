"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CopyLinkButton({
  url,
  className,
  compact = false,
}: {
  url: string;
  className?: string;
  /** Só o ícone, com o texto para leitor de tela — para caber ao lado do endereço. */
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copiado!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione e copie manualmente.");
    }
  }

  return (
    <Button
      variant="outline"
      size={compact ? "icon-sm" : "sm"}
      onClick={handleCopy}
      title={compact ? "Copiar link" : undefined}
      className={cn(!compact && "gap-2", className)}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {compact ? <span className="sr-only">{copied ? "Copiado" : "Copiar link"}</span> : copied ? "Copiado" : "Copiar link"}
    </Button>
  );
}
