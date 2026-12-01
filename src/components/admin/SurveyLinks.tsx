"use client";

import { Copy as IconCopy, Link2 as IconLink } from "lucide-react";
import { useState } from "react";

import { today } from "@/components/admin/ShareLinks";
import { Badge, Button, Section } from "@/components/admin/ui";
import { formatDate, formatDateTime, starsText } from "@/lib/admin/labels";
import { newId, repo, useTable } from "@/lib/admin/store";
import type { AgentRecord, Survey } from "@/lib/admin/types";

const when = (iso: string) => formatDateTime(new Date(iso).toLocaleString("sv-SE").replace(" ", "T"));
const stars = (n: number) => `${starsText(n)} ${n}/5`;

// Pesquisa de satisfação pelo link: o cliente dá nota ao serviço e a cada profissional da equipe;
// a resposta aparece aqui e soma na média de cada agente/motorista
export function SurveyLinks({ jobId, defaultExpiry, agents }: { jobId: string; defaultExpiry: string; agents: AgentRecord[] }) {
  const { rows } = useTable("surveys");
  const links = rows.filter((s) => s.jobId === jobId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Data já passada vira hoje
  const [expiresAt, setExpiresAt] = useState(() => [defaultExpiry, today()].sort()[1]);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const name = (id: string) => agents.find((a) => a.id === id)?.name ?? "Profissional removido";

  const copy = async (id: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/avaliacao/?t=${id}`);
      setCopied(id);
    } catch {
      setError("Não deu para copiar. Abra o link e copie da barra de endereço.");
    }
  };
  const run = async (work: () => Promise<unknown>) => {
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
  };
  const create = () =>
    run(async () => {
      const id = newId();
      const survey: Survey = {
        id, jobId, expiresAt, revoked: false, views: 0, lastViewAt: "", answeredAt: "",
        respondent: "", overall: null, recommend: null, comment: "", ratings: [], createdAt: new Date().toISOString(),
      };
      await repo.upsert("surveys", survey);
      await copy(id);
    });
  const revoke = (s: Survey) => run(() => repo.upsert("surveys", { ...s, revoked: true }));

  return (
    <Section title="Pesquisa de satisfação">
      <div className="space-y-3">
        <p className="text-[0.8125rem] text-muted">
          Mande ao cliente depois do serviço: ele dá nota ao serviço e a cada profissional da equipe salva aqui (foto, nome e função, sem contato). Cada link aceita uma resposta.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
          <label className="flex items-center gap-2">
            <span className="text-muted">Válido até</span>
            <input className="input sm:!min-h-9 !w-40" type="date" min={today()} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </label>
          <Button variant="secondary" className="sm:!min-h-9" onClick={create} disabled={!expiresAt}>
            <IconLink className="size-4" /> Gerar e copiar link
          </Button>
        </div>
        {error && <p className="text-[0.8125rem] text-danger">{error}</p>}
        {links.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {links.map((s) => {
              if (s.answeredAt) {
                return (
                  <li key={s.id} className="space-y-2 py-3 text-[0.8125rem]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Badge tone="good">Respondida em {when(s.answeredAt)}</Badge>
                      {s.respondent && <span className="text-muted">por {s.respondent}</span>}
                    </div>
                    <p>
                      <span className="text-muted">Serviço:</span> <span className="text-[#f5c84c]">{stars(s.overall ?? 0)}</span>
                      {s.recommend !== null && <span className="text-muted"> · Recomendaria: {s.recommend ? "sim" : "não"}</span>}
                    </p>
                    {s.comment && <p className="whitespace-pre-line text-silver">“{s.comment}”</p>}
                    {s.ratings.length > 0 && (
                      <ul className="space-y-1">
                        {s.ratings.map((r) => (
                          <li key={r.agentId}>
                            {name(r.agentId)} <span className="text-[#f5c84c]">{stars(r.rating)}</span>
                            {r.comment && <span className="text-muted"> · “{r.comment}”</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              }
              const expired = s.expiresAt < today();
              const active = !s.revoked && !expired;
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[0.8125rem]">
                  <Badge tone={active ? "accent" : "neutral"}>{s.revoked ? "Revogado" : expired ? "Expirado" : `Vale até ${formatDate(s.expiresAt)}`}</Badge>
                  <span className="flex-1 text-muted">
                    {s.views ? `Aberto ${s.views} ${s.views === 1 ? "vez" : "vezes"}, sem resposta · último em ${when(s.lastViewAt)}` : "Ainda não aberto"}
                  </span>
                  {active && (
                    <span className="flex gap-1">
                      <Button variant="ghost" className="sm:!min-h-9 !px-3" onClick={() => copy(s.id)}>
                        <IconCopy className="size-4" /> {copied === s.id ? "Copiado" : "Copiar"}
                      </Button>
                      <Button variant="ghost" className="sm:!min-h-9 !px-3 text-danger" onClick={() => revoke(s)}>
                        Revogar
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Section>
  );
}
