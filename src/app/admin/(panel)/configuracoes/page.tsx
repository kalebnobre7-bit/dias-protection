"use client";

import { Plus as IconPlus, X as IconClose } from "lucide-react";
import { useState } from "react";

import { MoneyInput } from "@/components/admin/job-bits";
import { cell, cellChild, Button, Field, NumberInput, PageHeader, PhoneInput, Section, Select, Skeleton, TextArea } from "@/components/admin/ui";
import { dailyDetail, onlyDigits, withDailyHours } from "@/lib/admin/proposals";
import { DEFAULT_SETTINGS, useSettings } from "@/lib/admin/settings";
import { repo, useSaving } from "@/lib/admin/store";
import type { ItemPreset, Settings } from "@/lib/admin/types";

// Dados que antes ficavam no código: contato da empresa nos documentos e padrões de cada proposta nova
export default function SettingsPage() {
  const { settings, loading } = useSettings();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Configurações" subtitle="Dados da empresa nos documentos, padrões das propostas e categorias de custo." />
      {loading ? <Skeleton rows={6} /> : <SettingsForm initial={settings} />}
    </div>
  );
}

const unitsText = (units: string[]) => units.join(", ");
// Categoria de custo em edição: `from` é o nome salvo, para levar os custos já lançados junto ao renomear
type Cat = { name: string; from: string | null };
const toCats = (names: string[]): Cat[] => names.map((name) => ({ name, from: name }));
const FIXED_COSTS = ["Agente", "Parceiro"];
const parseUnits = (text: string) => [...new Set(text.split(",").map((u) => u.trim()).filter(Boolean))];

function SettingsForm({ initial }: { initial: Settings }) {
  const [base, setBase] = useState({ settings: initial, units: unitsText(initial.proposal.units), cats: toCats(initial.costs.categories) });
  const [s, setS] = useState(initial);
  const [units, setUnits] = useState(base.units);
  const [cats, setCats] = useState(base.cats);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const saving = useSaving();
  const dirty = JSON.stringify(s) !== JSON.stringify(base.settings) || units !== base.units || JSON.stringify(cats) !== JSON.stringify(base.cats);
  const editCats = (next: Cat[]) => {
    setCats(next);
    setSaved(false);
  };

  const setCompany = <K extends keyof Settings["company"]>(k: K, v: Settings["company"][K]) => {
    setS((prev) => ({ ...prev, company: { ...prev.company, [k]: v } }));
    setSaved(false);
  };
  const setProposal = <K extends keyof Settings["proposal"]>(k: K, v: Settings["proposal"][K]) => {
    setS((prev) => ({ ...prev, proposal: { ...prev.proposal, [k]: v } }));
    setSaved(false);
  };
  const unitList = parseUnits(units);
  const updatePreset = (n: number, patch: Partial<ItemPreset>) =>
    setProposal("presets", s.proposal.presets.map((x, i) => (i === n ? { ...x, ...patch } : x)));

  const save = async () => {
    const named = cats.map((c) => ({ ...c, name: c.name.trim() })).filter((c) => c.name);
    const names = named.map((c) => c.name.toLowerCase());
    const clash = named.find((c, i) => names.indexOf(c.name.toLowerCase()) !== i || FIXED_COSTS.some((f) => f.toLowerCase() === c.name.toLowerCase()));
    if (clash) return setError(`Categoria de custo repetida: ${clash.name}.`);
    const next: Settings = {
      ...s,
      company: { ...s.company, whatsapp: onlyDigits(s.company.whatsapp), instagram: s.company.instagram.trim().replace(/^@/, "") },
      proposal: { ...s.proposal, units: unitList, presets: s.proposal.presets.filter((x) => x.description.trim()) },
      costs: { ...s.costs, categories: named.map((c) => c.name) },
      createdAt: s.createdAt || new Date().toISOString(),
    };
    try {
      setError("");
      await repo.upsert("settings", next);
      for (const c of named) if (c.from && c.from !== c.name) await repo.renameCostCategory(c.from, c.name);
      setS(next);
      setUnits(unitsText(next.proposal.units));
      setCats(toCats(next.costs.categories));
      setBase({ settings: next, units: unitsText(next.proposal.units), cats: toCats(next.costs.categories) });
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
  };

  return (
    <div className="space-y-8 pb-4">
      <Section title="Empresa nos documentos">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Responsável" hint="Assina a proposta.">
              <input className="input" value={s.company.founderName} onChange={(e) => setCompany("founderName", e.target.value)} />
            </Field>
            <Field label="Cargo">
              <input className="input" value={s.company.founderRole} onChange={(e) => setCompany("founderRole", e.target.value)} />
            </Field>
          </div>
          <Field label="Razão social">
            <input className="input" value={s.company.legalName} onChange={(e) => setCompany("legalName", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp" hint="Com +55 e DDD.">
              <PhoneInput value={s.company.whatsapp} onChange={(v) => setCompany("whatsapp", v)} label="WhatsApp" storeDdi />
            </Field>
            <Field label="E-mail">
              <input className="input" type="email" value={s.company.email} onChange={(e) => setCompany("email", e.target.value)} />
            </Field>
            <Field label="Instagram" hint="Sem o @.">
              <input className="input" value={s.company.instagram} onChange={(e) => setCompany("instagram", e.target.value)} />
            </Field>
            <Field label="Cidade">
              <input className="input" value={s.company.city} onChange={(e) => setCompany("city", e.target.value)} />
            </Field>
          </div>
          <p className="px-1 text-xs text-muted">Vale para a proposta em A4 e o resumo do WhatsApp. O site público continua com os dados dele.</p>
        </div>
      </Section>

      <Section title="Padrões da proposta nova">
        <div className="space-y-4">
          <Field label="Validade" hint="Conta a partir da data de emissão.">
            <NumberInput value={s.proposal.validityDays} onChange={(v) => setProposal("validityDays", v ?? 10)} fallback={10} min={1} max={365} digits={3} suffix="dias" label="Validade" />
          </Field>
          <Field label="Pagamento">
            <TextArea rows={3} value={s.proposal.paymentTerms} onChange={(e) => setProposal("paymentTerms", e.target.value)} />
          </Field>
          <Field label="Condições gerais" hint="Uma por linha.">
            <TextArea rows={6} value={s.proposal.terms} onChange={(e) => setProposal("terms", e.target.value)} />
          </Field>
          <Field label="Unidades" hint="Separadas por vírgula. Aparecem na lista de cada item.">
            <input
              className="input"
              value={units}
              onChange={(e) => {
                setUnits(e.target.value);
                setSaved(false);
              }}
            />
          </Field>
          <p className="px-1 text-xs text-muted">Propostas já criadas não mudam; o padrão vale para as próximas.</p>
        </div>
      </Section>

      <Section
        title="Catálogo de itens"
        action={
          <Button
            variant="secondary"
            className="sm:!min-h-9 !px-3"
            onClick={() => setProposal("presets", [...s.proposal.presets, { description: "", detail: "", unit: unitList[0] ?? "un.", unitPrice: 0 }])}
          >
            <IconPlus className="size-4" /> Item
          </Button>
        }
      >
        <p className="mb-3 px-1 text-sm text-muted">Aparecem em “+ Adicionar item…” na proposta. Valor zerado = definir na hora.</p>
        {/* Uma linha por item: descrição · unidade · valor · remover; detalhe embaixo */}
        <ul className="divide-y divide-line border-y border-line">
          {s.proposal.presets.map((x, n) => (
            <li key={n} className="space-y-1 py-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <input
                  className={`input ${cell} sm:!min-h-9 min-w-[8rem] flex-1 basis-[calc(100%-2.75rem)] sm:basis-0`}
                  value={x.description}
                  onChange={(e) => updatePreset(n, { description: e.target.value })}
                  placeholder="Descrição"
                  aria-label="Descrição do item"
                />
                <button
                  type="button"
                  onClick={() => setProposal("presets", s.proposal.presets.filter((_, i) => i !== n))}
                  aria-label="Remover item do catálogo"
                  className="grid size-11 sm:size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger sm:order-last"
                >
                  <IconClose className="size-4" />
                </button>
                <Select className={`${cell} sm:!min-h-9 !w-auto`} value={x.unit} onChange={(e) => updatePreset(n, { unit: e.target.value })} aria-label="Unidade">
                  {[...new Set([...unitList, x.unit])].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
                <MoneyInput value={x.unitPrice} onChange={(v) => updatePreset(n, { unitPrice: v })} label="Valor padrão" className={`${cellChild} !w-32 sm:[&>input]:!min-h-9`} />
              </div>
              <input className={`input ${cell} sm:!min-h-8 !text-[0.8125rem]`} value={x.detail} onChange={(e) => updatePreset(n, { detail: e.target.value })} placeholder={`Detalhe (ex.: ${dailyDetail(s.costs.dailyHours)})`} aria-label="Detalhe do item" />
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setProposal("presets", DEFAULT_SETTINGS.proposal.presets)}
          className="mt-1 min-h-11 px-1 text-sm text-muted underline-offset-4 hover:text-silver hover:underline sm:mt-3 sm:min-h-0"
        >
          Restaurar catálogo padrão
        </button>
      </Section>

      <Section title="Horas extras e pagamentos">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Horas por diária" hint="O que passar disso, pelos horários do serviço, é hora extra">
            <NumberInput
              value={s.costs.dailyHours}
              onChange={(v) => {
                const hours = v ?? 10;
                // Catálogo com "Diária de até Xh" acompanha a mudança
                setS((prev) => ({
                  ...prev,
                  costs: { ...prev.costs, dailyHours: hours },
                  proposal: { ...prev.proposal, presets: prev.proposal.presets.map((x) => ({ ...x, detail: withDailyHours(x.detail, hours) })) },
                }));
                setSaved(false);
              }}
              fallback={10}
              min={1}
              max={24}
              digits={2}
              suffix="h"
              label="Horas por diária"
            />
          </Field>
          <Field label="Prazo para pagar a equipe" hint="Vencimento dos custos, contado do fim do serviço">
            <NumberInput
              value={s.costs.paymentDays}
              onChange={(v) => {
                setS((prev) => ({ ...prev, costs: { ...prev.costs, paymentDays: v ?? 15 } }));
                setSaved(false);
              }}
              fallback={15}
              min={0}
              max={120}
              digits={3}
              suffix="dias"
              label="Prazo para pagar a equipe"
            />
          </Field>
          <Field label="Meta de margem líquida" hint="Abaixo disso a calculadora, a proposta e o serviço avisam">
            <NumberInput
              value={Math.round(s.costs.targetMargin * 1000) / 10}
              onChange={(v) => {
                setS((prev) => ({ ...prev, costs: { ...prev.costs, targetMargin: (v ?? 19) / 100 } }));
                setSaved(false);
              }}
              fallback={19}
              max={100}
              decimal
              digits={4}
              suffix="%"
              label="Meta de margem líquida"
            />
          </Field>
        </div>
      </Section>

      <Section
        title="Categorias de custo dos serviços"
        action={
          <Button variant="secondary" className="sm:!min-h-9 !px-3" onClick={() => editCats([...cats, { name: "", from: null }])}>
            <IconPlus className="size-4" /> Categoria
          </Button>
        }
      >
        <p className="mb-3 px-1 text-sm text-muted">
          {FIXED_COSTS.join(" e ")} são fixas (escolhem quem recebe). Renomear leva junto os custos já lançados; remover não apaga nenhum custo.
        </p>
        <ul className="space-y-2">
          {cats.map((c, n) => (
            <li key={n} className="flex items-center gap-2">
              <input
                className="input sm:!min-h-9"
                value={c.name}
                onChange={(e) => editCats(cats.map((x, i) => (i === n ? { ...x, name: e.target.value } : x)))}
                placeholder="Ex.: Hospedagem"
                aria-label="Nome da categoria"
              />
              <button
                type="button"
                onClick={() => editCats(cats.filter((_, i) => i !== n))}
                aria-label="Remover categoria"
                className="grid size-11 sm:size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger"
              >
                <IconClose className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      </Section>

      {/* Barra de salvar sempre à mão, mesmo no fim da página */}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-line bg-ink-2/95 p-2.5 backdrop-blur">
        {error ? (
          <span className="mr-auto px-1 text-sm text-danger">{error}</span>
        ) : (
          <span className="mr-auto px-1 text-sm text-muted">{saved ? "Salvo." : dirty ? "Alterações não salvas." : "Tudo salvo."}</span>
        )}
        <Button disabled={!dirty || saving} onClick={save}>
          {saving ? "Salvando…" : "Salvar"}
        </Button>
      </div>
    </div>
  );
}
