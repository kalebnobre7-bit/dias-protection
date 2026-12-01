"use client";

import { motion, Reorder, useDragControls } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { ChevronDown as IconChevron, Copy as IconCopy, GripVertical as IconGrip, Plus as IconPlus, Trash2 as IconTrash, TriangleAlert as IconAlert, X as IconClose } from "lucide-react";

import { MoneyInput } from "@/components/admin/job-bits";
import { cell, cellChild, NumberInput } from "@/components/admin/ui";
import { brl } from "@/lib/admin/labels";
import { lineCost, lineQty, lineUnitPrice, PRICING_CATEGORIES, pricingExtra, pricingLine, type ItemHistory } from "@/lib/admin/pricing";
import type { Pricing, PricingCost, PricingExtra } from "@/lib/admin/types";

import { categoryStyle, fold, money, pct, qty } from "./bits";

// Colunas no computador: alça · item · categoria · qtd · dias · valor unit. · total
const COLS = "sm:grid-cols-[1rem_minmax(7rem,1fr)_8.25rem_3.25rem_3.5rem_7.75rem_5.75rem] sm:[grid-template-areas:'grip_name_cat_units_qty_unit_total']";
// Celular: nome e total em cima, categoria e números embaixo
const MOBILE = "grid-cols-[1rem_minmax(0,1fr)_auto] [grid-template-areas:'grip_name_total'_'._fields_fields']";
const SWIPE = 128;

export const cloneIds = (p: Pricing): Pricing => ({ ...p, costs: p.costs.map((c) => ({ ...c, id: crypto.randomUUID(), extras: c.extras.map((e) => ({ ...e, id: crypto.randomUUID() })) })) });

// Substantivo da quantidade: "2 pessoas", "1 veículo", "3 agentes"
function noun(c: PricingCost): [string, string] {
  if (c.category === "Proteção") return ["agente", "agentes"];
  if (/ve[ií]culo|carro|van|blindad/i.test(c.description)) return ["veículo", "veículos"];
  if (c.category === "Transporte") return ["pessoa", "pessoas"];
  return ["un.", "un."];
}

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return narrow;
}

type Props = {
  value: Pricing;
  onChange: (p: Pricing) => void;
  onRemove: (c: PricingCost) => void;
  suggestions: ItemHistory[]; // autocompletar
  averages: Map<string, ItemHistory>; // média por item nos orçamentos (alerta de custo alto)
};

export function CostLines({ value: p, onChange, onRemove, suggestions, averages }: Props) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const [open, setOpen] = useState<string[]>([]);
  const narrow = useNarrow();
  const setCosts = (costs: PricingCost[]) => onChange({ ...p, costs });
  const update = (id: string, patch: Partial<PricingCost>) => setCosts(p.costs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const insertAfter = (id: string | null, line: PricingCost) => {
    const next = [...p.costs];
    next.splice(id ? next.findIndex((c) => c.id === id) + 1 : next.length, 0, line);
    setCosts(next);
    setFocusId(line.id);
  };
  const add = (after: string | null) => insertAfter(after, pricingLine(p, "Outros", "", 1, 0));
  const duplicate = (c: PricingCost) => insertAfter(c.id, { ...c, id: crypto.randomUUID(), extras: c.extras.map((e) => ({ ...e, id: crypto.randomUUID() })) });
  const toggle = (id: string) => setOpen(open.includes(id) ? open.filter((x) => x !== id) : [...open, id]);

  return (
    <div>
      <div className={`hidden gap-x-1 border-b border-line px-1 pb-2 text-xs font-medium text-muted sm:grid ${COLS}`}>
        <span />
        <span className="pl-3">Item</span>
        <span className="pl-1">Categoria</span>
        <span className="text-right" title="Pessoas ou veículos">Qtd</span>
        <span className="text-right" title="Diárias de cada um">Dias</span>
        <span className="pr-3 text-right">Valor unit.</span>
        <span className="text-right">Total</span>
      </div>
      <Reorder.Group as="ul" axis="y" values={p.costs} onReorder={setCosts} className="divide-y divide-line border-b border-line">
        {p.costs.map((c) => (
          <CostRow
            key={c.id}
            c={c}
            open={open.includes(c.id)}
            narrow={narrow}
            autoFocus={focusId === c.id}
            suggestions={suggestions}
            average={averages.get(fold(c.description))}
            onToggle={() => toggle(c.id)}
            onUpdate={(patch) => update(c.id, patch)}
            onEnter={() => add(c.id)}
            onDuplicate={() => duplicate(c)}
            onRemove={() => onRemove(c)}
          />
        ))}
      </Reorder.Group>
      <button type="button" onClick={() => add(null)} className="mt-2 flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-accent hover:bg-accent/10">
        <IconPlus className="size-4" /> Adicionar custo <kbd className="ml-1 hidden rounded border border-line px-1 text-[0.6875rem] font-normal text-muted sm:inline">Enter</kbd>
      </button>
    </div>
  );
}

type RowProps = {
  c: PricingCost;
  open: boolean;
  narrow: boolean;
  autoFocus: boolean;
  suggestions: ItemHistory[];
  average: ItemHistory | undefined;
  onToggle: () => void;
  onUpdate: (patch: Partial<PricingCost>) => void;
  onEnter: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
};

function CostRow({ c, open, narrow, autoFocus, suggestions, average, onToggle, onUpdate, onEnter, onDuplicate, onRemove }: RowProps) {
  const controls = useDragControls();
  const [swiped, setSwiped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const total = lineQty(c) * lineCost(c);
  const extrasSum = c.extras.reduce((s, e) => s + e.amount, 0);
  const unitPrice = lineUnitPrice(c);
  const [one, many] = noun(c);
  // Alerta discreto: custo da linha bem acima da média do item nos orçamentos anteriores
  const above = average && average.count >= 2 && average.average > 0 && lineCost(c) > average.average * 1.3 ? lineCost(c) / average.average - 1 : 0;
  const style = categoryStyle(c.category);
  const updateExtra = (id: string, patch: Partial<PricingExtra>) => onUpdate({ extras: c.extras.map((e) => (e.id === id ? { ...e, ...patch } : e)) });

  // Enter em qualquer campo da linha cria a próxima (Tab continua navegando)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && (e.target as HTMLElement).matches("input:not([type=range]),textarea")) {
      e.preventDefault();
      onEnter();
    }
  };

  return (
    <Reorder.Item value={c} dragListener={false} dragControls={controls} as="li" className={`relative bg-ink ${narrow && (swiped || dragging) ? "overflow-hidden" : ""}`}>
      {narrow && (swiped || dragging) && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: SWIPE }} aria-hidden={!swiped}>
          <button type="button" tabIndex={swiped ? 0 : -1} onClick={() => (setSwiped(false), onDuplicate())} className="flex flex-1 flex-col items-center justify-center gap-1 bg-navy-2 text-xs text-silver">
            <IconCopy className="size-4" /> Duplicar
          </button>
          <button type="button" tabIndex={swiped ? 0 : -1} onClick={onRemove} className="flex flex-1 flex-col items-center justify-center gap-1 bg-danger/85 text-xs font-medium text-ink">
            <IconTrash className="size-4" /> Excluir
          </button>
        </div>
      )}
      <motion.div
        drag={narrow ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: -SWIPE, right: 0 }}
        dragElastic={0.05}
        animate={{ x: narrow && swiped ? -SWIPE : 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 40 }}
        onDragStart={() => setDragging(true)}
        onDragEnd={(_, info) => {
          setDragging(false);
          setSwiped(info.offset.x < -48 || (swiped && info.offset.x < 24));
        }}
        onClickCapture={(e) => {
          if (swiped) {
            e.preventDefault();
            e.stopPropagation();
            setSwiped(false);
          }
        }}
        onKeyDown={onKeyDown}
        className={`group relative grid items-start gap-x-1 gap-y-1 bg-ink px-1 py-1.5 transition-opacity duration-200 focus-within:opacity-100 ${MOBILE} ${COLS} ${total === 0 ? "opacity-55" : ""}`}
      >
        <button
          type="button"
          aria-label="Arrastar para reordenar"
          onPointerDown={(e) => controls.start(e)}
          style={{ touchAction: "none" }}
          className="mt-2.5 grid h-5 w-4 cursor-grab place-items-center text-muted/60 hover:text-text active:cursor-grabbing [grid-area:grip]"
        >
          <IconGrip className="size-4" />
        </button>

        <div className="min-w-0 [grid-area:name]">
          <NameField value={c.description} autoFocus={autoFocus} suggestions={suggestions} onChange={(description) => onUpdate({ description })} onPick={(h) => onUpdate({ description: h.description, category: PRICING_CATEGORIES.includes(h.category) ? h.category : c.category, unitCost: h.unitCost, extras: h.extras.map((e) => ({ ...e, id: crypto.randomUUID() })) })} />
          {/* Conta da linha por extenso + subcustos */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 text-xs text-muted">
            <span className="num">
              {qty(c.units)} {c.units === 1 ? one : many} × {qty(c.qty)} {c.qty === 1 ? "dia" : "dias"} × {money(c.unitCost)}
            </span>
            <button type="button" onClick={onToggle} aria-expanded={open} className={`flex items-center gap-0.5 rounded hover:text-text ${c.extras.length || open ? "" : "sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100"}`}>
              {c.extras.length ? <span className="num">+ {money(extrasSum)} em {c.extras.length === 1 ? "1 subcusto" : `${c.extras.length} subcustos`}</span> : "subcustos e %"}
              <IconChevron className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
            </button>
            {above > 0 && average && (
              <span className="flex items-center gap-1 text-amber-200/90" title={`Média de ${money(Math.round(average.average))} em ${average.count} orçamentos`}>
                <IconAlert className="size-3.5" /> {pct.format(above)} acima da média
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 [grid-area:fields] sm:contents">
          <label className={`relative flex min-h-9 items-center gap-1 self-start rounded-full px-2.5 text-xs font-medium sm:mt-0.5 sm:[grid-area:cat] ${style.className}`}>
            <style.Icon className="size-3.5 shrink-0" />
            <span className="truncate max-sm:sr-only">{c.category}</span>
            <IconChevron className="size-3 shrink-0 opacity-60" />
            <select value={c.category} onChange={(e) => onUpdate({ category: e.target.value })} aria-label="Categoria" className="absolute inset-0 cursor-pointer opacity-0">
              {[...new Set([...PRICING_CATEGORIES, c.category])].map((cat) => (
                <option key={cat}>{cat}</option>
              ))}
            </select>
          </label>
          <NumberInput value={c.units} onChange={(v) => onUpdate({ units: v ?? 1 })} fallback={1} min={1} digits={2} label="Quantidade (pessoas ou veículos)" className={`${cellChild} sm:justify-end sm:[grid-area:units] [&>input]:!min-h-9 [&>input]:!px-1.5 sm:[&>input]:!text-right`} />
          <span className="text-xs text-muted sm:hidden">×</span>
          <NumberInput value={c.qty} onChange={(v) => onUpdate({ qty: v ?? 0 })} fallback={0} digits={3} label="Dias" className={`${cellChild} sm:justify-end sm:[grid-area:qty] [&>input]:!min-h-9 [&>input]:!px-1.5 sm:[&>input]:!text-right`} />
          <span className="text-xs text-muted sm:hidden">×</span>
          <MoneyInput value={c.unitCost} onChange={(v) => onUpdate({ unitCost: v })} label="Valor unitário" className={`${cellChild} !w-28 sm:!w-full sm:[grid-area:unit] [&>input]:!min-h-9 [&>input]:!pl-8`} />
        </div>

        <div className="flex flex-col items-end [grid-area:total]">
          <span className="num whitespace-nowrap py-2 text-sm font-medium">{brl.format(total)}</span>
          {/* Duplicar e excluir aparecem ao passar o mouse; no celular, arrastando a linha para a esquerda */}
          <span className="hidden items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:flex [@media(hover:none)]:opacity-100">
            <button type="button" onClick={onDuplicate} aria-label="Duplicar linha" title="Duplicar" className="grid size-7 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-text">
              <IconCopy className="size-3.5" />
            </button>
            <button type="button" onClick={onRemove} aria-label="Excluir linha" title="Excluir" className="grid size-7 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger">
              <IconTrash className="size-3.5" />
            </button>
          </span>
        </div>

        {open && (
          <div
            className="col-span-full ml-5 mt-1 space-y-2 border-l-2 border-line-strong pb-1 pl-3"
            onKeyDown={(e) => {
              // Enter num subcusto cria outro subcusto, não outra linha
              if (e.key === "Enter" && (e.target as HTMLElement).dataset.extra) {
                e.preventDefault();
                e.stopPropagation();
                onUpdate({ extras: [...c.extras, pricingExtra("", 0)] });
              }
            }}
          >
            {c.extras.map((e) => (
              <div key={e.id} className="flex items-center gap-1">
                <input data-extra="1" className={`input ${cell} !min-h-9 min-w-0 flex-1`} value={e.description} onChange={(ev) => updateExtra(e.id, { description: ev.target.value })} placeholder="Subcusto (ex.: combustível)" aria-label="Descrição do subcusto" />
                <MoneyInput value={e.amount} onChange={(v) => updateExtra(e.id, { amount: v })} label="Valor do subcusto" className={`${cellChild} !w-28 [&>input]:!min-h-9`} />
                <button type="button" onClick={() => onUpdate({ extras: c.extras.filter((x) => x.id !== e.id) })} aria-label="Remover subcusto" className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger">
                  <IconClose className="size-4" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => onUpdate({ extras: [...c.extras, pricingExtra("", 0)] })} className="flex min-h-9 items-center gap-1 text-[0.8125rem] font-medium text-accent">
              <IconPlus className="size-3.5" /> Subcusto
            </button>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
              <span>Só nesta linha:</span>
              {(
                [
                  ["margin", "Margem"],
                  ["taxes", "Impostos"],
                  ["fees", "Taxas"],
                ] as const
              ).map(([key, label]) => (
                <span key={key} className="flex items-center gap-1">
                  {label}
                  <NumberInput value={Math.round(c[key] * 1000) / 10} onChange={(v) => onUpdate({ [key]: (v ?? 0) / 100 })} fallback={0} max={100} decimal digits={4} suffix="%" label={`${label} desta linha`} className="[&>input]:!min-h-9" />
                </span>
              ))}
              <span className="num">Venda {unitPrice === null ? "— rever %" : `${brl.format(unitPrice)} / un.`}</span>
            </div>
          </div>
        )}
      </motion.div>
    </Reorder.Item>
  );
}

// Nome do custo: quebra linha em vez de cortar e sugere itens já usados ("Mot" → Motorista R$ 650)
function NameField(props: { value: string; autoFocus: boolean; suggestions: ItemHistory[]; onChange: (v: string) => void; onPick: (h: ItemHistory) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  const [hi, setHi] = useState(0);
  const q = fold(props.value);
  const matches = q
    ? props.suggestions
        .filter((h) => fold(h.description) !== q && fold(h.description).includes(q))
        .sort((a, b) => Number(fold(b.description).startsWith(q)) - Number(fold(a.description).startsWith(q)))
        .slice(0, 6)
    : [];
  const show = focused && matches.length > 0;

  // Altura acompanha o texto
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [props.value]);

  const pick = (h: ItemHistory) => {
    props.onPick(h);
    setFocused(false);
  };

  return (
    <div className="relative">
      <textarea
        ref={ref}
        rows={1}
        autoFocus={props.autoFocus}
        value={props.value}
        placeholder="Nome do custo"
        aria-label="Nome do custo"
        aria-autocomplete="list"
        aria-expanded={show}
        className={`input ${cell} !min-h-9 resize-none overflow-hidden !py-[0.4375rem] font-medium leading-snug`}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          props.onChange(e.target.value.replace(/\n/g, " "));
          setFocused(true);
          setHi(0);
        }}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setHi((hi + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
          } else if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey && hi > 0)) {
            e.preventDefault();
            e.stopPropagation();
            pick(matches[hi]);
          } else if (e.key === "Escape") setFocused(false);
        }}
      />
      {show && (
        <ul role="listbox" className="absolute left-0 top-full z-30 mt-1 w-[min(22rem,80vw)] overflow-hidden rounded-lg border border-line-strong bg-navy-2 py-1 shadow-[0_10px_30px_rgb(0_0_0/0.45)]">
          {matches.map((h, i) => {
            const s = categoryStyle(h.category);
            return (
              <li key={h.description} role="option" aria-selected={i === hi}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHi(i)}
                  onClick={() => pick(h)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${i === hi ? "bg-white/8" : ""}`}
                >
                  <s.Icon className={`size-3.5 shrink-0 ${s.className.split(" ").find((x) => x.startsWith("text-"))}`} />
                  <span className="min-w-0 flex-1">{h.description}</span>
                  <span className="num text-muted">{money(h.unitCost + h.extras.reduce((t, e) => t + e.amount, 0))}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
