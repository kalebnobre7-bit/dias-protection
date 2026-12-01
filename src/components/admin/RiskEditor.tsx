"use client";

import { Plus as IconPlus, X as IconClose } from "lucide-react";

import { Button, Field, Section, Select, TextArea, cell } from "@/components/admin/ui";
import { RISK_LEVELS, riskLevelColor, riskLevelLabel, riskScoreLabel, THREAT_PRESETS, threatLevel } from "@/lib/admin/risk";
import type { Risk, RiskLevel, RiskScore } from "@/lib/admin/types";

type ListKey = "threats" | "places" | "routes";

const SCORES: RiskScore[] = [1, 2, 3];
const small = `input ${cell} !min-h-9`;

// Nível com a cor da escala (bolinha + texto)
function LevelTag({ level }: { level: RiskLevel }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.8125rem] font-medium" style={{ color: riskLevelColor[level] }}>
      <span className="size-2 rounded-full" style={{ background: riskLevelColor[level] }} />
      {riskLevelLabel.pt[level]}
    </span>
  );
}

function LevelSelect(props: { value: RiskLevel; onChange: (v: RiskLevel) => void; label: string }) {
  return (
    <Select className="!min-h-9 !w-auto !py-1 !text-[0.875rem]" value={props.value} onChange={(e) => props.onChange(e.target.value as RiskLevel)} aria-label={props.label}>
      {RISK_LEVELS.map((l) => (
        <option key={l} value={l}>
          {riskLevelLabel.pt[l]}
        </option>
      ))}
    </Select>
  );
}

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger">
      <IconClose className="size-4" />
    </button>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="secondary" className="!min-h-9 !px-3" onClick={onClick}>
      <IconPlus className="size-4" /> {children}
    </Button>
  );
}

// Aba Risco da proposta: ameaças (probabilidade × impacto), locais, rotas, medidas e emergência
export function RiskEditor({ value, onChange }: { value: Risk; onChange: (v: Risk) => void }) {
  const put = <K extends keyof Risk>(key: K, v: Risk[K]) => onChange({ ...value, [key]: v });
  // Atualiza uma linha de uma das listas pelo id
  const patch = <K extends ListKey>(key: K, id: string, change: Partial<Risk[K][number]>) =>
    put(key, value[key].map((x) => (x.id === id ? { ...x, ...change } : x)) as Risk[K]);
  const drop = (key: ListKey, id: string) => put(key, value[key].filter((x) => x.id !== id) as Risk[typeof key]);

  return (
    <div className="space-y-6">
      <p className="px-1 text-[0.875rem] text-muted">Documento interno para o cliente e a equipe. Não aparece no link da proposta nem no WhatsApp.</p>

      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <Field label="Nível geral">
          <LevelSelect value={value.level} onChange={(v) => put("level", v)} label="Nível geral" />
        </Field>
        <Field label="Resumo da operação" hint="Perfil do cliente, exposição, contexto da cidade e do evento.">
          <TextArea rows={3} value={value.summary} onChange={(e) => put("summary", e.target.value)} />
        </Field>
      </div>

      <Section
        title="Ameaças"
        action={
          <AddButton onClick={() => put("threats", [...value.threats, { id: crypto.randomUUID(), threat: "", likelihood: 2, impact: 2, measures: "" }])}>Ameaça</AddButton>
        }
      >
        {value.threats.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {value.threats.map((x) => (
              <li key={x.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  <input
                    className={`${small} min-w-[12rem] flex-1`}
                    list="risk-threats"
                    value={x.threat}
                    onChange={(e) => patch("threats", x.id, { threat: e.target.value })}
                    placeholder="Ameaça (escolha ou digite)"
                    aria-label="Ameaça"
                  />
                  <RemoveButton onClick={() => drop("threats", x.id)} label="Remover ameaça" />
                </div>
                <div className="flex flex-wrap items-center gap-2 px-1">
                  {(["likelihood", "impact"] as const).map((k) => (
                    <label key={k} className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
                      {k === "likelihood" ? "Probabilidade" : "Impacto"}
                      <Select
                        className="!min-h-9 !w-auto !py-1 !text-[0.875rem]"
                        value={x[k]}
                        onChange={(e) => patch("threats", x.id, { [k]: Number(e.target.value) as RiskScore })}
                      >
                        {SCORES.map((n) => (
                          <option key={n} value={n}>
                            {riskScoreLabel.pt[n]}
                          </option>
                        ))}
                      </Select>
                    </label>
                  ))}
                  <span className="ml-auto">
                    <LevelTag level={threatLevel(x.likelihood, x.impact)} />
                  </span>
                </div>
                <input
                  className={`${small} w-full`}
                  value={x.measures}
                  onChange={(e) => patch("threats", x.id, { measures: e.target.value })}
                  placeholder="Medidas (ex.: rota alternativa, veículo blindado, escolta)"
                  aria-label="Medidas"
                />
              </li>
            ))}
          </ul>
        )}
        <datalist id="risk-threats">
          {Object.keys(THREAT_PRESETS).map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Section>

      <Section
        title="Locais"
        action={<AddButton onClick={() => put("places", [...value.places, { id: crypto.randomUUID(), name: "", level: "low", notes: "" }])}>Local</AddButton>}
      >
        {value.places.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {value.places.map((x) => (
              <li key={x.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  <input
                    className={`${small} min-w-[12rem] flex-1`}
                    value={x.name}
                    onChange={(e) => patch("places", x.id, { name: e.target.value })}
                    placeholder="Local (hotel, evento, aeroporto…)"
                    aria-label="Local"
                  />
                  <LevelSelect value={x.level} onChange={(v) => patch("places", x.id, { level: v })} label="Nível do local" />
                  <RemoveButton onClick={() => drop("places", x.id)} label="Remover local" />
                </div>
                <input
                  className={`${small} w-full`}
                  value={x.notes}
                  onChange={(e) => patch("places", x.id, { notes: e.target.value })}
                  placeholder="Observações (acessos, saída de emergência, ponto de embarque)"
                  aria-label="Observações do local"
                />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Rotas"
        action={
          <AddButton onClick={() => put("routes", [...value.routes, { id: crypto.randomUUID(), from: "", to: "", alternative: false, level: "low", notes: "" }])}>Rota</AddButton>
        }
      >
        {value.routes.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {value.routes.map((x) => (
              <li key={x.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  <input className={`${small} min-w-[8rem] flex-1`} value={x.from} onChange={(e) => patch("routes", x.id, { from: e.target.value })} placeholder="De" aria-label="Origem" />
                  <input className={`${small} min-w-[8rem] flex-1`} value={x.to} onChange={(e) => patch("routes", x.id, { to: e.target.value })} placeholder="Para" aria-label="Destino" />
                  <RemoveButton onClick={() => drop("routes", x.id)} label="Remover rota" />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Select
                    className="!min-h-9 !w-auto !py-1 !text-[0.875rem]"
                    value={x.alternative ? "alt" : "main"}
                    onChange={(e) => patch("routes", x.id, { alternative: e.target.value === "alt" })}
                    aria-label="Tipo de rota"
                  >
                    <option value="main">Principal</option>
                    <option value="alt">Alternativa</option>
                  </Select>
                  <LevelSelect value={x.level} onChange={(v) => patch("routes", x.id, { level: v })} label="Nível da rota" />
                  <input
                    className={`${small} min-w-[12rem] flex-1`}
                    value={x.notes}
                    onChange={(e) => patch("routes", x.id, { notes: e.target.value })}
                    placeholder="Observações (via, horário, pontos de atenção)"
                    aria-label="Observações da rota"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Field label="Medidas e protocolos" hint="Um por linha. Ex.: check-in de 30 em 30 min, código de pânico, veículo reserva.">
        <TextArea rows={4} value={value.measures} onChange={(e) => put("measures", e.target.value)} />
      </Field>
      <Field label="Emergência" hint="Um por linha: hospital de referência, delegacia, contatos.">
        <TextArea rows={3} value={value.emergency} onChange={(e) => put("emergency", e.target.value)} />
      </Field>
    </div>
  );
}
