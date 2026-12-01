import { costCategoryName } from "./labels";
import type { Job, JobCost, Transaction } from "./types";

// Mesmo cálculo da view monthly_summary: orçamentos e cancelados não entram na receita
export const countsAsRevenue = (job: Job) => job.status === "scheduled" || job.status === "done";

export const monthOf = (value: string) => value.slice(0, 7); // "YYYY-MM"

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Quanto do custo já saiu do caixa: tudo se pago, senão só o adiantamento
export const costPaidPart = (c: JobCost) => (c.paid ? c.amount : Math.min(c.advance, c.amount));

export function jobCostTotal(jobId: string, costs: JobCost[]): number {
  return costs.filter((c) => c.jobId === jobId).reduce((sum, c) => sum + c.amount, 0);
}

// Simples Nacional, Anexo III: alíquota nominal e parcela a deduzir por faixa de receita em 12 meses
const ANEXO_III = [
  { limit: 180_000, rate: 0.06, deduction: 0 },
  { limit: 360_000, rate: 0.112, deduction: 9_360 },
  { limit: 720_000, rate: 0.135, deduction: 17_640 },
  { limit: 1_800_000, rate: 0.16, deduction: 35_640 },
  { limit: 3_600_000, rate: 0.21, deduction: 125_640 },
  { limit: Infinity, rate: 0.33, deduction: 648_000 },
];

// Alíquota efetiva = (RBT12 × nominal − parcela a deduzir) ÷ RBT12
export function effectiveTaxRate(rbt12: number): number {
  const band = ANEXO_III.find((b) => rbt12 <= b.limit) ?? ANEXO_III[0];
  return band.deduction === 0 ? band.rate : (rbt12 * band.rate - band.deduction) / rbt12;
}

// RBT12: receita de serviços dos 12 meses anteriores ao mês de apuração
export function rbt12(month: string, jobs: Job[]): number {
  const from = shiftMonth(month, -12);
  return jobs.filter((j) => countsAsRevenue(j) && monthOf(j.startsAt) >= from && monthOf(j.startsAt) < month).reduce((s, j) => s + j.price, 0);
}

export const monthTaxRate = (month: string, jobs: Job[]) => effectiveTaxRate(rbt12(month, jobs));

// Imposto sugerido na planilha de preço: alíquota do Simples pela receita dos últimos 12 meses
export function taxSuggestion(month: string, jobs: Job[]): { rate: number; note: string } {
  const revenue = rbt12(month, jobs);
  const rate = effectiveTaxRate(revenue);
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(revenue);
  const pct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 }).format(rate);
  return { rate, note: `Imposto sugerido: ${pct}, alíquota do Simples (Anexo III) para ${money} faturados nos últimos 12 meses.` };
}

export type MonthSummary = {
  revenue: number;
  receivable: number;
  jobCosts: number;
  otherIncome: number;
  otherExpense: number;
  taxRate: number;
  tax: number; // imposto sobre a receita de serviços do mês
  profit: number; // lucro líquido, já sem o imposto
};

export function monthlySummary(month: string, jobs: Job[], costs: JobCost[], transactions: Transaction[]): MonthSummary {
  const monthJobs = jobs.filter((j) => countsAsRevenue(j) && monthOf(j.startsAt) === month);
  const revenue = monthJobs.reduce((s, j) => s + j.price, 0);
  const receivable = monthJobs.filter((j) => j.paymentStatus === "pending").reduce((s, j) => s + j.price, 0);
  const jobCosts = monthJobs.reduce((s, j) => s + jobCostTotal(j.id, costs), 0);
  const monthTx = transactions.filter((t) => monthOf(t.date) === month);
  const otherIncome = monthTx.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0);
  const otherExpense = monthTx.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0);
  const taxRate = monthTaxRate(month, jobs);
  const tax = revenue * taxRate;
  return { revenue, receivable, jobCosts, otherIncome, otherExpense, taxRate, tax, profit: revenue + otherIncome - jobCosts - otherExpense - tax };
}

export type CategoryTotal = { label: string; amount: number };

const groupSum = (pairs: [string, number][]): CategoryTotal[] => {
  const map = new Map<string, number>();
  for (const [label, amount] of pairs) map.set(label, (map.get(label) ?? 0) + amount);
  return [...map].map(([label, amount]) => ({ label, amount })).filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);
};

// Saídas e entradas do mês por categoria: custos dos serviços + lançamentos avulsos (mesmo nome soma junto)
export function categoryTotals(month: string, jobs: Job[], costs: JobCost[], transactions: Transaction[]): { expense: CategoryTotal[]; income: CategoryTotal[] } {
  const monthJobs = jobs.filter((j) => countsAsRevenue(j) && monthOf(j.startsAt) === month);
  const ids = new Set(monthJobs.map((j) => j.id));
  const monthTx = transactions.filter((t) => monthOf(t.date) === month);
  const txPairs = (kind: Transaction["kind"]) => monthTx.filter((t) => t.kind === kind).map((t): [string, number] => [t.category.trim() || "Sem categoria", t.amount]);
  return {
    expense: groupSum([...costs.filter((c) => ids.has(c.jobId)).map((c): [string, number] => [costCategoryName(c.category), c.amount]), ...txPairs("expense")]),
    income: groupSum([["Serviços", monthJobs.reduce((s, j) => s + j.price, 0)], ...txPairs("income")]),
  };
}

// Meses de um período: o mês, o semestre ou o ano do mês informado
export function periodMonths(month: string, range: "month" | "semester" | "year"): string[] {
  if (range === "month") return [month];
  const [y, m] = month.split("-").map(Number);
  const first = range === "year" ? 1 : m <= 6 ? 1 : 7;
  const count = range === "year" ? 12 : 6;
  return Array.from({ length: count }, (_, i) => `${y}-${String(first + i).padStart(2, "0")}`);
}

export type JobResult = { job: Job; costs: number; tax: number; overhead: number; net: number };

// Resultado de cada serviço: preço − custos − imposto − rateio dos custos fixos do mês (proporcional ao preço)
export function jobResults(months: string[], jobs: Job[], costs: JobCost[], fixedMonthly: number): JobResult[] {
  const out: JobResult[] = [];
  for (const month of months) {
    const monthJobs = jobs.filter((j) => countsAsRevenue(j) && monthOf(j.startsAt) === month);
    const revenue = monthJobs.reduce((s, j) => s + j.price, 0);
    const rate = monthTaxRate(month, jobs);
    for (const job of monthJobs) {
      const c = jobCostTotal(job.id, costs);
      const tax = job.price * rate;
      const overhead = revenue > 0 ? (fixedMonthly * job.price) / revenue : 0;
      out.push({ job, costs: c, tax, overhead, net: job.price - c - tax - overhead });
    }
  }
  return out.sort((a, b) => a.job.startsAt.localeCompare(b.job.startsAt));
}

export type ServiceTotal = { serviceTypeId: string | null; count: number; revenue: number; costs: number; margin: number; net: number };

// Resultados agrupados por tipo de serviço, do mais rentável ao menos
export function serviceTotals(results: JobResult[]): ServiceTotal[] {
  const map = new Map<string | null, ServiceTotal>();
  for (const r of results) {
    const id = r.job.serviceTypeId;
    const row = map.get(id) ?? { serviceTypeId: id, count: 0, revenue: 0, costs: 0, margin: 0, net: 0 };
    row.count += 1;
    row.revenue += r.job.price;
    row.costs += r.costs;
    row.margin += r.job.price - r.costs;
    row.net += r.net;
    map.set(id, row);
  }
  return [...map.values()].sort((a, b) => b.net - a.net);
}

// Caixa: saldo informado + o que entrou menos o que saiu de fato desde a data do saldo
export function cashBalance(opening: number, since: string, jobs: Job[], costs: JobCost[], transactions: Transaction[], until = "9999-12-31"): number {
  const after = (date: string) => (!since || date >= since) && date <= until;
  const jobsById = new Map(jobs.map((j) => [j.id, j]));
  const received = jobs.filter((j) => countsAsRevenue(j) && j.paymentStatus === "paid" && after(j.paidAt || j.startsAt.slice(0, 10))).reduce((s, j) => s + j.price, 0);
  const paidCosts = costs
    .filter((c) => {
      const job = jobsById.get(c.jobId);
      return job && countsAsRevenue(job) && after(job.startsAt.slice(0, 10));
    })
    .reduce((s, c) => s + costPaidPart(c), 0);
  const tx = transactions.filter((t) => t.paid && after(t.date)).reduce((s, t) => s + (t.kind === "income" ? t.amount : -t.amount), 0);
  return opening + received - paidCosts + tx;
}

export type CategoryClientRow = { category: string; total: number; share: number; byClient: Record<string, number> };

// Custos do mês por categoria e cliente ("" = sem cliente), da maior categoria para a menor
export function categoryByClient(month: string, jobs: Job[], costs: JobCost[]): { clients: string[]; rows: CategoryClientRow[]; total: number } {
  const monthJobs = new Map(jobs.filter((j) => countsAsRevenue(j) && monthOf(j.startsAt) === month).map((j) => [j.id, j]));
  const map = new Map<string, Record<string, number>>();
  const clients = new Set<string>();
  let total = 0;
  for (const c of costs) {
    const job = monthJobs.get(c.jobId);
    if (!job || !c.amount) continue;
    const client = job.clientId ?? "";
    const category = costCategoryName(c.category);
    const row = map.get(category) ?? {};
    row[client] = (row[client] ?? 0) + c.amount;
    map.set(category, row);
    clients.add(client);
    total += c.amount;
  }
  const rows = [...map].map(([category, byClient]) => {
    const sum = Object.values(byClient).reduce((s, v) => s + v, 0);
    return { category, byClient, total: sum, share: total ? sum / total : 0 };
  });
  return { clients: [...clients], rows: rows.sort((a, b) => b.total - a.total), total };
}

export type CashMonth = { inflow: number; outflow: number; receivable: number; payable: number };

// Fluxo de caixa do mês: o que entrou e saiu de fato (mesmas regras do cashBalance) e o que ficou pendente
export function cashMonth(month: string, jobs: Job[], costs: JobCost[], transactions: Transaction[]): CashMonth {
  const r: CashMonth = { inflow: 0, outflow: 0, receivable: 0, payable: 0 };
  const jobsById = new Map(jobs.filter(countsAsRevenue).map((j) => [j.id, j]));
  for (const j of jobsById.values()) {
    if (j.paymentStatus === "paid" && monthOf(j.paidAt || j.startsAt) === month) r.inflow += j.price;
    if (j.paymentStatus === "pending" && monthOf(j.startsAt) === month) r.receivable += j.price;
  }
  for (const c of costs) {
    const job = jobsById.get(c.jobId);
    if (!job || monthOf(job.startsAt) !== month) continue;
    r.outflow += costPaidPart(c);
    r.payable += c.amount - costPaidPart(c);
  }
  for (const t of transactions.filter((t) => monthOf(t.date) === month)) {
    if (t.kind === "income") r[t.paid ? "inflow" : "receivable"] += t.amount;
    else r[t.paid ? "outflow" : "payable"] += t.amount;
  }
  return r;
}

// ---------- Resumo (painel do Financeiro) ----------

// Sem prazo de pagamento do cliente nos dados: o combinado é receber até 30 dias depois do fim do serviço
export const CLIENT_TERM_DAYS = 30;

const dayMs = 86_400_000;
const toDay = (value: string) => Date.UTC(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10));
const daysBetween = (a: string, b: string) => Math.round((toDay(b) - toDay(a)) / dayMs);
const plusDays = (day: string, n: number) => new Date(toDay(day) + n * dayMs).toISOString().slice(0, 10);

// Último dia do serviço: o maior dia avulso, senão o término, senão o início
export function jobEndDay(j: Job): string {
  if (j.days.length) return [...j.days].sort().at(-1) ?? j.startsAt.slice(0, 10);
  return (j.endsAt || j.startsAt).slice(0, 10);
}

export type MonthPoint = MonthSummary & {
  month: string;
  jobCount: number;
  income: number; // dinheiro que entra no mês: serviços + entradas avulsas
  costs: number; // custos dos serviços + saídas avulsas (sem o imposto)
  margin: number | null; // lucro líquido ÷ dinheiro que entra; null sem receita
  ticket: number | null; // receita de serviços ÷ quantidade de serviços
};

// Os `count` meses que terminam em `end`, do mais antigo ao mais novo, com as mesmas contas da DRE
export function monthSeries(end: string, count: number, jobs: Job[], costs: JobCost[], transactions: Transaction[]): MonthPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(end, i - count + 1);
    const s = monthlySummary(month, jobs, costs, transactions);
    const jobCount = jobs.filter((j) => countsAsRevenue(j) && monthOf(j.startsAt) === month).length;
    const income = s.revenue + s.otherIncome;
    return { ...s, month, jobCount, income, costs: s.jobCosts + s.otherExpense, margin: income > 0 ? s.profit / income : null, ticket: jobCount ? s.revenue / jobCount : null };
  });
}

export type AgingBucket = "ok" | "late30" | "late60" | "late60plus";
export type Receivable = { job: Job; dueDate: string; lateDays: number; bucket: AgingBucket };

// Quem me deve: serviços já iniciados e não recebidos, pelo atraso sobre o vencimento (fim + 30 dias). Mais atrasado e maior valor primeiro
export function receivablesAging(jobs: Job[], today: string): Receivable[] {
  return jobs
    .filter((j) => countsAsRevenue(j) && j.paymentStatus === "pending" && j.price > 0 && j.startsAt.slice(0, 10) <= today)
    .map((job) => {
      const dueDate = plusDays(jobEndDay(job), CLIENT_TERM_DAYS);
      const lateDays = Math.max(daysBetween(dueDate, today), 0);
      const bucket: AgingBucket = lateDays === 0 ? "ok" : lateDays <= 30 ? "late30" : lateDays <= 60 ? "late60" : "late60plus";
      return { job, dueDate, lateDays, bucket };
    })
    .sort((a, b) => b.lateDays - a.lateDays || b.job.price - a.job.price);
}

export type ForecastPoint = {
  days: number;
  date: string;
  receivable: number; // serviços já feitos e entradas avulsas a receber
  scheduled: number; // serviços que ainda vão acontecer
  payable: number; // custos dos serviços e saídas avulsas a pagar
  fixed: number; // custos fixos dos meses ainda não lançados
  balance: number;
};

export type CashForecast = { start: number; overdue: number; points: ForecastPoint[] };

// Previsão de caixa: o caixa de hoje + o que deve entrar − o que deve sair até cada data.
// Entrada de serviço: fim + 30 dias. Custo: vencimento, ou fim + prazo de pagamento. Atrasado conta como hoje.
// Custo fixo: dia 1º de cada mês, só nos meses em que ainda não foi lançado (mesma regra do botão Lançar)
export function cashForecast(input: {
  cash: number;
  today: string;
  horizons: number[];
  jobs: Job[];
  costs: JobCost[];
  transactions: Transaction[];
  fixed: { description: string; category: string; amount: number }[];
  paymentDays: number;
}): CashForecast {
  const { today } = input;
  const at = (date: string) => (date < today ? today : date);
  const jobsById = new Map(input.jobs.filter(countsAsRevenue).map((j) => [j.id, j]));
  type Move = { date: string; kind: Exclude<keyof ForecastPoint, "days" | "date" | "balance">; amount: number };
  const moves: Move[] = [];
  let overdue = 0;

  for (const j of jobsById.values()) {
    if (j.paymentStatus !== "pending" || !j.price) continue;
    const due = plusDays(jobEndDay(j), CLIENT_TERM_DAYS);
    if (due < today) overdue += j.price;
    moves.push({ date: at(due), kind: j.startsAt.slice(0, 10) <= today ? "receivable" : "scheduled", amount: j.price });
  }
  for (const c of input.costs) {
    const job = jobsById.get(c.jobId);
    const open = c.paid ? 0 : c.amount - costPaidPart(c);
    if (!job || open <= 0) continue;
    moves.push({ date: at(c.dueDate || plusDays(jobEndDay(job), input.paymentDays)), kind: "payable", amount: open });
  }
  for (const t of input.transactions) {
    if (t.paid || !t.amount) continue;
    moves.push({ date: at(t.date), kind: t.kind === "income" ? "receivable" : "payable", amount: t.amount });
  }
  const last = plusDays(today, Math.max(...input.horizons, 0));
  for (let month = monthOf(today); `${month}-01` <= last; month = shiftMonth(month, 1)) {
    const launched = input.transactions.filter((t) => t.kind === "expense" && monthOf(t.date) === month);
    for (const f of input.fixed) {
      if (f.amount <= 0 || launched.some((t) => t.description === f.description.trim() && t.category === f.category)) continue;
      moves.push({ date: at(`${month}-01`), kind: "fixed", amount: f.amount });
    }
  }

  const points = input.horizons.map((days) => {
    const date = plusDays(today, days);
    const p: ForecastPoint = { days, date, receivable: 0, scheduled: 0, payable: 0, fixed: 0, balance: 0 };
    for (const m of moves) if (m.date <= date) p[m.kind] += m.amount;
    p.balance = input.cash + p.receivable + p.scheduled - p.payable - p.fixed;
    return p;
  });
  return { start: input.cash, overdue, points };
}

export type MixRow = { key: string; count: number; revenue: number; net: number; share: number };

// Quanto cada grupo (tipo de serviço, cliente) trouxe de receita, do maior para o menor
export function revenueMix(results: JobResult[], keyOf: (j: Job) => string): MixRow[] {
  const map = new Map<string, MixRow>();
  let total = 0;
  for (const r of results) {
    const key = keyOf(r.job);
    const row = map.get(key) ?? { key, count: 0, revenue: 0, net: 0, share: 0 };
    row.count += 1;
    row.revenue += r.job.price;
    row.net += r.net;
    total += r.job.price;
    map.set(key, row);
  }
  return [...map.values()].map((r) => ({ ...r, share: total ? r.revenue / total : 0 })).sort((a, b) => b.revenue - a.revenue);
}

// Faixa atual do Simples (Anexo III) e quanto falta para a próxima, pela receita dos últimos 12 meses
// (nominal = alíquota da tabela; a efetiva, que é a paga de fato, sobe aos poucos depois do limite)
export function simplesBand(revenue12: number): { band: number; nominal: number; limit: number; left: number; nextNominal: number | null } {
  const i = Math.max(ANEXO_III.findIndex((b) => revenue12 <= b.limit), 0);
  const band = ANEXO_III[i];
  const next = Number.isFinite(band.limit) ? ANEXO_III[i + 1] : undefined;
  return { band: i + 1, nominal: band.rate, limit: band.limit, left: band.limit - revenue12, nextNominal: next?.rate ?? null };
}

// Ponto de equilíbrio: quanto faturar no mês para pagar os custos fixos, pela margem de contribuição
// (receita − custos dos serviços − imposto) ÷ receita dos meses informados
export function breakEven(points: MonthSummary[], fixedMonthly: number): { contribution: number; revenue: number } | null {
  const revenue = points.reduce((s, p) => s + p.revenue, 0);
  const contribution = revenue ? points.reduce((s, p) => s + p.revenue - p.jobCosts - p.tax, 0) / revenue : 0;
  if (!fixedMonthly || contribution <= 0) return null;
  return { contribution, revenue: fixedMonthly / contribution };
}

// Sem custos fixos cadastrados: média das saídas avulsas (aluguel, contador…) dos últimos 3 meses com movimento
export function avgOtherExpense(points: MonthSummary[]): number {
  const active = points.filter((p) => p.revenue || p.otherExpense).slice(-3);
  return active.length ? active.reduce((s, p) => s + p.otherExpense, 0) / active.length : 0;
}

export type CategoryAlert = { label: string; amount: number; average: number };

// Categorias de custo do mês acima de 30% da média dos 6 meses anteriores (e pelo menos R$ 300 a mais); categoria nova fica de fora
export function categoryAlerts(month: string, jobs: Job[], costs: JobCost[], transactions: Transaction[]): CategoryAlert[] {
  const before = Array.from({ length: 6 }, (_, i) => categoryTotals(shiftMonth(month, -i - 1), jobs, costs, transactions).expense);
  if (!before.some((m) => m.length)) return [];
  return categoryTotals(month, jobs, costs, transactions)
    .expense.map((c) => ({ label: c.label, amount: c.amount, average: before.reduce((s, m) => s + (m.find((x) => x.label === c.label)?.amount ?? 0), 0) / 6 }))
    .filter((c) => c.average > 0 && c.amount > c.average * 1.3 && c.amount - c.average >= 300)
    .sort((a, b) => b.amount - b.average - (a.amount - a.average));
}
