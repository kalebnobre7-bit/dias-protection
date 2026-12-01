"use client";

import { Car as IconCar, Coffee as IconCoffee, Info as IconInfo, Package as IconPackage, ShieldCheck as IconShield } from "lucide-react";

import { NumberInput } from "@/components/admin/ui";
import { brl } from "@/lib/admin/labels";

export const pct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
export const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
// Valor redondo sem centavos (R$ 650), quebrado com centavos (R$ 12,50)
export const money = (v: number) => (Number.isInteger(v) ? brl0 : brl).format(v);
const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const qty = (v: number) => num.format(v);

// Comparação sem acento e sem caixa ("mot" acha "Motorista", "veic" acha "Veículo")
export const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();

// Cor e ícone de cada categoria da planilha (categoria fora da lista cai em Outros)
export const CATEGORY_STYLE: Record<string, { Icon: typeof IconCar; className: string }> = {
  Proteção: { Icon: IconShield, className: "bg-sky-400/12 text-sky-300" },
  Transporte: { Icon: IconCar, className: "bg-amber-400/12 text-amber-200" },
  Amenidades: { Icon: IconCoffee, className: "bg-emerald-400/12 text-emerald-300" },
  Outros: { Icon: IconPackage, className: "bg-white/8 text-silver" },
};
export const categoryStyle = (c: string) => CATEGORY_STYLE[c] ?? CATEGORY_STYLE.Outros;

// Dica no lugar de subtítulo: ícone "i" que mostra o texto ao passar o mouse ou focar
export function Tip({ text, align = "center" }: { text: string; align?: "center" | "end" | "start" }) {
  const pos = { center: "left-1/2 -translate-x-1/2", end: "right-0", start: "left-0" }[align];
  return (
    <span className="group relative inline-flex align-middle">
      <button type="button" aria-label={text} className="grid size-5 place-items-center rounded-full text-muted hover:text-text focus-visible:text-text">
        <IconInfo className="size-3.5" />
      </button>
      <span role="tooltip" className={`pointer-events-none absolute bottom-full z-30 mb-1.5 w-60 rounded-lg border border-line-strong bg-navy-2 px-3 py-2 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-silver shadow-[0_10px_30px_rgb(0_0_0/0.45)] hidden group-focus-within:block group-hover:block ${pos}`}>
        {text}
      </span>
    </span>
  );
}

// Percentual: slider e campo lado a lado, com o valor em R$ que ele representa
export function RateControl(props: { label: string; value: number; money: number; max: number; onChange: (v: number) => void; tip?: string; badge?: { text: string; title: string } }) {
  const shown = Math.round(props.value * 1000) / 10;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto_6.5rem]">
      <span className="flex items-center gap-1 text-sm text-silver">
        {props.label}
        {props.tip && <Tip text={props.tip} align="start" />}
        {props.badge && <span className="whitespace-nowrap rounded bg-white/8 px-1.5 text-[0.6875rem] text-muted" title={props.badge.title}>{props.badge.text}</span>}
      </span>
      <span className="num text-right text-sm text-muted sm:order-last">{brl.format(props.money)}</span>
      <input
        type="range"
        min={0}
        max={props.max}
        step={0.5}
        value={Math.min(shown, props.max)}
        onChange={(e) => props.onChange(Number(e.target.value) / 100)}
        aria-label={`${props.label} (controle deslizante)`}
        className="h-6 w-full cursor-pointer accent-[var(--color-accent)]"
      />
      <NumberInput value={shown} onChange={(v) => props.onChange((v ?? 0) / 100)} fallback={0} max={100} decimal digits={4} suffix="%" label={props.label} className="[&>input]:!min-h-9" />
    </div>
  );
}
