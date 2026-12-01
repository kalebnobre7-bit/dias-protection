// Gráficos do Resumo em SVG próprio (sem biblioteca), com as cores da marca e sem animação
import type { MonthPoint } from "@/lib/admin/finance";

// Valores curtos nos gráficos: "R$ 134 mil", sem centavos
export const brlShort = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const pct0 = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });

export const monthShort = (m: string) => {
  const label = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const GOOD = "#8fd6a5"; // mesmo verde do Stat "good"

// Linha fininha de tendência dentro dos cards; null vira buraco
export function Sparkline({ values, tone = "accent" }: { values: (number | null)[]; tone?: "accent" | "good" | "bad" }) {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length < 2) return <div className="h-7" aria-hidden />;
  const min = Math.min(...nums, 0);
  const max = Math.max(...nums, min + 1);
  const w = 100;
  const h = 28;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => h - 2 - ((v - min) / (max - min)) * (h - 4);
  const path = values.reduce((d, v, i) => (v === null ? d : `${d}${d && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`), "");
  const color = tone === "good" ? GOOD : tone === "bad" ? "var(--color-danger)" : "var(--color-accent)";
  const last = values.at(-1);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="mt-2 h-7 w-full" aria-hidden>
      {min < 0 && <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />}
      <path d={path} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {last != null && <circle cx={x(values.length - 1)} cy={y(last)} r={2} fill={color} />}
    </svg>
  );
}

// Dinheiro que entra × custos (barras) e lucro líquido (linha) mês a mês; tocar num mês escolhe o mês
export function MonthsChart({ points, selected, onSelect }: { points: MonthPoint[]; selected: string; onSelect: (m: string) => void }) {
  const W = 360;
  const H = 180;
  const top = 14;
  const bottom = 22;
  const max = Math.max(...points.flatMap((p) => [p.income, p.costs + p.tax, p.profit]), 1);
  const min = Math.min(...points.map((p) => p.profit), 0);
  const y = (v: number) => top + ((max - v) / (max - min)) * (H - top - bottom);
  const col = W / points.length;
  const bar = Math.min(col * 0.32, 12);
  const cx = (i: number) => col * i + col / 2;
  const line = points.map((p, i) => `${i ? "L" : "M"}${cx(i).toFixed(1)},${y(p.profit).toFixed(1)}`).join("");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-manipulation select-none" role="img" aria-label="Dinheiro que entra, custos e lucro dos últimos 12 meses">
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" />
      <line x1={0} x2={W} y1={y(max)} y2={y(max)} stroke="var(--color-line)" strokeDasharray="3 3" />
      <text x={2} y={y(max) - 4} className="fill-muted text-[9px] tabular-nums">
        {brlShort.format(max)}
      </text>
      {points.map((p, i) => (
        <g key={p.month}>
          {p.month === selected && <rect x={col * i + 1} y={top - 6} width={col - 2} height={H - top - bottom + 6} rx={4} className="fill-white/[0.06]" />}
          <rect x={cx(i) - bar - 1} y={y(p.income)} width={bar} height={Math.max(y(0) - y(p.income), 0)} rx={2} fill="var(--color-accent)" opacity={0.85} />
          <rect x={cx(i) + 1} y={y(p.costs + p.tax)} width={bar} height={Math.max(y(0) - y(p.costs + p.tax), 0)} rx={2} fill="var(--color-silver)" opacity={0.35} />
          <text x={cx(i)} y={H - 6} textAnchor="middle" className={`text-[9px] ${p.month === selected ? "fill-text font-semibold" : "fill-muted"}`}>
            {monthShort(p.month)}
          </text>
        </g>
      ))}
      <path d={line} fill="none" stroke={GOOD} strokeWidth={1.75} strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={p.month} cx={cx(i)} cy={y(p.profit)} r={2.5} fill={p.profit < 0 ? "var(--color-danger)" : GOOD} />
      ))}
      {/* Área de toque: a coluna inteira do mês */}
      {points.map((p, i) => (
        <rect key={p.month} x={col * i} y={0} width={col} height={H} fill="transparent" className="cursor-pointer" onClick={() => onSelect(p.month)}>
          <title>{`${monthShort(p.month)}: entrou ${brlShort.format(p.income)}, custos ${brlShort.format(p.costs + p.tax)}, lucro ${brlShort.format(p.profit)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

// Margem líquida mês a mês contra a linha da meta; mês sem receita fica sem ponto
export function MarginChart({ points, target, selected, onSelect }: { points: MonthPoint[]; target: number; selected: string; onSelect: (m: string) => void }) {
  const W = 360;
  const H = 150;
  const top = 14;
  const bottom = 22;
  const values = points.map((p) => p.margin);
  const nums = values.filter((v): v is number => v !== null);
  const max = Math.max(...nums, target, 0.05) + 0.05;
  const min = Math.min(...nums, 0);
  const y = (v: number) => top + ((max - v) / (max - min)) * (H - top - bottom);
  const col = W / points.length;
  const cx = (i: number) => col * i + col / 2;
  const path = values.reduce((d, v, i) => (v === null ? d : `${d}${d && values[i - 1] !== null ? "L" : "M"}${cx(i).toFixed(1)},${y(v).toFixed(1)}`), "");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-manipulation select-none" role="img" aria-label={`Margem líquida dos últimos 12 meses contra a meta de ${pct0.format(target)}`}>
      {min < 0 && <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" />}
      <line x1={0} x2={W} y1={y(target)} y2={y(target)} stroke="#e8c27a" strokeDasharray="4 3" opacity={0.8} />
      <text x={W - 2} y={y(target) - 4} textAnchor="end" className="fill-[#e8c27a] text-[9px]">
        Meta {pct0.format(target)}
      </text>
      {points.map((p, i) => (
        <g key={p.month}>
          {p.month === selected && <rect x={col * i + 1} y={top - 6} width={col - 2} height={H - top - bottom + 6} rx={4} className="fill-white/[0.06]" />}
          <text x={cx(i)} y={H - 6} textAnchor="middle" className={`text-[9px] ${p.month === selected ? "fill-text font-semibold" : "fill-muted"}`}>
            {monthShort(p.month)}
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth={1.75} strokeLinejoin="round" />
      {points.map((p, i) =>
        p.margin === null ? null : (
          <g key={p.month}>
            <circle cx={cx(i)} cy={y(p.margin)} r={3} fill={p.margin < target ? "var(--color-danger)" : GOOD} />
            {p.month === selected && (
              <text x={cx(i)} y={y(p.margin) - 7} textAnchor="middle" className="fill-text text-[9px] font-semibold tabular-nums">
                {pct0.format(p.margin)}
              </text>
            )}
          </g>
        ),
      )}
      {points.map((p, i) => (
        <rect key={p.month} x={col * i} y={0} width={col} height={H} fill="transparent" className="cursor-pointer" onClick={() => onSelect(p.month)}>
          <title>{`${monthShort(p.month)}: margem ${p.margin === null ? "sem receita" : pct0.format(p.margin)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

// Barras horizontais de participação (mix por tipo de serviço e por cliente); cada linha é um botão de 44px
export function MixBars({ rows, onPick }: { rows: { key: string; label: string; revenue: number; share: number }[]; onPick?: (key: string) => void }) {
  const max = Math.max(...rows.map((r) => r.share), 0.01);
  return (
    <ul className="divide-y divide-line border-y border-line">
      {rows.map((r) => {
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-[0.875rem]">
              <span className="truncate">{r.label}</span>
              <span className="num shrink-0 text-silver">
                {brlShort.format(r.revenue)} <span className="text-muted">· {pct0.format(r.share)}</span>
              </span>
            </span>
            <span className="mt-1.5 block h-1.5 rounded-full bg-white/6">
              <span className="block h-full rounded-full bg-accent/70" style={{ width: `${(r.share / max) * 100}%` }} />
            </span>
          </>
        );
        return (
          <li key={r.key}>
            {onPick && r.key !== "others" ? (
              <button type="button" onClick={() => onPick(r.key)} className="block min-h-11 w-full px-2 py-2.5 text-left transition-colors duration-200 hover:bg-navy-2">
                {body}
              </button>
            ) : (
              <div className="min-h-11 px-2 py-2.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
