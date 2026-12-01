"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Columns2 as IconCompare, X as IconClose } from "lucide-react";

import { Button, PageHeader } from "@/components/admin/ui";
import { currentMonth, taxSuggestion } from "@/lib/admin/finance";
import { brl } from "@/lib/admin/labels";
import { blankPricing, CALC_PRICING_KEY, itemHistory, marginForPrice, minimumPrice, normalizePricing, pricingResult, roundPrice, withRate } from "@/lib/admin/pricing";
import { useSettings } from "@/lib/admin/settings";
import { useTable } from "@/lib/admin/store";
import type { Pricing } from "@/lib/admin/types";

import { fold, pct, RateControl, Tip } from "./bits";
import { cloneIds, CostLines } from "./CostLines";
import { MobileResult, ResultPanel } from "./ResultPanel";
import { TemplatesMenu } from "./TemplatesMenu";

// target: preço digitado; a margem se ajusta para chegar nele (cálculo reverso)
type Scenario = { pricing: Pricing; target: number | null };
type Draft = { scenarios: Scenario[]; active: number };
type Rate = "margin" | "taxes" | "fees";

// Simulação salva só neste navegador; nada vai para o banco até virar proposta
const DRAFT_KEY = "dias.calc.draft";
const NAMES = ["A", "B"];

const fresh = (taxes: number): Draft => ({ scenarios: [{ pricing: blankPricing(taxes), target: null }], active: 0 });
const solve = (s: Scenario): Scenario => (s.target === null ? s : { ...s, pricing: withRate(s.pricing, "margin", marginForPrice(s.pricing, s.target)) });

function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (!d || !Array.isArray(d.scenarios) || !d.scenarios.length) return null;
    const scenarios = d.scenarios.slice(0, 2).map((s) => ({ pricing: normalizePricing(s.pricing), target: typeof s.target === "number" ? s.target : null }));
    return { scenarios, active: Math.min(Math.max(0, d.active || 0), scenarios.length - 1) };
  } catch {
    return null;
  }
}

export default function CalculatorPage() {
  const router = useRouter();
  const { rows: jobs, loading } = useTable("jobs");
  const { rows: proposals } = useTable("proposals");
  const { rows: clients } = useTable("clients");
  const { settings } = useSettings();
  const tax = taxSuggestion(currentMonth(), jobs);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [round, setRound] = useState(0); // remonta os campos ao trocar a planilha inteira
  const [undo, setUndo] = useState<{ text: string; draft: Draft } | null>(null);
  const timer = useRef(0);

  // Volta a simulação deste navegador; sem ela, planilha em branco com o imposto da faixa assim que os serviços carregam
  useEffect(() => {
    const saved = readDraft();
    if (saved) setDraft(saved);
  }, []);
  useEffect(() => {
    if (!loading) setDraft((d) => d ?? fresh(tax.rate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  useEffect(() => {
    try {
      if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // navegador sem armazenamento: a simulação só não sobrevive ao recarregar
    }
  }, [draft]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Orçamentos do mais recente ao mais antigo: médias por item e autocompletar
  const recent = useMemo(() => proposals.filter((p) => p.pricing).sort((a, b) => b.number.localeCompare(a.number)).flatMap((p) => (p.pricing ? [p.pricing] : [])), [proposals]);
  const averages = useMemo(() => new Map(itemHistory(recent).map((h) => [fold(h.description), h])), [recent]);
  const suggestions = useMemo(() => itemHistory([...recent, ...settings.proposal.pricingTemplates.map((t) => normalizePricing(t.pricing)), blankPricing(0, { days: 1, cars: 1, guards: 1 })]), [recent, settings.proposal.pricingTemplates]);

  if (!draft) {
    return (
      <div>
        <PageHeader title="Calculadora" />
        <p className="text-sm text-muted">Carregando…</p>
      </div>
    );
  }

  const sc = draft.scenarios[draft.active];
  const p = sc.pricing;
  const r = pricingResult(p);
  const goal = settings.costs.targetMargin;
  const atGoal = pricingResult(withRate(p, "margin", goal)).price;

  const remember = (text: string) => {
    window.clearTimeout(timer.current);
    setUndo({ text, draft });
    timer.current = window.setTimeout(() => setUndo(null), 5000);
  };
  const put = (s: Scenario) => setDraft({ ...draft, scenarios: draft.scenarios.map((x, i) => (i === draft.active ? solve(s) : x)) });
  const edit = (pricing: Pricing) => put({ ...sc, pricing });
  // Mexer na margem destrava o preço; impostos e taxas mantêm o preço travado
  const setRate = (key: Rate, v: number) => put({ pricing: withRate(p, key, v), target: key === "margin" ? null : sc.target });
  const restart = () => {
    remember("Planilha recomeçada");
    setDraft(fresh(tax.rate));
    setRound((n) => n + 1);
  };
  const apply = (pricing: Pricing, label: string) => {
    remember(`${label} aplicado`);
    put({ pricing: cloneIds(normalizePricing(pricing)), target: null });
    setRound((n) => n + 1);
  };
  const startCompare = () => setDraft({ scenarios: [sc, { pricing: cloneIds(p), target: sc.target }], active: 1 });
  const closeCompare = () => {
    remember(`Comparação fechada · ficou o ${NAMES[draft.active]}`);
    setDraft({ scenarios: [sc], active: 0 });
  };
  const restore = () => {
    if (!undo) return;
    window.clearTimeout(timer.current);
    setDraft(undo.draft);
    setUndo(null);
    setRound((n) => n + 1);
  };
  const toProposal = () => {
    sessionStorage.setItem(CALC_PRICING_KEY, JSON.stringify(p));
    router.push("/admin/propostas?nova=1");
  };

  // Linhas com % própria deixam o controle geral "misto"
  const badge = (key: Rate) =>
    key === "margin" && sc.target !== null
      ? { text: "pelo preço", title: "Ajustada para chegar no preço digitado. Mexer aqui destrava." }
      : p.costs.some((c) => c[key] !== p[key])
        ? { text: "misto", title: "Algumas linhas têm percentual próprio. Mexer aqui iguala todas." }
        : undefined;

  const alerts = [
    ...(r.price !== null && r.effectiveMargin < goal ? [`Margem de ${pct.format(r.effectiveMargin)}, abaixo da meta de ${pct.format(goal)}`] : []),
    ...p.costs.flatMap((c) => {
      const h = averages.get(fold(c.description));
      const cost = c.unitCost + c.extras.reduce((s, e) => s + e.amount, 0);
      return h && h.count >= 2 && h.average > 0 && cost > h.average * 1.3 ? [`${c.description}: ${pct.format(cost / h.average - 1)} acima da média (${brl.format(Math.round(h.average))})`] : [];
    }),
  ];
  const panel = {
    result: r,
    target: sc.target,
    onTarget: (target: number | null) => put({ ...sc, target }),
    targetMargin: goal,
    minimum: minimumPrice(p),
    suggested: atGoal === null ? null : roundPrice(atGoal),
    alerts,
    compare: draft.scenarios.length > 1 ? draft.scenarios.map((s, i) => ({ name: NAMES[i], result: pricingResult(s.pricing) })) : null,
    active: draft.active,
    onActive: (active: number) => setDraft({ ...draft, active }),
    onCreate: toProposal,
  };

  return (
    <div className="pb-24 xl:pb-0">
      <PageHeader
        title="Calculadora"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {draft.scenarios.length === 1 ? (
              <button type="button" onClick={startCompare} className="flex min-h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-silver hover:border-line-strong hover:text-text">
                <IconCompare className="size-4" /> Comparar A/B
              </button>
            ) : null}
            <TemplatesMenu settings={settings} proposals={proposals} clients={clients} current={p} onApply={apply} />
            <Button variant="secondary" onClick={restart}>
              Recomeçar
            </Button>
          </div>
        }
      />

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start xl:gap-8 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-8">
          {draft.scenarios.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <div role="tablist" aria-label="Cenários" className="flex rounded-lg border border-line p-0.5">
                {draft.scenarios.map((s, i) => {
                  const price = pricingResult(s.pricing).price;
                  return (
                    <button key={NAMES[i]} type="button" role="tab" aria-selected={i === draft.active} onClick={() => panel.onActive(i)} className={`flex min-h-9 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm ${i === draft.active ? "bg-white/10 font-medium text-text" : "text-muted hover:text-text"}`}>
                      Cenário {NAMES[i]} <span className="num text-xs text-muted">{price === null ? "—" : brl.format(price)}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={closeCompare} className="flex min-h-9 items-center gap-1 rounded-md px-2 text-sm text-muted hover:text-text">
                <IconClose className="size-4" /> Fechar comparação
              </button>
            </div>
          )}

          <section aria-label="Custos">
            <CostLines
              key={`${round}-${draft.active}`}
              value={p}
              onChange={edit}
              onRemove={(c) => {
                remember(`“${c.description.trim() || "Linha sem nome"}” excluída`);
                edit({ ...p, costs: p.costs.filter((x) => x.id !== c.id) });
              }}
              suggestions={suggestions}
              averages={averages}
            />
            <div className="mt-3 flex items-baseline justify-between gap-4 px-1 text-sm">
              <span className="text-silver">Custo total</span>
              <span className="num font-semibold">{brl.format(r.cost)}</span>
            </div>
          </section>

          <section aria-labelledby="calc-rates">
            <h2 id="calc-rates" className="mb-3 flex items-center gap-1 text-sm font-medium text-muted">
              Percentuais sobre o preço <Tip text="Margem, impostos e taxas são percentuais do preço de venda e valem para todas as linhas. Uma linha pode ter os seus em “subcustos e %”." />
            </h2>
            <div key={`${round}-${draft.active}`} className="space-y-3">
              <RateControl label="Margem" value={p.margin} money={r.profit} max={60} onChange={(v) => setRate("margin", v)} tip="Lucro sobre o preço de venda" badge={badge("margin")} />
              <RateControl label="Impostos" value={p.taxes} money={r.taxes} max={30} onChange={(v) => setRate("taxes", v)} tip={loading ? undefined : tax.note} badge={badge("taxes")} />
              <RateControl label="Taxas" value={p.fees} money={r.fees} max={20} onChange={(v) => setRate("fees", v)} tip="Maquininha, intermediação, cartão…" badge={badge("fees")} />
            </div>
          </section>
        </div>

        <aside aria-label="Resultado" className="hidden rounded-2xl border border-line bg-navy/60 p-5 xl:sticky xl:top-8 xl:block xl:max-h-[calc(100dvh-4rem)] xl:overflow-y-auto">
          <ResultPanel {...panel} />
        </aside>
      </div>

      <MobileResult {...panel} />

      {undo && (
        <div role="status" className="fixed bottom-28 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-line-strong bg-navy-2 py-1.5 pl-4 pr-1.5 text-sm shadow-[0_10px_30px_rgb(0_0_0/0.45)] xl:bottom-6">
          {undo.text}
          <button type="button" onClick={restore} className="min-h-9 rounded-full px-3 font-medium text-accent hover:bg-accent/15">
            Desfazer
          </button>
        </div>
      )}
    </div>
  );
}
