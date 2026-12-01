"use client";

import Link from "next/link";
import { useState } from "react";

import type { MonthDetail } from "@/components/admin/MonthStats";
import { Badge, EmptyState, List, Row, Section, statStrip } from "@/components/admin/ui";
import { jobServiceNames, serviceTypeName } from "@/lib/admin/catalog";
import { avgOtherExpense, breakEven, cashForecast, CLIENT_TERM_DAYS, categoryAlerts, jobResults, monthSeries, periodMonths, receivablesAging, revenueMix, shiftMonth, simplesBand, type AgingBucket, type MixRow, type MonthPoint } from "@/lib/admin/finance";
import { formatDate, formatMonth } from "@/lib/admin/labels";
import type { Job, JobCost, Settings, Transaction } from "@/lib/admin/types";

import { brlShort, MarginChart, MixBars, monthShort, MonthsChart, Sparkline } from "./charts";

const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct0 = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });
const monthLong = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
const pct1 = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

type Props = {
  month: string;
  today: string;
  cash: number;
  jobs: Job[];
  costs: JobCost[];
  transactions: Transaction[];
  settings: Settings;
  clientOf: (j: Job) => string;
  clientName: (id: string | null) => string;
  onMonth: (m: string) => void;
  onDetail: (d: MonthDetail) => void;
  onJob: (id: string) => void;
  onClient: (key: string) => void;
  onServiceView: () => void;
};

// Resumo do Financeiro: como está o mês, para onde vai o caixa, quem deve e onde a margem escapa
export function ResumoView(props: Props) {
  const { month, today, jobs, costs, transactions, settings } = props;
  const target = settings.costs.targetMargin;
  const fixedMonthly = settings.costs.fixed.reduce((s, f) => s + f.amount, 0);
  const series = monthSeries(month, 12, jobs, costs, transactions);
  const cur = series[11];
  const prev = series[10];
  const lastYear = monthSeries(shiftMonth(month, -12), 1, jobs, costs, transactions)[0];
  const hasLastYear = lastYear.jobCount > 0 || lastYear.income > 0;
  const hasData = series.some((p) => p.jobCount > 0 || p.income > 0 || p.costs > 0);

  return (
    <>
      <div className={statStrip[4]}>
        <Kpi label="Receita" value={brl0.format(cur.income)} values={series.map((p) => p.income)} delta={money(cur.income, prev.income)} year={hasLastYear ? money(cur.income, lastYear.income) : null} prevMonth={prev.month} onClick={() => props.onDetail("revenue")} />
        <Kpi label="Lucro líquido" value={brl0.format(cur.profit)} tone={cur.profit < 0 ? "bad" : "good"} values={series.map((p) => p.profit)} delta={money(cur.profit, prev.profit)} year={hasLastYear ? money(cur.profit, lastYear.profit) : null} prevMonth={prev.month} onClick={() => props.onDetail("profit")} />
        <Kpi label="Margem líquida" value={cur.margin === null ? "—" : pct1.format(cur.margin)} tone={cur.margin !== null && cur.margin < target ? "bad" : "default"} values={series.map((p) => p.margin)} delta={points(cur.margin, prev.margin)} year={hasLastYear ? points(cur.margin, lastYear.margin) : null} prevMonth={prev.month} onClick={() => props.onDetail("profit")} />
        <Kpi label="Ticket médio" value={cur.ticket === null ? "—" : brl0.format(cur.ticket)} values={series.map((p) => p.ticket)} delta={money(cur.ticket, prev.ticket)} year={hasLastYear ? money(cur.ticket, lastYear.ticket) : null} prevMonth={prev.month} onClick={() => props.onDetail("revenue")} />
      </div>
      <p className="mt-3 px-1 text-[0.8125rem] text-muted">
        {formatMonth(month)}, com as mesmas contas da DRE. A linha embaixo de cada número mostra os últimos 12 meses{hasLastYear ? "" : "; ainda não há o mesmo mês do ano passado para comparar"}.
      </p>

      <Insights {...props} series={series} fixedMonthly={fixedMonthly} target={target} />
      <Forecast {...props} fixedMonthly={fixedMonthly} />
      <Receivables {...props} />

      <Section title="Últimos 12 meses" className="mt-10">
        {hasData ? (
          <>
            <MonthsChart points={series} selected={month} onSelect={props.onMonth} />
            <Legend items={[["bg-accent", "Dinheiro que entra"], ["bg-silver/40", "Custos e imposto"], ["bg-[#8fd6a5]", "Lucro líquido"]]} />
          </>
        ) : (
          <EmptyState title="Ainda sem meses para comparar" text="O gráfico aparece com os serviços registrados." />
        )}
      </Section>

      <Section title="Margem líquida × meta" className="mt-10">
        {series.some((p) => p.margin !== null) ? (
          <>
            <MarginChart points={series} target={target} selected={month} onSelect={props.onMonth} />
            <p className="mt-1 px-1 text-[0.8125rem] text-muted">Ponto vermelho: mês abaixo da meta de {pct0.format(target)} (Configurações). Toque num mês para abrir.</p>
          </>
        ) : (
          <EmptyState title="Sem receita nos últimos 12 meses" />
        )}
      </Section>

      <Mix {...props} fixedMonthly={fixedMonthly} />
    </>
  );
}

// ---------- KPIs ----------

type Delta = { text: string; up: boolean } | null;

// Variação em % (dinheiro); sem base de comparação não mostra nada
function money(cur: number | null, base: number | null): Delta {
  if (cur === null || base === null || base === 0) return null;
  const ch = (cur - base) / Math.abs(base);
  return { text: `${ch >= 0 ? "▲" : "▼"} ${pct0.format(Math.abs(ch))}`, up: ch >= 0 };
}

// Variação em pontos percentuais (margem)
function points(cur: number | null, base: number | null): Delta {
  if (cur === null || base === null) return null;
  const pp = Math.round((cur - base) * 100);
  return { text: `${pp >= 0 ? "▲" : "▼"} ${Math.abs(pp)} p.p.`, up: pp >= 0 };
}

function Kpi(props: { label: string; value: string; tone?: "default" | "good" | "bad"; values: (number | null)[]; delta: Delta; year: Delta; prevMonth: string; onClick: () => void }) {
  const tone = { default: "text-text", good: "text-[#8fd6a5]", bad: "text-danger" }[props.tone ?? "default"];
  const deltaTone = (d: Delta) => (d === null ? "text-muted" : d.up ? "text-[#8fd6a5]" : "text-danger");
  return (
    <button type="button" onClick={props.onClick} className="@container min-w-0 px-3 py-3 text-left transition-colors duration-200 hover:bg-navy-2">
      <span className="block text-[0.8125rem] text-muted">{props.label}</span>
      <span className={`num mt-1 block truncate text-[clamp(0.9375rem,11cqi,1.375rem)] font-semibold tracking-[-0.02em] ${tone}`}>{props.value}</span>
      <span className="num mt-0.5 block truncate text-[0.75rem] text-muted">
        <span className={deltaTone(props.delta)}>{props.delta?.text ?? "—"}</span> vs {monthShort(props.prevMonth).toLowerCase()}
      </span>
      <span className="num block truncate text-[0.75rem] text-muted">
        {props.year ? (
          <>
            <span className={deltaTone(props.year)}>{props.year.text}</span> vs ano passado
          </>
        ) : (
          "Ano passado: sem histórico"
        )}
      </span>
      <Sparkline values={props.values} tone={props.tone === "bad" ? "bad" : props.tone === "good" ? "good" : "accent"} />
    </button>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[0.75rem] text-muted">
      {items.map(([color, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-sm ${color}`} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}

// ---------- Análises em frase ----------

type Insight = { key: string; tone: "good" | "warn" | "bad"; text: React.ReactNode; onClick?: () => void; jobs?: Job[] };

function Insights(props: Props & { series: MonthPoint[]; fixedMonthly: number; target: number }) {
  const { month, jobs, costs, transactions, series, fixedMonthly, target } = props;
  const cur = series[11];
  const year = month.slice(0, 4);
  const list: Insight[] = [];
  const b = (s: string) => <strong className="num font-semibold text-text">{s}</strong>;

  // Concentração de clientes no ano do mês escolhido (mesmos números de Por serviço › No ano)
  const yearResults = jobResults(periodMonths(month, "year"), jobs, costs, fixedMonthly);
  const clients = revenueMix(yearResults, (j) => j.clientId ?? "none");
  if (clients.length > 1) {
    const top = clients[0];
    const top3 = clients.slice(0, 3).reduce((s, c) => s + c.share, 0);
    list.push({
      key: "concentration",
      tone: top.share > 0.5 ? "bad" : top.share > 0.3 ? "warn" : "good",
      text: (
        <>
          {props.clientName(top.key === "none" ? null : top.key)} trouxe {b(pct0.format(top.share))} da receita de {year}
          {clients.length > 3 && <>; os 3 maiores clientes, {b(pct0.format(top3))}</>}.{top.share > 0.3 ? " Depender tanto de um cliente é um risco se ele parar de chamar." : ""}
        </>
      ),
      onClick: () => props.onClient(top.key),
    });
  }

  // Ponto de equilíbrio: quanto faturar para pagar os custos fixos
  const fixedBase = fixedMonthly || avgOtherExpense(series);
  const be = breakEven(series, fixedBase);
  if (be) {
    const ok = cur.revenue >= be.revenue;
    list.push({
      key: "breakeven",
      tone: ok ? "good" : "bad",
      text: (
        <>
          Para pagar {fixedMonthly ? `os custos fixos (${brl0.format(fixedBase)}/mês)` : `as despesas fixas e avulsas (média de ${brl0.format(fixedBase)}/mês nos últimos 3 meses)`} é preciso faturar {b(brl0.format(be.revenue))} no mês, porque de cada R$ 100 sobram {brl0.format(be.contribution * 100)} depois dos custos do serviço e do imposto. Em {monthLong(month)} entrou {b(brl0.format(cur.revenue))}
          {ok ? ", acima do necessário." : `: faltaram ${brl0.format(be.revenue - cur.revenue)}.`}
        </>
      ),
      onClick: () => props.onDetail("revenue"),
    });
  }

  // Faixa do Simples pela receita dos últimos 12 meses (incluindo o mês escolhido)
  const revenue12 = series.reduce((s, p) => s + p.revenue, 0);
  if (revenue12 > 0) {
    const band = simplesBand(revenue12);
    const avg = revenue12 / 12;
    list.push({
      key: "simples",
      tone: band.nextNominal !== null && band.left < avg * 2 ? "warn" : "good",
      text:
        band.nextNominal === null ? (
          <>Receita dos últimos 12 meses: {b(brl0.format(revenue12))}, na última faixa do Simples.</>
        ) : (
          <>
            Receita dos últimos 12 meses: {b(brl0.format(revenue12))}, faixa {band.band} do Simples ({pct1.format(band.nominal)} de tabela). Faltam {b(brl0.format(Math.max(band.left, 0)))} para a faixa {band.band + 1} ({pct1.format(band.nextNominal)}): o imposto sobe aos poucos depois disso.
          </>
        ),
    });
  }

  // Serviços do mês abaixo da meta de margem (mesma conta da tela do serviço: valor − custos − imposto)
  const low = jobResults([month], jobs, costs, 0).filter((r) => r.job.price > 0 && (r.job.price - r.costs - r.tax) / r.job.price < target);
  if (low.length) {
    list.push({
      key: "lowmargin",
      tone: "bad",
      text: (
        <>
          {low.length === 1 ? "1 serviço" : `${low.length} serviços`} de {monthLong(month)} ficaram abaixo da meta de {pct0.format(target)}:
        </>
      ),
      jobs: low.sort((x, y) => (x.job.price - x.costs - x.tax) / x.job.price - (y.job.price - y.costs - y.tax) / y.job.price).map((r) => r.job),
    });
  } else if (cur.jobCount > 0) {
    list.push({ key: "lowmargin", tone: "good", text: <>Todos os serviços de {monthLong(month)} ficaram dentro da meta de margem ({pct0.format(target)}).</> });
  }

  // Categorias de custo acima da média
  for (const a of categoryAlerts(month, jobs, costs, transactions).slice(0, 2)) {
    list.push({
      key: `cat-${a.label}`,
      tone: "warn",
      text: (
        <>
          {a.label}: {b(brl0.format(a.amount))} em {monthLong(month)}, bem acima da média dos 6 meses anteriores ({brl0.format(a.average)}).
        </>
      ),
      onClick: () => props.onDetail("costs"),
    });
  }

  const dot = { good: "bg-[#8fd6a5]", warn: "bg-[#e8c27a]", bad: "bg-danger" };
  const margin = (j: Job) => {
    const r = low.find((x) => x.job.id === j.id);
    return r ? (j.price - r.costs - r.tax) / j.price : 0;
  };
  return (
    <Section title="O que os números dizem" className="mt-10">
      {list.length ? (
        <ul className="divide-y divide-line border-y border-line">
          {list.map((i) => {
            const body = (
              <span className="flex gap-3 text-[0.9375rem] leading-relaxed text-silver">
                <span className={`mt-2 size-2 shrink-0 rounded-full ${dot[i.tone]}`} aria-hidden />
                <span className="min-w-0">{i.text}</span>
              </span>
            );
            return (
              <li key={i.key}>
                {i.onClick ? (
                  <button type="button" onClick={i.onClick} className="block min-h-11 w-full px-2 py-3 text-left transition-colors duration-200 hover:bg-navy-2">
                    {body}
                  </button>
                ) : (
                  <div className="px-2 py-3">{body}</div>
                )}
                {i.jobs && (
                  <ul className="pb-2 pl-7">
                    {i.jobs.slice(0, 5).map((j) => (
                      <li key={j.id}>
                        <button type="button" onClick={() => props.onJob(j.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-[0.875rem] transition-colors duration-200 hover:bg-navy-2">
                          <span className="min-w-0 truncate">
                            {props.clientOf(j)} <span className="text-muted">· {formatDate(j.startsAt)}</span>
                          </span>
                          <Badge tone="bad">{pct0.format(margin(j))}</Badge>
                        </button>
                      </li>
                    ))}
                    {i.jobs.length > 5 && <li className="px-2 py-1 text-[0.8125rem] text-muted">e mais {i.jobs.length - 5}</li>}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="Ainda sem dados para analisar" text="As análises aparecem conforme os serviços e custos são registrados." />
      )}
    </Section>
  );
}

// ---------- Previsão de caixa ----------

function Forecast(props: Props & { fixedMonthly: number }) {
  const f = cashForecast({
    cash: props.cash,
    today: props.today,
    horizons: [30, 60, 90],
    jobs: props.jobs,
    costs: props.costs,
    transactions: props.transactions,
    fixed: props.settings.costs.fixed,
    paymentDays: props.settings.costs.paymentDays,
  });
  const negative = f.points.find((p) => p.balance < 0);
  const lines: { label: string; value: (p: (typeof f.points)[number]) => number; sign: string }[] = [
    { label: "A receber (feitos)", value: (p) => p.receivable, sign: "+" },
    { label: "Agendados", value: (p) => p.scheduled, sign: "+" },
    { label: "A pagar", value: (p) => p.payable, sign: "−" },
    { label: "Custos fixos", value: (p) => p.fixed, sign: "−" },
  ];

  return (
    <Section title="Para onde vai o caixa" className="mt-10">
      <div className="grid grid-cols-3 border-y border-line [&>*+*]:border-l [&>*]:border-line">
        {f.points.map((p) => (
          <div key={p.days} className="@container min-w-0 px-2 py-3 text-center">
            <span className="block text-[0.8125rem] text-muted">Em {p.days} dias</span>
            <span className={`num mt-1 block truncate text-[clamp(0.875rem,13cqi,1.25rem)] font-semibold tracking-[-0.02em] ${p.balance < 0 ? "text-danger" : "text-text"}`}>{brl0.format(p.balance)}</span>
            <span className="num block text-[0.75rem] text-muted">{formatDate(p.date).slice(0, 5)}</span>
          </div>
        ))}
      </div>

      {negative && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-[0.875rem] text-text">
          O caixa pode ficar negativo em até {negative.days} dias ({brl0.format(negative.balance)}). Vale cobrar os atrasados ou segurar custos.
        </p>
      )}

      <table className="mt-3 w-full text-[0.8125rem]">
        <thead>
          <tr className="text-muted">
            <th className="px-1 py-1.5 text-left font-normal">Caixa hoje</th>
            <th colSpan={3} className="num px-1 py-1.5 text-right font-normal">
              {brl0.format(f.start)}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-y border-line">
          {lines.map((l) => (
            <tr key={l.label}>
              <th className="px-1 py-2 text-left font-normal text-muted">
                {l.sign} {l.label}
              </th>
              {f.points.map((p) => (
                <td key={p.days} className="num px-1 py-2 text-right">
                  {l.value(p) ? brlShort.format(l.value(p)) : "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 px-1 text-[0.8125rem] text-muted">
        Caixa de hoje + o que deve entrar − o que deve sair. Cliente paga até {CLIENT_TERM_DAYS} dias depois do fim do serviço; custos no vencimento ou {props.settings.costs.paymentDays} dias depois do serviço; custos fixos no dia 1º, se ainda não lançados.
        {f.overdue > 0 && ` Inclui ${brl0.format(f.overdue)} já vencidos de clientes, contados como se entrassem hoje.`}
      </p>
    </Section>
  );
}

// ---------- Quem me deve ----------

const BUCKETS: { key: AgingBucket; label: string; tone: "good" | "warn" | "bad" }[] = [
  { key: "ok", label: "Em dia", tone: "good" },
  { key: "late30", label: "1 a 30 dias", tone: "warn" },
  { key: "late60", label: "31 a 60 dias", tone: "bad" },
  { key: "late60plus", label: "+ de 60 dias", tone: "bad" },
];

function Receivables(props: Props) {
  const all = receivablesAging(props.jobs, props.today);
  const [bucket, setBucket] = useState<AgingBucket | null>(null);
  const [showAll, setShowAll] = useState(false);
  const total = all.reduce((s, r) => s + r.job.price, 0);
  const filtered = bucket ? all.filter((r) => r.bucket === bucket) : all;
  const shown = showAll ? filtered : filtered.slice(0, 6);
  const toneText = { good: "text-[#8fd6a5]", warn: "text-[#e8c27a]", bad: "text-danger" };

  return (
    <Section title={`Quem me deve${total ? ` · ${brl0.format(total)}` : ""}`} className="mt-10">
      {all.length ? (
        <>
          <div className={statStrip[4]}>
            {BUCKETS.map((b) => {
              const rows = all.filter((r) => r.bucket === b.key);
              const sum = rows.reduce((s, r) => s + r.job.price, 0);
              const active = bucket === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBucket(active ? null : b.key)}
                  className={`@container min-w-0 px-3 py-3 text-center transition-colors duration-200 hover:bg-navy-2 ${active ? "bg-navy-2" : ""}`}
                >
                  <span className="block text-[0.8125rem] text-muted">{b.label}</span>
                  <span className={`num mt-1 block truncate text-[clamp(0.9375rem,11cqi,1.25rem)] font-semibold ${sum ? toneText[b.tone] : "text-muted"}`}>{brl0.format(sum)}</span>
                  <span className="block text-[0.75rem] text-muted">{rows.length === 1 ? "1 serviço" : `${rows.length} serviços`}</span>
                </button>
              );
            })}
          </div>
          {shown.length ? (
            <List striped>
              {shown.map((r) => (
                <Row
                  key={r.job.id}
                  onClick={() => props.onJob(r.job.id)}
                  title={props.clientOf(r.job)}
                  subtitle={`${jobServiceNames(r.job)} · vence ${formatDate(r.dueDate)}`}
                  trailing={
                    <span className="flex flex-col items-end gap-1">
                      <span className="num font-medium">{brl0.format(r.job.price)}</span>
                      <Badge tone={r.bucket === "ok" ? "neutral" : r.bucket === "late30" ? "warn" : "bad"}>{r.lateDays ? `${r.lateDays} dias de atraso` : "No prazo"}</Badge>
                    </span>
                  }
                />
              ))}
            </List>
          ) : (
            <p className="px-1 py-4 text-sm text-muted">Ninguém nesta faixa.</p>
          )}
          {filtered.length > 6 && (
            <button type="button" onClick={() => setShowAll(!showAll)} className="link-chevron mt-2 min-h-11 px-1 text-sm">
              {showAll ? "Mostrar menos" : `Ver todos (${filtered.length})`}
            </button>
          )}
          <p className="mt-2 px-1 text-[0.8125rem] text-muted">Vencimento: {CLIENT_TERM_DAYS} dias depois do último dia do serviço. Ao receber, marque o serviço como Recebido.</p>
        </>
      ) : (
        <EmptyState title="Ninguém te deve agora" text="Todos os serviços já feitos estão marcados como recebidos." />
      )}
    </Section>
  );
}

// ---------- Mix por tipo de serviço e por cliente ----------

// Os 5 maiores e o resto somado em "Outros"
function top5(rows: MixRow[], label: (key: string) => string) {
  const head = rows.slice(0, 5).map((r) => ({ key: r.key, label: label(r.key), revenue: r.revenue, share: r.share }));
  const rest = rows.slice(5);
  if (rest.length) head.push({ key: "others", label: `Outros (${rest.length})`, revenue: rest.reduce((s, r) => s + r.revenue, 0), share: rest.reduce((s, r) => s + r.share, 0) });
  return head;
}

function Mix(props: Props & { fixedMonthly: number }) {
  const year = props.month.slice(0, 4);
  const results = jobResults(periodMonths(props.month, "year"), props.jobs, props.costs, props.fixedMonthly);
  const byType = revenueMix(results, (j) => j.serviceTypeId ?? "none");
  const byClient = revenueMix(results, (j) => j.clientId ?? "none");

  return (
    <Section title={`De onde vem a receita · ${year}`} className="mt-10">
      {results.length ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="mb-1.5 px-1 text-[0.8125rem] text-muted">Por tipo de serviço</h3>
            <MixBars rows={top5(byType, (k) => (k === "none" ? "Sem tipo definido" : serviceTypeName(k)))} onPick={props.onServiceView} />
          </div>
          <div>
            <h3 className="mb-1.5 px-1 text-[0.8125rem] text-muted">Por cliente</h3>
            <MixBars rows={top5(byClient, (k) => props.clientName(k === "none" ? null : k))} onPick={props.onClient} />
          </div>
        </div>
      ) : (
        <EmptyState title={`Nenhum serviço em ${year}`} action={<Link href="/admin/servicos?novo=1" className="link-chevron min-h-11 text-sm">Registrar serviço</Link>} />
      )}
    </Section>
  );
}
