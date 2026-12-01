"use client";

import { useEffect } from "react";

import { PageHeader, Section } from "@/components/admin/ui";
import { CHANGELOG, markChangelogSeen } from "@/lib/admin/changelog";
import { formatDate } from "@/lib/admin/labels";

export default function ChangelogPage() {
  // Abrir a tela apaga o aviso do menu
  useEffect(() => {
    markChangelogSeen();
    window.dispatchEvent(new Event("changelog-seen"));
  }, []);

  return (
    <>
      <PageHeader title="Novidades" subtitle="O que mudou no painel a cada atualização." />
      <div className="space-y-10">
        {CHANGELOG.map((entry) => (
          <Section key={entry.id} title={`${formatDate(entry.date)} · ${entry.title}`}>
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
