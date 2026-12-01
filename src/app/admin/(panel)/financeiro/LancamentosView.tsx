"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy as IconCopy, ExternalLink as IconOpen, Plus as IconPlus, Trash2 as IconTrash, X as IconClose } from "lucide-react";

import { DateTile, MoneyInput } from "@/components/admin/job-bits";
import { Badge, Button, Checkbox, EmptyState, SearchBox, Segmented, Select, Stat, Switch } from "@/components/admin/ui";
import { countsAsRevenue, currentMonth, shiftMonth } from "@/lib/admin/finance";
import { brl, costCategoryName, formatDate } from "@/lib/admin/labels";
import { newId, repo } from "@/lib/admin/store";
import type { Client, FinanceCategory, Job, JobCost, Transaction } from "@/lib/admin/types";

// Tudo o que entra e sai num lugar só: lançamentos avulsos, custos dos serviços e o valor dos serviços
type Status = "paid" | "pending" | "late";
type Entry = {
  key: string;
  source: "tx" | "cost" | "job";
  kind: "income" | "expense";
  description: string;
  category: string;
  amount: number;
  date: string;
  status: Status;
  clientId: string | null;
  jobId: string | null;
  tx?: Transaction;
  cost?: JobCost;
};

const PERIODS = { month: "Este mês", last: "Mês passado", "3m": "Últimos 3 meses", "12m": "Últimos 12 meses", all: "Tudo", custom: "Personalizado" } as const;
type Period = keyof typeof PERIODS;
export type EntryFilter = { period: Period; from: string; to: string; kind: "" | "income" | "expense"; status: "" | Status; category: string; client: string; q: string };
const EMPTY: EntryFilter = { period: "month", from: "", to: "", kind: "", status: "", category: "", client: "", q: "" };
// Nome do parâmetro na URL de cada filtro
const PARAMS: Record<keyof EntryFilter, string> = { period: "periodo", from: "de", to: "ate", kind: "tipo", status: "status", category: "categoria", client: "cliente", q: "busca" };
const SAVED = "dias.financeiro.filtro";
const PAGE = 50;
// Totais sem centavos: cabem nos três cartões no celular
const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function readFilter(source: (name: string) => string | null): EntryFilter {
  const f = { ...EMPTY };
  for (const k of Object.keys(PARAMS) as (keyof EntryFilter)[]) {
    const v = source(PARAMS[k]);
    if (v !== null) (f as Record<string, string>)[k] = v;
  }
  if (!(f.period in PERIODS)) f.period = "month";
  if (!["", "income", "expense"].includes(f.kind)) f.kind = "";
  if (!["", "paid", "pending", "late"].includes(f.status)) f.status = "";
  return f;
}

function periodRange(f: EntryFilter): [string, string] {
  const m = currentMonth();
  const end = (month: string) => `${shiftMonth(month, 1)}-01`; // exclusivo
  if (f.period === "month") return [`${m}-01`, end(m)];
  if (f.period === "last") return [`${shiftMonth(m, -1)}-01`, `${m}-01`];
  if (f.period === "3m") return [`${shiftMonth(m, -2)}-01`, end(m)];
  if (f.period === "12m") return [`${shiftMonth(m, -11)}-01`, end(m)];
  if (f.period === "custom") return [f.from || "0000", f.to ? `${f.to}~` : "9999"];
  return ["0000", "9999"];
}

// Ao trocar de aba a URL volta a ficar limpa
export function clearEntryParams() {
  const url = new URL(window.location.href);
  for (const p of [...Object.values(PARAMS), "aba"]) url.searchParams.delete(p);
  window.history.replaceState(window.history.state, "", url);
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function LancamentosView(props: {
  jobs: Job[];
  costs: JobCost[];
  transactions: Transaction[];
  categories: FinanceCategory[];
  clients: Client[];
  today: string;
  onNew: () => void;
  onJob: (id: string) => void;
}) {
  const { jobs, costs, transactions, categories, clients, today } = props;
  const [filter, setFilter] = useState<EntryFilter>(EMPTY);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ text: string; restore: () => Promise<void> } | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Filtro da URL (link compartilhado) ou o último usado neste aparelho
  useEffect(() => {
    const url = new URLSearchParams(window.location.search);
    if (Object.values(PARAMS).some((p) => url.has(p))) setFilter(readFilter((n) => url.get(n)));
    else {
      try {
        const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Record<string, string> | null;
        if (saved) setFilter(readFilter((n) => saved[n] ?? null));
      } catch {
        // sem armazenamento: começa no mês atual
      }
    }
    setReady(true);
  }, []);

  // Filtro vai para a URL e fica lembrado
  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    const saved: Record<string, string> = {};
    for (const k of Object.keys(PARAMS) as (keyof EntryFilter)[]) {
      url.searchParams.delete(PARAMS[k]);
      if (filter[k] !== EMPTY[k]) {
        url.searchParams.set(PARAMS[k], filter[k]);
        saved[PARAMS[k]] = filter[k];
      }
    }
    url.searchParams.set("aba", "lancamentos");
    window.history.replaceState(window.history.state, "", url);
    try {
      localStorage.setItem(SAVED, JSON.stringify(saved));
    } catch {
      // sem armazenamento: fica só na URL
    }
  }, [filter, ready]);

  const entries = useMemo(() => {
    const statusOf = (paid: boolean, date: string): Status => (paid ? "paid" : date && date < today ? "late" : "pending");
    const jobById = new Map(jobs.map((j) => [j.id, j]));
    const list: Entry[] = transactions.map((t) => ({ key: `tx:${t.id}`, source: "tx", kind: t.kind, description: t.description, category: t.category, amount: t.amount, date: t.date, status: statusOf(t.paid, t.date), clientId: null, jobId: null, tx: t }));
    for (const c of costs) {
      const job = jobById.get(c.jobId);
      if (!job || !countsAsRevenue(job)) continue;
      const date = c.dueDate || job.startsAt.slice(0, 10);
      list.push({ key: `cost:${c.id}`, source: "cost", kind: "expense", description: c.description || costCategoryName(c.category), category: costCategoryName(c.category), amount: c.amount, date, status: statusOf(c.paid, date), clientId: job.clientId, jobId: job.id, cost: c });
    }
    for (const j of jobs) {
      if (!countsAsRevenue(j) || !j.price) continue;
      const date = j.paidAt || j.startsAt.slice(0, 10);
      const client = clients.find((c) => c.id === j.clientId)?.name;
      list.push({ key: `job:${j.id}`, source: "job", kind: "income", description: client ? `Serviço · ${client}` : "Serviço", category: "Serviços", amount: j.price, date, status: statusOf(j.paymentStatus === "paid", date), clientId: j.clientId, jobId: j.id });
    }
    return list.sort((a, b) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description));
  }, [jobs, costs, transactions, clients, today]);

  const [from, to] = periodRange(filter);
  const q = fold(filter.q.trim());
  const visible = entries.filter(
    (e) =>
      e.date >= from &&
      e.date < to &&
      (!filter.kind || e.kind === filter.kind) &&
      (!filter.status || e.status === filter.status) &&
      (!filter.category || e.category === filter.category) &&
      (!filter.client || e.clientId === filter.client) &&
      (!q || fold(`${e.description} ${e.category} ${formatDate(e.date)} ${brl.format(e.amount)}`).includes(q)),
  );
  const totalIn = visible.reduce((s, e) => s + (e.kind === "income" ? e.amount : 0), 0);
  const totalOut = visible.reduce((s, e) => s + (e.kind === "expense" ? e.amount : 0), 0);
  const categoryOptions = [...new Set(entries.map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const clientOptions = clients.filter((c) => entries.some((e) => e.clientId === c.id)).sort((a, b) => a.name.localeCompare(b.name));
  const active = (Object.keys(EMPTY) as (keyof EntryFilter)[]).some((k) => k !== "period" && filter[k] !== EMPTY[k]);
  const picked = visible.filter((e) => selected.has(e.key) && e.source !== "job");
  const page = visible.slice(0, shown);

  const set = (patch: Partial<EntryFilter>) => {
    setFilter((f) => ({ ...f, ...patch }));
    setShown(PAGE);
  };

  // Desfazer some sozinho em 5 segundos
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 5000);
    return () => window.clearTimeout(t);
  }, [undo]);

  // Excluir sem perguntar: guarda as linhas e oferece desfazer
  const remove = async (list: Entry[]) => {
    const txs = list.flatMap((e) => (e.tx ? [e.tx] : []));
    const cs = list.flatMap((e) => (e.cost ? [e.cost] : []));
    setOpen(null);
    setSelected(new Set());
    await Promise.all([repo.removeMany("transactions", txs.map((t) => t.id)), repo.removeMany("jobCosts", cs.map((c) => c.id))]);
    setUndo({
      text: list.length === 1 ? "Lançamento excluído" : `${list.length} lançamentos excluídos`,
      restore: async () => {
        await Promise.all([repo.upsertMany("transactions", txs), repo.upsertMany("jobCosts", cs)]);
      },
    });
  };

  // Mesma mudança em vários: status e data valem para tudo; categoria só para os avulsos
  const bulk = async (patch: { paid?: boolean; date?: string; category?: string }) => {
    const txs = picked.flatMap((e) => (e.tx ? [{ ...e.tx, ...(patch.paid !== undefined && { paid: patch.paid }), ...(patch.date && { date: patch.date }), ...(patch.category && { category: patch.category }) }] : []));
    const cs = picked.flatMap((e) => (e.cost ? [{ ...e.cost, ...(patch.paid !== undefined && { paid: patch.paid }), ...(patch.date && { dueDate: patch.date }) }] : []));
    await Promise.all([repo.upsertMany("transactions", txs), repo.upsertMany("jobCosts", cs)]);
  };

  const duplicate = async (e: Entry) => {
    const createdAt = new Date().toISOString();
    if (e.tx) await repo.upsert("transactions", { ...e.tx, id: newId(), description: `${e.tx.description} (cópia)`, createdAt });
    if (e.cost) await repo.upsert("jobCosts", { ...e.cost, id: newId(), createdAt });
  };

  // Atalhos: N novo, / busca, Esc fecha a linha aberta ou limpa a seleção (com janela aberta, o Esc é dela)
  const keys = useRef({ open, selected, onNew: props.onNew });
  keys.current = { open, selected, onNew: props.onNew };
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || document.querySelector('[role="dialog"]')) return;
      const typing = ev.target instanceof HTMLElement && ev.target.closest("input,textarea,select,[contenteditable]");
      if (ev.key === "Escape") {
        if (keys.current.open) setOpen(null);
        else if (keys.current.selected.size) setSelected(new Set());
        return;
      }
      if (typing) return;
      if (ev.key === "n" || ev.key === "N") {
        ev.preventDefault();
        keys.current.onNew();
      } else if (ev.key === "/") {
        ev.preventDefault();
        searchRef.current?.querySelector("input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = (key: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const selectable = page.filter((e) => e.source !== "job");
  const allPicked = selectable.length > 0 && selectable.every((e) => selected.has(e.key));

  return (
    <>
      <div ref={searchRef}>
        <SearchBox value={filter.q} onChange={(v) => set({ q: v })} placeholder="Buscar  ( / )" />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Select aria-label="Período" value={filter.period} onChange={(e) => set({ period: e.target.value as Period })}>
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <option key={p} value={p}>
              {PERIODS[p]}
            </option>
          ))}
        </Select>
        <Select aria-label="Tipo" value={filter.kind} onChange={(e) => set({ kind: e.target.value as EntryFilter["kind"] })}>
          <option value="">Entradas e saídas</option>
          <option value="income">Só entradas</option>
          <option value="expense">Só saídas</option>
        </Select>
        <Select aria-label="Status" value={filter.status} onChange={(e) => set({ status: e.target.value as EntryFilter["status"] })}>
          <option value="">Qualquer status</option>
          <option value="paid">Pago</option>
          <option value="pending">Pendente</option>
          <option value="late">Atrasado</option>
        </Select>
        <Select aria-label="Categoria" value={filter.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">Todas as categorias</option>
          {categoryOptions.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Select aria-label="Cliente" value={filter.client} onChange={(e) => set({ client: e.target.value })}>
          <option value="">Todos os clientes</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        {active ? (
          <Button variant="ghost" onClick={() => set({ ...EMPTY, period: filter.period, from: filter.from, to: filter.to })}>
            <IconClose className="size-4" /> Limpar filtros
          </Button>
        ) : (
          <span className="max-lg:hidden" />
        )}
        {filter.period === "custom" && (
          <>
            <input className="input" type="date" aria-label="De" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
            <input className="input" type="date" aria-label="Até" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
          </>
        )}
      </div>

      <div className="mb-4 grid grid-cols-3 border-y border-line [&>*]:border-line [&>*:nth-child(n+2)]:border-l">
        <Stat label="Entradas" value={brl0.format(totalIn)} tone="good" onClick={() => set({ kind: filter.kind === "income" ? "" : "income" })} />
        <Stat label="Saídas" value={brl0.format(totalOut)} tone="bad" onClick={() => set({ kind: filter.kind === "expense" ? "" : "expense" })} />
        <Stat label="Resultado" value={brl0.format(totalIn - totalOut)} tone={totalIn - totalOut < 0 ? "bad" : "default"} />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={entries.length ? "Nada com esses filtros" : "Nenhum lançamento ainda"}
          action={
            entries.length && active ? (
              <Button variant="secondary" onClick={() => set({ ...EMPTY, period: filter.period, from: filter.from, to: filter.to })}>
                Limpar filtros
              </Button>
            ) : (
              <Button onClick={props.onNew}>
                <IconPlus className="size-4" /> Novo lançamento
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3 px-2">
            <Checkbox checked={allPicked} onChange={(v) => setSelected(v ? new Set([...selected, ...selectable.map((e) => e.key)]) : new Set())} label={<span className="text-muted">{visible.length} lançamento{visible.length === 1 ? "" : "s"}</span>} />
            <Button variant="ghost" className="max-sm:hidden sm:!min-h-9 !px-3" onClick={props.onNew} title="Novo lançamento (N)">
              <IconPlus className="size-4" /> Novo
            </Button>
          </div>
          <ul className="divide-y divide-line border-y border-line [&>li:nth-child(even)]:bg-white/[0.035]">
            {page.map((e) => (
              <li key={e.key}>
                <div className="flex min-h-14 items-center gap-1 pl-2">
                  {e.source === "job" ? (
                    <span className="w-6 shrink-0" />
                  ) : (
                    <Checkbox checked={selected.has(e.key)} onChange={() => toggle(e.key)} label={<span className="sr-only">Selecionar {e.description}</span>} className="w-6 shrink-0" />
                  )}
                  <button
                    type="button"
                    aria-expanded={e.source === "job" ? undefined : open === e.key}
                    onClick={() => (e.source === "job" && e.jobId ? props.onJob(e.jobId) : setOpen(open === e.key ? null : e.key))}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 pr-2 text-left transition-colors duration-200 hover:bg-navy-2"
                  >
                    <DateTile value={`${e.date}T00:00`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.description || "Sem descrição"}</span>
                      <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">{e.category || "Sem categoria"}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className={`num font-medium ${e.kind === "income" ? "text-[#8fd6a5]" : "text-danger"}`}>
                        {e.kind === "income" ? "+" : "−"} {brl.format(e.amount)}
                      </span>
                      {e.status !== "paid" && <Badge tone={e.status === "late" ? "bad" : "warn"}>{e.status === "late" ? "Atrasado" : e.kind === "income" ? "A receber" : "A pagar"}</Badge>}
                    </span>
                  </button>
                </div>
                {open === e.key && <InlineEditor key={e.key} entry={e} categories={categories} onDuplicate={() => duplicate(e)} onRemove={() => remove([e])} onJob={props.onJob} />}
              </li>
            ))}
          </ul>
          {visible.length > shown && (
            <div className="mt-3 text-center">
              <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>
                Mostrar mais ({visible.length - shown})
              </Button>
            </div>
          )}
        </>
      )}

      {/* Botão flutuante no celular; some enquanto a barra de seleção está aberta */}
      {!picked.length && (
      <button
        type="button"
        onClick={props.onNew}
        aria-label="Novo lançamento"
        className={`fixed right-4 z-30 grid size-14 place-items-center rounded-full bg-text text-ink shadow-[0_10px_30px_rgb(0_0_0/0.45)] transition-transform active:scale-95 bottom-5 sm:hidden`}
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <IconPlus className="size-6" />
      </button>
      )}

      {picked.length > 0 && <BulkBar count={picked.length} hasTx={picked.some((e) => e.source === "tx")} categories={categories} onApply={bulk} onRemove={() => remove(picked)} onClear={() => setSelected(new Set())} />}

      {undo && (
        <div role="status" className={`fixed left-1/2 z-40 flex whitespace-nowrap -translate-x-1/2 items-center gap-3 rounded-full border border-line-strong bg-navy-2 py-1.5 pl-4 pr-1.5 text-sm shadow-[0_10px_30px_rgb(0_0_0/0.45)] ${picked.length ? "bottom-32 sm:bottom-20" : "bottom-24 sm:bottom-6"}`}>
          {undo.text}
          <button
            type="button"
            className="min-h-9 rounded-full px-3 font-medium text-accent hover:bg-accent/10"
            onClick={async () => {
              const { restore } = undo;
              setUndo(null);
              await restore();
            }}
          >
            Desfazer
          </button>
        </div>
      )}
    </>
  );
}

// Edição na própria linha: texto e valor salvam ao sair do campo; o resto salva na hora
function InlineEditor(props: { entry: Entry; categories: FinanceCategory[]; onDuplicate: () => void; onRemove: () => void; onJob: (id: string) => void }) {
  const { entry: e } = props;
  const original = e.tx ?? e.cost;
  const [draft, setDraft] = useState(original);
  const saved = useRef(original);
  const latest = useRef(draft);
  latest.current = draft;

  const commit = (next = latest.current) => {
    if (!next || JSON.stringify(next) === JSON.stringify(saved.current)) return;
    saved.current = next;
    if (e.tx) void repo.upsert("transactions", next as Transaction);
    else void repo.upsert("jobCosts", next as JobCost);
  };
  const change = <T extends Transaction | JobCost>(patch: Partial<T>, now = false) => {
    const next = { ...(latest.current as T), ...patch };
    setDraft(next);
    latest.current = next;
    if (now) commit(next);
  };
  if (!draft) return null;
  const tx = e.tx ? (draft as Transaction) : null;
  const cost = e.cost ? (draft as JobCost) : null;
  const options = tx ? props.categories.filter((c) => c.kind === "both" || c.kind === tx.kind).map((c) => c.name) : [];
  if (tx?.category && !options.includes(tx.category)) options.unshift(tx.category);

  return (
    <div className="grid gap-3 border-t border-line bg-ink-2 px-3 py-4 sm:grid-cols-2 lg:grid-cols-4" onBlur={() => commit()}>
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-[0.8125rem] text-silver">Descrição</span>
        <input className="input" value={draft.description} onChange={(ev) => change({ description: ev.target.value })} onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()} />
      </label>
      <label className="block">
        <span className="mb-1 block text-[0.8125rem] text-silver">Valor</span>
        <MoneyInput value={draft.amount} onChange={(v) => change({ amount: v })} className="!max-w-none" />
      </label>
      <label className="block">
        <span className="mb-1 block text-[0.8125rem] text-silver">{cost ? "Vencimento" : "Data"}</span>
        <input className="input" type="date" value={tx ? tx.date : (cost?.dueDate ?? "")} onChange={(ev) => (tx ? change<Transaction>({ date: ev.target.value }, true) : change<JobCost>({ dueDate: ev.target.value }, true))} />
      </label>
      {tx && (
        <>
          <div className="block">
            <span className="mb-1 block text-[0.8125rem] text-silver">Tipo</span>
            <Segmented
              value={tx.kind}
              onChange={(v) => change<Transaction>({ kind: v }, true)}
              options={[
                { value: "expense", label: "Saída" },
                { value: "income", label: "Entrada" },
              ]}
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-[0.8125rem] text-silver">Categoria</span>
            <Select value={tx.category} onChange={(ev) => change<Transaction>({ category: ev.target.value }, true)}>
              <option value="">Sem categoria</option>
              {options.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </label>
        </>
      )}
      <div className="flex items-end">
        <Switch compact checked={draft.paid} onChange={(v) => change({ paid: v }, true)} label={e.kind === "income" ? "Recebido" : "Pago"} />
      </div>
      <div className="flex flex-wrap items-end justify-end gap-1 sm:col-span-2 lg:col-span-4">
        {e.jobId && (
          <Button variant="ghost" className="sm:!min-h-9 !px-3" onClick={() => props.onJob(e.jobId!)}>
            <IconOpen className="size-4" /> Abrir serviço
          </Button>
        )}
        <Button variant="ghost" className="sm:!min-h-9 !px-3" onClick={props.onDuplicate}>
          <IconCopy className="size-4" /> Duplicar
        </Button>
        <Button variant="danger" className="sm:!min-h-9 !px-3" onClick={props.onRemove}>
          <IconTrash className="size-4" /> Excluir
        </Button>
      </div>
    </div>
  );
}

// Barra presa embaixo da tela quando há lançamentos marcados
function BulkBar(props: { count: number; hasTx: boolean; categories: FinanceCategory[]; onApply: (patch: { paid?: boolean; date?: string; category?: string }) => void; onRemove: () => void; onClear: () => void }) {
  return (
    <div className="sticky bottom-0 z-30 -mx-4 mt-4 border-t border-line-strong bg-navy/95 px-4 py-3 backdrop-blur-md md:mx-0 md:rounded-t-xl md:border-x" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm font-medium">
          {props.count} selecionado{props.count === 1 ? "" : "s"}
        </span>
        {/* No celular os três campos ficam numa linha própria, embaixo */}
        <div className="order-last grid w-full grid-cols-3 gap-2 sm:order-none sm:flex sm:w-auto">
        <Select aria-label="Status dos selecionados" value="" onChange={(e) => e.target.value && props.onApply({ paid: e.target.value === "paid" })} className="sm:!min-h-9">
          <option value="">Status…</option>
          <option value="paid">Pago</option>
          <option value="pending">Pendente</option>
        </Select>
        <input className="input min-w-0 sm:!w-auto sm:!min-h-9" type="date" aria-label="Data dos selecionados" value="" onChange={(e) => e.target.value && props.onApply({ date: e.target.value })} />
        {props.hasTx && (
          <Select aria-label="Categoria dos selecionados" value="" onChange={(e) => e.target.value && props.onApply({ category: e.target.value })} className="sm:!min-h-9">
            <option value="">Categoria…</option>
            {props.categories.map((c) => (
              <option key={c.id}>{c.name}</option>
            ))}
          </Select>
        )}
        </div>
        <Button variant="danger" className="sm:!min-h-9 !px-3" onClick={props.onRemove} aria-label="Excluir selecionados">
          <IconTrash className="size-4" />
        </Button>
        <Button variant="ghost" className="sm:!min-h-9 !px-3" onClick={props.onClear} aria-label="Limpar seleção">
          <IconClose className="size-4" />
        </Button>
      </div>
    </div>
  );
}
