"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronUp as IconUp, Lock as IconLock, LockOpen as IconUnlock, TriangleAlert as IconAlert, X as IconClose } from "lucide-react";

import { parseMoney } from "@/components/admin/job-bits";
import { Button } from "@/components/admin/ui";
import { brl } from "@/lib/admin/labels";
import { roundPrice, type PricingResult } from "@/lib/admin/pricing";

import { pct } from "./bits";

export type Compare = { name: string; result: PricingResult }[];

type Props = {
  result: PricingResult;
  target: number | null;
  onTarget: (v: number | null) => void;
  targetMargin: number; // meta de Configurações
  minimum: number | null; // preço com margem zero
  suggested: number | null; // preço na meta de margem, arredondado
  alerts: string[];
  compare: Compare | null; // cenários A/B
  active: number;
  onActive: (i: number) => void;
  onCreate: () => void;
};

// Saúde da margem: verde na meta, amarelo até metade dela, vermelho abaixo
export function health(margin: number, goal: number) {
  if (margin >= goal) return { label: "Margem saudável", dot: "bg-[#8fd6a5]", text: "text-[#8fd6a5]" };
  if (margin >= goal * 0.5) return { label: "Margem apertada", dot: "bg-amber-300", text: "text-amber-200" };
  return { label: "Margem baixa", dot: "bg-danger", text: "text-danger" };
}

const PARTS = [
  { key: "cost", label: "Custos", color: "bg-silver/70" },
  { key: "taxes", label: "Impostos", color: "bg-amber-300/80" },
  { key: "fees", label: "Taxas", color: "bg-violet-300/80" },
  { key: "profit", label: "Lucro", color: "bg-[#8fd6a5]" },
] as const;

export function ResultPanel(props: Props) {
  const r = props.result;
  const price = r.price;
  const h = health(r.effectiveMargin, props.targetMargin);
  const rounded = price === null ? null : roundPrice(price);
  const base = Math.max(price ?? 0, r.cost + r.taxes + r.fees) || 1;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between gap-2 text-sm text-muted">
          <span>Preço de venda</span>
          {price !== null && (
            <Link href="/admin/configuracoes" title={`Meta de margem: ${pct.format(props.targetMargin)} (muda em Configurações)`} className={`flex items-center gap-1.5 text-xs font-medium ${h.text}`}>
              <span className={`size-2 rounded-full ${h.dot}`} /> {h.label}
            </Link>
          )}
        </div>
        <p className="num mt-1 text-[2.75rem] font-semibold leading-none tracking-[-0.03em]">{price === null ? "—" : brl.format(price)}</p>
        {price === null ? (
          <p className="mt-2 text-sm text-danger">Margem + impostos + taxas chegam a 100%. Baixe algum percentual.</p>
        ) : (
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className={`num font-medium ${r.profit < 0 ? "text-danger" : "text-[#8fd6a5]"}`}>Lucro {brl.format(r.profit)}</span>
            <span className="num text-muted">{pct.format(r.effectiveMargin)} do preço</span>
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <TargetInput target={props.target} price={price} onTarget={props.onTarget} />
          {rounded !== null && price !== null && rounded !== price && props.target === null && (
            <button type="button" onClick={() => props.onTarget(rounded)} className="min-h-9 rounded-full border border-line px-3 text-xs text-silver hover:border-line-strong hover:text-text">
              Arredondar → <span className="num">{brl.format(rounded)}</span>
            </button>
          )}
        </div>
      </div>

      {price !== null && (
        <div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-white/6" role="img" aria-label="Divisão do preço: custos, impostos, taxas e lucro">
            {PARTS.map((part) => (
              <span key={part.key} className={`h-full transition-[width] duration-300 ${part.color}`} style={{ width: `${(Math.max(0, r[part.key]) / base) * 100}%` }} />
            ))}
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            {PARTS.map((part) => (
              <div key={part.key} className="flex items-center gap-2">
                <span className={`size-2 shrink-0 rounded-sm ${part.color}`} />
                <dt className="text-silver">{part.label}</dt>
                <dd className="num ml-auto text-muted">{price ? pct.format(r[part.key] / price) : "—"}</dd>
                <dd className={`num w-28 text-right font-medium ${part.key === "profit" && r.profit < 0 ? "text-danger" : ""}`}>{brl.format(r[part.key])}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <PriceButton label="Preço mínimo" hint="Margem zero: só cobre custos, impostos e taxas" value={props.minimum} onClick={props.onTarget} />
        <PriceButton label="Preço sugerido" hint={`Na meta de ${pct.format(props.targetMargin)} de margem, arredondado`} value={props.suggested} onClick={props.onTarget} accent />
      </div>

      {props.alerts.length > 0 && (
        <ul className="space-y-1.5">
          {props.alerts.map((a) => (
            <li key={a} className="flex gap-2 text-[0.8125rem] leading-snug text-amber-200/90">
              <IconAlert className="mt-0.5 size-3.5 shrink-0" /> {a}
            </li>
          ))}
        </ul>
      )}

      {props.compare && <CompareTable compare={props.compare} active={props.active} onActive={props.onActive} />}

      <Button className="w-full" disabled={price === null} onClick={props.onCreate}>
        Criar proposta com esse preço
      </Button>
    </div>
  );
}

function PriceButton(props: { label: string; hint: string; value: number | null; onClick: (v: number) => void; accent?: boolean }) {
  return (
    <button
      type="button"
      title={`${props.hint}. Clique para cobrar esse valor.`}
      disabled={props.value === null}
      onClick={() => props.value !== null && props.onClick(props.value)}
      className={`rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${props.accent ? "border-accent/30 bg-accent/8 hover:border-accent/60" : "border-line hover:border-line-strong"}`}
    >
      <span className="block text-xs text-muted">{props.label}</span>
      <span className="num block text-sm font-medium">{props.value === null ? "—" : brl.format(props.value)}</span>
    </button>
  );
}

// Preço desejado: a margem se ajusta para chegar nele e fica travada até destravar ou mexer na margem
function TargetInput(props: { target: number | null; price: number | null; onTarget: (v: number | null) => void }) {
  const [text, setText] = useState("");
  useEffect(() => setText(props.target === null ? "" : brl.format(props.target).replace(/^R\$\s?/, "")), [props.target]);
  const commit = () => {
    const v = parseMoney(text);
    if (v > 0 && v !== props.target) props.onTarget(v);
    else if (!v && props.target !== null) props.onTarget(null);
  };
  const locked = props.target !== null;
  return (
    <div className={`flex min-h-9 items-center rounded-full border pl-3 text-sm ${locked ? "border-accent/50 bg-accent/8" : "border-line"}`}>
      <label htmlFor="calc-target" className="whitespace-nowrap text-xs text-muted">
        Cobrar R$
      </label>
      <input
        id="calc-target"
        inputMode="decimal"
        value={text}
        placeholder={props.price === null ? "0" : brl.format(props.price).replace(/^R\$\s?/, "")}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        className="num w-24 bg-transparent px-1.5 py-1 text-right outline-none placeholder:text-muted/60"
      />
      <button
        type="button"
        onClick={() => locked && props.onTarget(null)}
        aria-label={locked ? "Destravar a margem" : "Digite o preço para travar a margem"}
        title={locked ? "Margem ajustada para esse preço. Clique para destravar." : "Digite o preço que quer cobrar: a margem se ajusta e trava"}
        className={`grid size-9 place-items-center rounded-full ${locked ? "text-accent hover:bg-accent/15" : "text-muted"}`}
      >
        {locked ? <IconLock className="size-3.5" /> : <IconUnlock className="size-3.5" />}
      </button>
    </div>
  );
}

function CompareTable(props: { compare: Compare; active: number; onActive: (i: number) => void }) {
  const rows: [string, (r: PricingResult) => string][] = [
    ["Preço", (r) => (r.price === null ? "—" : brl.format(r.price))],
    ["Custo", (r) => brl.format(r.cost)],
    ["Lucro", (r) => brl.format(r.profit)],
    ["Margem", (r) => pct.format(r.effectiveMargin)],
  ];
  const [a, b] = props.compare;
  const diff = a.result.price !== null && b.result.price !== null ? b.result.profit - a.result.profit : null;
  return (
    <div className="rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="px-3 py-2 text-left font-normal">Comparar</th>
            {props.compare.map((s, i) => (
              <th key={s.name} className="px-2 py-1 text-right font-normal">
                <button type="button" onClick={() => props.onActive(i)} className={`rounded-md px-2 py-1 ${i === props.active ? "bg-white/8 font-medium text-text" : "hover:text-text"}`}>
                  {s.name}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, show]) => (
            <tr key={label} className="border-t border-line">
              <td className="px-3 py-1.5 text-silver">{label}</td>
              {props.compare.map((s) => (
                <td key={s.name} className="num px-3 py-1.5 text-right">
                  {show(s.result)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {diff !== null && diff !== 0 && (
        <p className="num border-t border-line px-3 py-2 text-xs text-muted">
          B dá {brl.format(Math.abs(diff))} {diff > 0 ? "a mais" : "a menos"} de lucro que A
        </p>
      )}
    </div>
  );
}

// Celular e tablet: barra fixa com o preço; tocar abre o detalhe
export function MobileResult(props: Props) {
  const [open, setOpen] = useState(false);
  const r = props.result;
  const h = health(r.effectiveMargin, props.targetMargin);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line-strong bg-navy-2/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-left shadow-[0_-10px_30px_rgb(0_0_0/0.35)] backdrop-blur lg:bottom-6 lg:left-auto lg:right-6 lg:w-[22rem] lg:rounded-2xl lg:border lg:pb-3"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">Preço de venda</span>
          <span className="num block text-2xl font-semibold leading-tight tracking-[-0.02em]">{r.price === null ? "—" : brl.format(r.price)}</span>
        </span>
        {r.price !== null && (
          <span className="text-right text-sm">
            <span className={`num flex items-center justify-end gap-1.5 font-medium ${r.profit < 0 ? "text-danger" : "text-[#8fd6a5]"}`}>
              <span className={`size-2 rounded-full ${h.dot}`} /> {brl.format(r.profit)}
            </span>
            <span className="num block text-xs text-muted">lucro · {pct.format(r.effectiveMargin)}</span>
          </span>
        )}
        <IconUp className="size-5 shrink-0 text-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <motion.div key="bg" className="fixed inset-0 z-40 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              key="sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Resultado da calculadora"
              className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-line-strong bg-navy px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-12 sm:mx-auto sm:max-w-lg sm:rounded-t-2xl sm:border-x"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
            >
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="absolute right-2 top-2 grid size-10 place-items-center rounded-full text-muted hover:text-text">
                <IconClose className="size-5" />
              </button>
              <ResultPanel {...props} onCreate={() => (setOpen(false), props.onCreate())} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
