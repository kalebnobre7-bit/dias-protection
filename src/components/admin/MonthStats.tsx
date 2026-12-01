import { brl } from "@/lib/admin/labels";
import type { MonthSummary } from "@/lib/admin/finance";

import { Stat, statStrip } from "./ui";

export type MonthDetail = "revenue" | "receivable" | "costs" | "profit";

// Contexto do número: quanto foi no mês anterior (percentual enganaria com o mês ainda em andamento)
function versus(before: number | undefined): string | undefined {
  return before ? `mês anterior ${brl.format(before)}` : undefined;
}

export function MonthStats({ summary, previous, onOpen }: { summary: MonthSummary; previous?: MonthSummary; onOpen?: (detail: MonthDetail) => void }) {
  const open = (detail: MonthDetail) => (onOpen ? () => onOpen(detail) : undefined);
  const revenue = (s: MonthSummary) => s.revenue + s.otherIncome;
  return (
    <div className={statStrip[4]}>
      <Stat label="Receita bruta" value={brl.format(revenue(summary))} tone="good" hint={versus(previous && revenue(previous))} onClick={open("revenue")} />
      <Stat label="A receber" value={brl.format(summary.receivable)} tone={summary.receivable ? "muted" : "default"} onClick={open("receivable")} />
      <Stat label="Custos" value={brl.format(summary.jobCosts + summary.otherExpense)} onClick={open("costs")} />
      <Stat label="Lucro líquido" value={brl.format(summary.profit)} tone={summary.profit < 0 ? "bad" : "default"} hint={versus(previous?.profit)} onClick={open("profit")} />
    </div>
  );
}
