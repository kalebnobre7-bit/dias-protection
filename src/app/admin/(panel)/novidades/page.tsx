"use client";

import { useEffect, useState } from "react";

import { Button, PageHeader, Section } from "@/components/admin/ui";
import { CHANGELOG, markChangelogSeen } from "@/lib/admin/changelog";
import { formatDate } from "@/lib/admin/labels";

// Mensagem pronta para colar no WhatsApp com todas as entradas do dia (*negrito* e marcadores)
function whatsappSummary(date: string) {
  const entries = CHANGELOG.filter((e) => e.date === date);
  const body = entries.map((e) => `*${e.title}*\n${e.items.map((i) => `• ${i}`).join("\n")}`).join("\n\n");
  return `*Atualização do painel (${formatDate(date)})*\n\n${body}\n\nDetalhes no painel, em Novidades.`;
}

export default function ChangelogPage() {
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");

  // Abrir a tela apaga o aviso do menu
  useEffect(() => {
    markChangelogSeen();
    window.dispatchEvent(new Event("changelog-seen"));
  }, []);

  const copy = async (date: string) => {
    setError("");
    try {
      await navigator.clipboard.writeText(whatsappSummary(date));
      setCopied(date);
    } catch {
      setError("Não deu para copiar. Selecione o texto da tela e copie manualmente.");
    }
  };

  return (
    <>
      <PageHeader title="Novidades" subtitle="O que mudou no painel a cada atualização." />
      {error && <p className="mb-4 text-sm text-danger">{error}</p>}
      <div className="space-y-10">
        {CHANGELOG.map((entry, i) => (
          <Section
            key={entry.id}
            title={`${formatDate(entry.date)} · ${entry.title}`}
            // Botão só na primeira entrada de cada dia: copia o resumo do dia inteiro
            action={
              CHANGELOG[i - 1]?.date !== entry.date && (
                <Button variant="secondary" className="sm:!min-h-8 shrink-0 !px-3 !text-[0.8125rem]" onClick={() => copy(entry.date)}>
                  {copied === entry.date ? "Copiado" : "Copiar p/ WhatsApp"}
                </Button>
              )
            }
          >
            <ul className="list-disc space-y-1.5 border-y border-line py-4 pl-6 pr-2 text-sm leading-relaxed">
              {entry.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
    </>
  );
}
