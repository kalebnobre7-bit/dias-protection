"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check as IconCheck, Copy as IconCopy, CopyPlus as IconDuplicate, FileCheck as IconDocClosed, FileText as IconDoc, Minus as IconMinus, Plus as IconPlus, Send as IconSend, Sparkles as IconMagic, X as IconClose } from "lucide-react";

import { DateRangePicker } from "@/components/admin/DateRangePicker";
import { FreelanceForm } from "@/components/admin/FreelanceForm";
import { ClientPreferences, MoneyInput, NumberTile } from "@/components/admin/job-bits";
import { PricingCalculator } from "@/components/admin/PricingCalculator";
import { RiskEditor } from "@/components/admin/RiskEditor";
import { ShareLinks } from "@/components/admin/ShareLinks";
import {
  Avatar,
  Badge,
  Button,
  ChipSelect,
  DaysField,
  DeleteButton,
  EmptyState,
  Field,
  List,
  NumberInput,
  PageHeader,
  Row,
  SearchBox,
  Section,
  Select,
  Segmented,
  Sheet,
  Skeleton,
  Switch,
  TextArea,
  useForm,
  cell,
  cellChild,
} from "@/components/admin/ui";
import { proposalServiceName, proposalServiceOptions, vehicleCategoryName } from "@/lib/admin/catalog";
import { available, brl, byRank, formatDate, proposalStatusLabel, proposalStatusTone, starsText } from "@/lib/admin/labels";
import { currentMonth, taxSuggestion } from "@/lib/admin/finance";
import { blankPricing, CALC_PRICING_KEY, normalizePricing, pricingJobCosts, syncPricingItems } from "@/lib/admin/pricing";
import { riskTextsToTranslate, textsToTranslate } from "@/lib/admin/proposal-i18n";
import { blankRisk, normalizeRisk } from "@/lib/admin/risk";
import {
  blankProposal,
  daysText,
  duplicateProposal,
  itemTotal,
  jobFromProposal,
  mergeScopeItems,
  onlyDigits,
  periodText,
  proposalFromJob,
  proposalFromRequest,
  proposalText,
  proposalTotals,
  scopeDays,
  scopeItems,
  scopeSummary,
} from "@/lib/admin/proposals";
import { useSettings } from "@/lib/admin/settings";
import { newId, openAfter, repo, useRemembered, useTable } from "@/lib/admin/store";
import { clientScoreText, clientScores } from "@/lib/admin/survey";
import type { Job, JobCost, Pricing, Proposal, ProposalItem, ProposalStatus, ScheduleItem, SiteRequest } from "@/lib/admin/types";
import { whatsappUrl } from "@/lib/order";
import { getBrowserClient } from "@/lib/supabase";

type Filter = "all" | "open" | ProposalStatus;
const NEW_CLIENT = "__novo";

// Aceita (pelo Status, pelo botão ou pelo link) → serviço agendado com o valor fechado e os custos da planilha a pagar
async function ensureJob(saved: Proposal, jobs: Job[], jobCosts: JobCost[]): Promise<string> {
  const total = proposalTotals(saved).total;
  const existing = jobs.find((j) => j.id === saved.jobId);
  const jobId = existing?.id ?? newId();
  if (!existing) await repo.upsert("jobs", jobFromProposal(saved, jobId));
  else if (existing.status === "quote") await repo.upsert("jobs", { ...existing, status: "scheduled", price: total });
  if (saved.pricing && !jobCosts.some((c) => c.jobId === jobId)) await repo.replaceJobCosts(jobId, pricingJobCosts(saved.pricing, jobId));
  return jobId;
}

export default function ProposalsPage() {
  const { rows, loading } = useTable("proposals");
  const { rows: clients } = useTable("clients");
  const { rows: jobs, loading: jobsLoading } = useTable("jobs");
  const { rows: jobCosts, loading: costsLoading } = useTable("jobCosts");
  const { settings, loading: settingsLoading } = useSettings();
  const blank = () => blankProposal(newId(), rows, settings.proposal);
  const [editing, setEditing] = useState<Proposal | null>(null);
  const [source, setSource] = useState<SiteRequest | null>(null);
  const { rows: requests } = useTable("siteRequests");
  const newRequests = requests.filter((r) => r.status === "new").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const fromRequest = (r: SiteRequest) => {
    setSource(r);
    setEditing(proposalFromRequest(r, newId(), rows, settings.proposal, settings.costs.dailyHours));
  };
  const archive = (r: SiteRequest) => repo.upsert("siteRequests", { ...r, status: "archived" }).catch(() => window.alert("Não foi possível arquivar."));
  const [filter, setFilter] = useRemembered<Filter>("propostas.filtro", ["all", "open", "accepted", "declined", "expired"]);
  const [query, setQuery] = useState("");

  // Atalhos: /admin/propostas?nova=1, ?id=<proposalId> (vem do Início) e ?deServico=<jobId> (vem do serviço em orçamento)
  useEffect(() => {
    if (loading || settingsLoading) return;
    const params = new URLSearchParams(window.location.search);
    const jobId = params.get("deServico");
    const existing = rows.find((p) => p.id === params.get("id"));
    if (existing) setEditing(existing);
    else if (jobId) {
      const job = jobs.find((j) => j.id === jobId);
      if (job) setEditing(proposalFromJob(job, newId(), rows, settings.proposal));
    } else if (params.has("nova")) {
      // Vindo da calculadora: a proposta nova já abre com a planilha e os itens com preço
      const stored = sessionStorage.getItem(CALC_PRICING_KEY);
      sessionStorage.removeItem(CALC_PRICING_KEY);
      const fresh = blank();
      if (stored) {
        const pricing = normalizePricing(JSON.parse(stored) as Pricing);
        setEditing({ ...fresh, pricing, items: syncPricingItems(fresh.items, null, pricing) });
      } else setEditing(fresh);
    }
    // só na carga inicial
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, settingsLoading]);

  // Aceita pelo link (sem o painel aberto): o serviço é criado aqui, uma vez por proposta
  const converting = useRef(new Set<string>());
  useEffect(() => {
    if (loading || jobsLoading || costsLoading) return;
    for (const p of rows.filter((x) => x.status === "accepted" && x.acceptedAt && !x.jobId && !converting.current.has(x.id))) {
      converting.current.add(p.id);
      ensureJob(p, jobs, jobCosts)
        .then((jobId) => repo.upsert("proposals", { ...p, jobId }))
        .catch(() => converting.current.delete(p.id));
    }
  }, [loading, jobsLoading, costsLoading, rows, jobs, jobCosts]);

  const clientName = (id: string | null) => clients.find((c) => c.id === id)?.name ?? "Sem cliente";
  const q = query.trim().toLowerCase();
  const filtered = rows
    .filter((p) => filter === "all" || (filter === "open" ? p.status === "draft" || p.status === "sent" : p.status === filter))
    .filter((p) => !q || `${p.number} ${p.title} ${clientName(p.clientId)}`.toLowerCase().includes(q))
    .sort((a, b) => b.number.localeCompare(a.number));

  const open = rows.filter((p) => p.status === "sent");
  const pipeline = open.reduce((s, p) => s + proposalTotals(p).total, 0);

  return (
    <>
      <PageHeader
        title="Propostas"
        subtitle="Orçamentos com numeração, itens e documento pronto para enviar."
        action={
          <Button disabled={loading} onClick={() => setEditing(blank())}>
            <IconPlus className="size-4" /> Nova proposta
          </Button>
        }
      />

      {newRequests.length > 0 && (
        <Section title="Solicitações do site" className="mb-8">
          <List>
            {newRequests.map((r) => (
              <Row
                key={r.id}
                title={
                  <>
                    {r.payload.order.name} {r.payload.source === "popup" && <Badge tone="neutral">pop-up</Badge>}
                  </>
                }
                subtitle={[r.payload.order.company, r.payload.contact?.phone, r.payload.contact?.email, r.payload.order.date && formatDate(r.payload.order.date), r.payload.order.origin].filter(Boolean).join(" · ")}
                trailing={
                  <span className="flex flex-col items-end gap-1 sm:flex-row sm:items-center">
                    <Button variant="ghost" className="sm:!min-h-9 !px-3" onClick={() => archive(r)}>
                      Arquivar
                    </Button>
                    <Button variant="secondary" className="sm:!min-h-9 !px-3" onClick={() => fromRequest(r)}>
                      Criar proposta
                    </Button>
                  </span>
                }
              />
            ))}
          </List>
        </Section>
      )}

      {loading ? (
        <Skeleton />
      ) : !rows.length ? (
        <EmptyState
          title="Nenhuma proposta ainda"
          text="Monte a primeira com itens, validade e condições. Ela vira um documento institucional em PDF."
          action={<Button onClick={() => setEditing(blank())}>Nova proposta</Button>}
        />
      ) : (
        <>
          {open.length > 0 && (
            <p className="mb-5 px-1 text-sm text-muted">
              <span className="num font-medium text-text">{open.length}</span> enviada(s) aguardando resposta ·{" "}
              <span className="num font-medium text-text">{brl.format(pipeline)}</span> em negociação
            </p>
          )}
          <div className="mb-4">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Todas" },
                { value: "open", label: "Em aberto" },
                { value: "accepted", label: "Aceitas" },
                { value: "declined", label: "Recusadas" },
                { value: "expired", label: "Expiradas" },
              ]}
            />
          </div>
          <SearchBox value={query} onChange={setQuery} placeholder="Buscar por número, título ou cliente" />
          {filtered.length ? (
            <List>
              {filtered.map((p) => (
                <Row
                  key={p.id}
                  onClick={() => setEditing(p)}
                  leading={<NumberTile number={p.number} />}
                  title={p.title || "Sem título"}
                  subtitle={`${clientName(p.clientId)} · até ${formatDate(p.validUntil)}`}
                  trailing={
                    <span className="flex flex-col items-end gap-1">
                      <span className="num font-medium">{brl.format(proposalTotals(p).total)}</span>
                      <Badge tone={proposalStatusTone(p.status)}>{p.status === "accepted" && p.acceptedAt ? "Aceita pelo cliente" : proposalStatusLabel[p.status]}</Badge>
                    </span>
                  }
                />
              ))}
            </List>
          ) : (
            <p className="mt-6 text-center text-muted">Nenhuma proposta neste filtro.</p>
          )}
        </>
      )}

      {editing && (
        <ProposalSheet
          key={editing.id}
          proposal={editing}
          isNew={!rows.some((r) => r.id === editing.id)}
          sourceRequest={source}
          onClose={() => {
            setEditing(null);
            setSource(null);
          }}
          onDuplicate={(p) => {
            setSource(null);
            setEditing(duplicateProposal(p, newId(), rows, settings.proposal));
          }}
        />
      )}
    </>
  );
}

function ProposalSheet(props: { proposal: Proposal; isNew: boolean; sourceRequest: SiteRequest | null; onClose: () => void; onDuplicate: (p: Proposal) => void }) {
  const { value: p, set, dirty } = useForm(props.proposal);
  const { rows: clients, loading: clientsLoading } = useTable("clients");
  // Pedido do site já chega com o nome do cliente novo preenchido
  const [clientChoice, setClientChoice] = useState(props.sourceRequest ? NEW_CLIENT : (props.proposal.clientId ?? ""));
  // Pop-up: se o telefone ou e-mail bate com um cliente cadastrado, usa esse (uma vez, quando a lista carrega)
  const contact = props.sourceRequest?.payload.contact;
  const matched = useRef(false);
  useEffect(() => {
    if (!contact || clientsLoading || matched.current) return;
    matched.current = true;
    const tail = (s: string) => onlyDigits(s).slice(-10);
    const known = clients.find((c) => (contact.phone && tail(c.phone) === tail(contact.phone)) || (contact.email && c.email.toLowerCase() === contact.email.toLowerCase()));
    if (known) setClientChoice(known.id);
  }, [contact, clients, clientsLoading]);
  const [newClient, setNewClient] = useState(props.sourceRequest?.payload.order.name ?? "");
  const [newCompany, setNewCompany] = useState(props.sourceRequest?.payload.order.company ?? "");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [preset, setPreset] = useState("");
  const [tab, setTab] = useState<"proposal" | "price" | "team" | "vehicles" | "risk" | "english">("proposal");
  const { rows: agents } = useTable("agents");
  const { rows: vehicles } = useTable("vehicles");
  const { rows: jobs } = useTable("jobs");
  const { rows: jobCosts } = useTable("jobCosts");
  const { rows: surveys } = useTable("surveys");
  const scores = clientScores(surveys);
  // Imposto sugerido pela faixa do Simples no mês do serviço
  const tax = taxSuggestion(p.startDate.slice(0, 7) || currentMonth(), jobs);
  const toggleIn = (key: "agentIds" | "vehicleIds", id: string) =>
    set(key, p[key].includes(id) ? p[key].filter((x) => x !== id) : [...p[key], id]);

  const client = clients.find((c) => c.id === clientChoice) ?? null;
  const totals = proposalTotals(p);
  const { settings } = useSettings();
  const { presets, units } = settings.proposal;
  const text = useMemo(() => proposalText(p, client, settings.company), [p, client, settings.company]);

  const updateItem = (id: string, patch: Partial<ProposalItem>) => set("items", p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const removeItem = (id: string) => set("items", p.items.filter((i) => i.id !== id));
  const updateScheduleLine = (id: string, patch: Partial<ScheduleItem>) => set("schedule", p.schedule.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  // Linha nova: dia seguinte ao da última linha, ou o início do serviço
  const addScheduleLine = () => {
    const last = p.schedule.at(-1)?.date;
    const date = last ? new Date(Date.parse(`${last}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : p.startDate;
    set("schedule", [...p.schedule, { id: newId(), date, time: "", activity: "" }]);
  };
  const addItem = (choice: string) => {
    const found = /^\d+$/.test(choice) ? presets[Number(choice)] : undefined; // índice do catálogo ou "__blank"
    set("items", [...p.items, { id: newId(), qty: 1, ...(found ?? { description: "", detail: "", unit: units[0] ?? "un.", unitPrice: 0 }) }]);
    setPreset("");
  };

  // Dias avulsos definem início, fim e o texto do período
  const setDays = (days: string[]) => {
    set("days", days);
    if (days.length) {
      set("startDate", days[0]);
      set("endDate", days[days.length - 1]);
    }
    set("period", days.length ? daysText(days) : periodText(p.startDate, p.endDate));
  };

  // Ids antigos já salvos continuam visíveis para poder desmarcar
  const serviceChoices = [
    ...proposalServiceOptions,
    ...p.serviceIds.filter((id) => !proposalServiceOptions.some((o) => o.value === id)).map((id) => ({ value: id, label: proposalServiceName(id) })),
  ];

  // Resolve "+ Novo cliente" e grava
  async function persist(extra: Partial<Proposal> = {}): Promise<Proposal | null> {
    if (!p.title.trim()) {
      setError("Dê um título à proposta.");
      return null;
    }
    if (clientChoice === NEW_CLIENT && !newClient.trim()) {
      setError("Informe o nome do novo cliente.");
      return null;
    }
    try {
      let clientId = clientChoice || null;
      if (clientChoice === NEW_CLIENT) {
        clientId = newId();
        await repo.upsert("clients", { id: clientId, name: newClient.trim(), company: newCompany.trim(), phone: contact?.phone ?? "", email: contact?.email ?? "", language: null, representatives: [], preferences: "", notes: "", createdAt: new Date().toISOString() });
        setClientChoice(clientId);
      }
      const saved: Proposal = {
        ...p,
        ...extra,
        clientId,
        title: p.title.trim(),
        items: p.items.filter((i) => i.description.trim()).map((i) => ({ ...i, description: i.description.trim() })),
      };
      // Cliente aceitou pelo link com o editor aberto: mantém o aceite em vez de sobrescrever
      if (!props.isNew && !saved.acceptedAt) {
        const { data } = await getBrowserClient().from("proposals").select("accepted_name, accepted_at").eq("id", saved.id).maybeSingle();
        if (data?.accepted_at) Object.assign(saved, { status: "accepted", acceptedName: data.accepted_name ?? "", acceptedAt: data.accepted_at });
      }
      if (saved.status === "accepted") saved.jobId = await ensureJob(saved, jobs, jobCosts);
      await repo.upsert("proposals", saved);
      set("jobId", saved.jobId);
      set("status", saved.status);
      set("acceptedName", saved.acceptedName);
      set("acceptedAt", saved.acceptedAt);
      if (props.sourceRequest) await repo.upsert("siteRequests", { ...props.sourceRequest, status: "converted", proposalId: saved.id });
      return saved;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      return null;
    }
  }

  const save = async () => {
    if (await persist()) props.onClose();
  };
  const remove = async () => {
    try {
      await repo.remove("proposals", p.id);
      props.onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível excluir.");
    }
  };

  // Salva e abre o documento em outra aba (comercial ou serviço fechado)
  const openDocument = (closed: boolean) =>
    openAfter(async () => {
      const saved = await persist();
      return saved ? `${process.env.NEXT_PUBLIC_BASE_PATH}/admin/propostas/documento?id=${saved.id}${closed ? "&modo=fechado" : ""}` : null;
    });

  // Salva e abre a análise de risco (documento A4 interno)
  const openRisk = () =>
    openAfter(async () => {
      const saved = await persist();
      return saved ? `${process.env.NEXT_PUBLIC_BASE_PATH}/admin/propostas/risco?id=${saved.id}` : null;
    });

  // Salva como "Enviada" e abre o WhatsApp do cliente com o resumo
  const sendWhatsApp = () =>
    openAfter(async () => {
      const saved = await persist({ status: p.status === "draft" ? "sent" : p.status });
      if (!saved) return null;
      set("status", saved.status);
      const phone = onlyDigits(client?.phone ?? "");
      // número com "+" (estrangeiro) já vem com DDI
      const target = phone ? (phone.length <= 11 && !client?.phone.startsWith("+") ? `55${phone}` : phone) : "";
      return target ? whatsappUrl(target, text) : `https://wa.me/?text=${encodeURIComponent(text)}`;
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copie o texto:", text);
    }
  };

  const accept = async () => {
    if (await persist({ status: "accepted" })) props.onClose();
  };

  return (
    <Sheet
      open
      error={error}
      dirty={dirty}
      onClose={props.onClose}
      title={props.isNew ? `Proposta ${p.number}` : `Proposta ${p.number} · ${p.title || "Sem título"}`}
      footer={
        <>
          {!props.isNew && <DeleteButton onConfirm={remove} />}
          <Button className="ml-auto" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      {/* Ações principais ficam no topo: o Gabriel abre a proposta pra enviar, não pra editar.
          Barra compacta de texto + ícone, numa linha só no desktop */}
      <div className="-mx-2 -mt-1 flex flex-wrap gap-0.5 border-b border-line pb-3">
        <ActionLink onClick={() => openDocument(false)}>
          <IconDoc className="size-4" /> Proposta comercial
        </ActionLink>
        <ActionLink onClick={() => openDocument(true)}>
          <IconDocClosed className="size-4" /> Serviço fechado
        </ActionLink>
        <ActionLink onClick={sendWhatsApp}>
          <IconSend className="size-4" /> WhatsApp
        </ActionLink>
        <ActionLink onClick={copy}>
          {copied ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />} {copied ? "Copiado" : "Copiar texto"}
        </ActionLink>
        <ActionLink onClick={() => props.onDuplicate(p)}>
          <IconDuplicate className="size-4" /> Duplicar
        </ActionLink>
        {p.status !== "accepted" && (
          <ActionLink onClick={accept} className="text-accent hover:text-accent sm:ml-auto">
            <IconCheck className="size-4" /> Marcar aceita e agendar
          </ActionLink>
        )}
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "proposal", label: "Proposta" },
          { value: "price", label: "Preço" },
          { value: "team", label: `Equipe${p.agentIds.length ? ` · ${p.agentIds.length}` : ""}` },
          { value: "vehicles", label: `Veículos${p.vehicleIds.length ? ` · ${p.vehicleIds.length}` : ""}` },
          { value: "risk", label: "Risco" },
          { value: "english", label: "Inglês" },
        ]}
      />

      {tab === "proposal" && (
        <>
        <Field label="Status">
          <Segmented
            value={p.status}
            onChange={(v) => set("status", v)}
            options={(Object.keys(proposalStatusLabel) as ProposalStatus[]).map((s) => ({ value: s, label: proposalStatusLabel[s] }))}
          />
        </Field>
        {p.status === "accepted" && !p.jobId && <p className="-mt-3 text-xs text-muted">Ao salvar, o serviço é criado na agenda com o valor e os custos da planilha.</p>}
        {p.acceptedAt && (
          <p className="-mt-3 text-xs text-muted">
            <Badge tone="good">Aceita pelo cliente</Badge> {p.acceptedName} em{" "}
            {new Date(p.acceptedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}, pelo link
          </p>
        )}

        <Field label="Título" hint="Aparece no topo do documento. Ex.: Proteção executiva · Visita da diretoria">
          <input className="input" value={p.title} onChange={(e) => set("title", e.target.value)} autoFocus={props.isNew && !p.title} />
        </Field>

        <Field label="Cliente">
          <Select value={clientChoice} onChange={(e) => setClientChoice(e.target.value)}>
            <option value="">Sem cliente</option>
            {[...clients]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.company ? ` · ${c.company}` : ""}
                </option>
              ))}
            <option value={NEW_CLIENT}>+ Novo cliente…</option>
          </Select>
        </Field>
        <ClientPreferences text={client?.preferences} />
        {clientChoice === NEW_CLIENT && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cliente">
              <input className="input" value={newClient} onChange={(e) => setNewClient(e.target.value)} autoFocus />
            </Field>
            <Field label="Contratante">
              <input className="input" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} />
            </Field>
          </div>
        )}
        {client && !client.phone && (
          <p className="-mt-3 text-xs text-muted">
            Este cliente não tem telefone cadastrado: o WhatsApp abre sem destinatário.{" "}
            <Link href="/admin/clientes" className="text-accent">
              Completar cadastro
            </Link>
          </p>
        )}

        <Section title="Serviço">
          <div className="space-y-4">
            {/* Primeiro a operação (natureza, datas, seguranças); os itens saem daqui */}
            <Field label="Natureza do serviço">
              <Segmented
                value={p.nature}
                onChange={(v) => set("nature", v)}
                options={[
                  { value: "daily", label: "Diária" },
                  { value: "transfer", label: "Transfer" },
                ]}
              />
            </Field>
            <div>
              <span className="mb-1.5 block text-[0.875rem] font-medium text-silver">Período</span>
              <DateRangePicker
                start={p.startDate}
                end={p.endDate}
                onChange={(start, end) => {
                  set("days", []); // período corrido substitui os dias avulsos
                  set("startDate", start);
                  set("endDate", end);
                  set("period", periodText(start, end));
                }}
              />
            </div>
            <DaysField days={p.days} seed={p.startDate} onChange={setDays} />
            <Field label="Período no documento" hint="Preenchido pelo calendário. Dá pra completar com horário.">
              <input className="input" value={p.period} onChange={(e) => set("period", e.target.value)} placeholder="10 a 15 de outubro, 8h às 20h" />
            </Field>
            <div className="px-1">
              <Switch checked={p.guards > 0} onChange={(v) => set("guards", v ? 1 : 0)} label="Com segurança" hint="Agentes de proteção junto com o transporte" />
              {p.guards > 0 && (
                <div className="flex items-center justify-between gap-4 border-t border-line py-3">
                  <span className="font-medium">Número de seguranças</span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => set("guards", Math.max(1, p.guards - 1))}
                      aria-label="Menos um segurança"
                      className="grid size-11 sm:size-9 place-items-center rounded-md border border-line-strong hover:border-silver"
                    >
                      <IconMinus className="size-4" />
                    </button>
                    <span className="num w-6 text-center text-lg font-semibold">{p.guards}</span>
                    <button
                      type="button"
                      onClick={() => set("guards", Math.min(30, p.guards + 1))}
                      aria-label="Mais um segurança"
                      className="grid size-11 sm:size-9 place-items-center rounded-md border border-line-strong hover:border-silver"
                    >
                      <IconPlus className="size-4" />
                    </button>
                  </span>
                </div>
              )}
            </div>
            <Field label="Local / trajeto">
              <input className="input" value={p.location} onChange={(e) => set("location", e.target.value)} placeholder="São Paulo · SP" />
            </Field>
            <Field label="Serviços">
              <ChipSelect options={serviceChoices} value={p.serviceIds} onChange={(v) => set("serviceIds", v)} empty="" />
            </Field>
            <Field label="Descrição do serviço (opcional)" hint="Aparece dentro de Serviço no documento. Pode pular linha.">
              <TextArea rows={3} value={p.summary} onChange={(e) => set("summary", e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section
          title="Cronograma (opcional)"
          action={
            <Button variant="secondary" className="sm:!min-h-9 !px-3" onClick={addScheduleLine}>
              <IconPlus className="size-4" /> Linha
            </Button>
          }
        >
          {p.schedule.length > 0 && (
            <ul className="mb-4 divide-y divide-line border-y border-line">
              {p.schedule.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-1 py-1.5">
                  <input type="date" className={`input ${cell} sm:!min-h-9 !w-auto`} value={s.date} onChange={(e) => updateScheduleLine(s.id, { date: e.target.value })} aria-label="Data" />
                  <input type="time" className={`input ${cell} sm:!min-h-9 !w-auto`} value={s.time} onChange={(e) => updateScheduleLine(s.id, { time: e.target.value })} aria-label="Horário" />
                  <input
                    className={`input ${cell} sm:!min-h-9 min-w-[10rem] flex-1`}
                    value={s.activity}
                    onChange={(e) => updateScheduleLine(s.id, { activity: e.target.value })}
                    placeholder="Atividade (ex.: recepção no aeroporto GRU)"
                    aria-label="Atividade"
                  />
                  <button
                    type="button"
                    onClick={() => set("schedule", p.schedule.filter((x) => x.id !== s.id))}
                    aria-label="Remover linha do cronograma"
                    className="grid size-11 sm:size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger"
                  >
                    <IconClose className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Field label="Vídeo (opcional)" hint="Link do YouTube, Drive… Aparece no documento e no link do cliente.">
            <input className="input" type="url" value={p.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="https://" />
          </Field>
        </Section>

        <Section
          title="Itens"
          action={
            <Select
              className="sm:!min-h-9 !w-auto min-w-0 !py-1 !text-[0.875rem]"
              value={preset}
              onChange={(e) => addItem(e.target.value)}
              aria-label="Adicionar item do catálogo"
            >
              <option value="">+ Adicionar item…</option>
              {presets.map((x, n) => (
                <option key={n} value={n}>
                  {x.description}
                </option>
              ))}
              <option value="__blank">Item em branco</option>
            </Select>
          }
        >
          {/* Com planilha de preço, os itens vêm dela; gerar pelo escopo criaria itens zerados repetidos */}
          {scopeItems(p, settings.costs.dailyHours).length > 0 && !p.pricing && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
              <span className="text-[0.875rem] text-muted">Serviço: {scopeSummary(p)}</span>
              <Button variant="secondary" className="sm:!min-h-9 !px-3" onClick={() => set("items", mergeScopeItems(p, newId, settings.costs.dailyHours))}>
                <IconMagic className="size-4" /> {p.items.length ? "Refazer itens do serviço" : "Gerar itens do serviço"}
              </Button>
            </div>
          )}
          {/* Uma linha por item: descrição · qtd · unidade × unitário = total · remover; detalhe embaixo */}
          {p.items.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {p.items.map((i) => (
                <li key={i.id} className="space-y-1 py-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <input
                      className={`input ${cell} sm:!min-h-9 min-w-[8rem] flex-1 basis-[calc(100%-2.75rem)] sm:basis-0`}
                      value={i.description}
                      onChange={(e) => updateItem(i.id, { description: e.target.value })}
                      placeholder="Descrição"
                      aria-label="Descrição do item"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(i.id)}
                      aria-label="Remover item"
                      className="grid size-11 sm:size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger sm:order-last"
                    >
                      <IconClose className="size-4" />
                    </button>
                    <NumberInput value={i.qty} onChange={(v) => updateItem(i.id, { qty: v ?? 0 })} fallback={0} digits={3} label="Quantidade" className={`${cellChild} sm:[&>input]:!min-h-9`} />
                    <Select className={`${cell} sm:!min-h-9 !w-auto`} value={i.unit} onChange={(e) => updateItem(i.id, { unit: e.target.value })} aria-label="Unidade">
                      {[...new Set([...units, i.unit])].map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </Select>
                    {/* No celular a linha quebra antes do valor, então o × ficaria solto */}
                    <span className="hidden text-sm text-muted sm:inline" aria-hidden>
                      ×
                    </span>
                    <MoneyInput value={i.unitPrice} onChange={(v) => updateItem(i.id, { unitPrice: v })} label="Valor unitário" className={`${cellChild} !w-32 sm:[&>input]:!min-h-9`} />
                    <span className="num ml-auto w-24 shrink-0 text-right text-sm font-medium">{brl.format(itemTotal(i))}</span>
                  </div>
                  <input className={`input ${cell} sm:!min-h-8 !text-[0.8125rem]`} value={i.detail} onChange={(e) => updateItem(i.id, { detail: e.target.value })} placeholder={`Detalhe (ex.: 2 agentes · até ${settings.costs.dailyHours}h)`} aria-label="Detalhe do item" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Escolha um item do catálogo acima ou crie um em branco. Quantidade × valor unitário.</p>
          )}

          <dl className="mt-4 space-y-2 border-t border-line px-1 pt-3 text-sm">
            <div className="flex justify-between text-muted">
              <dt>Subtotal</dt>
              <dd className="num">{brl.format(totals.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 text-muted">
              <dt>Desconto</dt>
              <dd className="w-40">
                <MoneyInput value={p.discount} onChange={(v) => set("discount", v)} label="Desconto" />
              </dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="num">{brl.format(totals.total)}</dd>
            </div>
          </dl>
        </Section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Emitida em">
            <input className="input" type="date" value={p.issuedAt} onChange={(e) => set("issuedAt", e.target.value)} />
          </Field>
          <Field label="Válida até">
            <input className="input" type="date" value={p.validUntil} min={p.issuedAt} onChange={(e) => set("validUntil", e.target.value)} />
          </Field>
        </div>

        <Section title="Condições">
          <div className="space-y-4">
            <Field label="Pagamento">
              <TextArea rows={3} value={p.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} />
            </Field>
            <Field label="Condições gerais" hint="Uma por linha. Viram a lista numerada do documento.">
              <TextArea rows={5} value={p.terms} onChange={(e) => set("terms", e.target.value)} />
            </Field>
          </div>
        </Section>

        <Field label="Observações internas" hint="Não aparecem no documento nem no WhatsApp.">
          <TextArea rows={2} value={p.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>

        {!props.isNew && (
          <ShareLinks
            title="Link da proposta"
            hint="O cliente abre a proposta comercial no celular, salva em PDF e aceita digitando o nome. Sem valores internos, notas nem contato da equipe."
            path="proposta"
            target={{ proposalId: p.id }}
            // Padrão: a validade da proposta
            defaultExpiry={p.validUntil}
            // Salva antes (o link mostra o que está gravado); rascunho vira Enviada
            beforeCreate={async () => (await persist(p.status === "draft" ? { status: "sent" } : {})) !== null}
          />
        )}
        </>
      )}

      {tab === "risk" &&
        (p.risk ? (
          <>
            <RiskEditor value={normalizeRisk(p.risk)} onChange={(v) => set("risk", v)} />
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button onClick={openRisk}>
                <IconDoc className="size-4" /> Abrir análise de risco
              </Button>
              <Button variant="secondary" onClick={() => set("risk", null)}>
                Remover análise
              </Button>
            </div>
          </>
        ) : (
          <EmptyState
            title="Análise de risco"
            text="Ameaças, locais, rotas, níveis de risco e medidas, num documento A4 em PT/EN com a equipe da proposta. Interno: não vai no link do cliente."
            action={<Button onClick={() => set("risk", blankRisk())}>Montar análise</Button>}
          />
        ))}

      {tab === "english" && (
        <div className="space-y-4">
          <p className="text-[0.875rem] text-muted">Serviços, datas e textos padrão já saem em inglês. Traduza aqui o que foi digitado à mão; o que ficar em branco sai em português.</p>
          {textsToTranslate(p).map((text) => (
            <Field key={text} label={text}>
              <TextArea rows={2} value={p.en[text] ?? ""} onChange={(e) => set("en", { ...p.en, [text]: e.target.value })} />
            </Field>
          ))}
          {p.risk &&
            riskTextsToTranslate(p).map((text) => {
              const risk = normalizeRisk(p.risk ?? {});
              return (
                <Field key={`risk-${text}`} label={text} hint="Análise de risco (interna)">
                  <TextArea rows={2} value={risk.en[text] ?? ""} onChange={(e) => set("risk", { ...risk, en: { ...risk.en, [text]: e.target.value } })} />
                </Field>
              );
            })}
        </div>
      )}

      {tab === "price" &&
        (p.pricing ? (
          <>
            <PricingCalculator
              taxNote={tax.note}
              value={p.pricing}
              onChange={(v) => {
                set("pricing", v);
                set("items", syncPricingItems(p.items, p.pricing, v));
              }}
            />
            <div className="space-y-3 border-t border-line px-1 pt-4 text-sm">
              <p className="flex justify-between gap-4">
                <span className="text-muted">Total da proposta</span>
                <span className="num font-medium">{brl.format(totals.total)}</span>
              </p>
              <p className="text-muted">Cada linha da planilha vira um item da aba Proposta, com o preço calculado. Itens criados à mão continuam lá e somam no total.</p>
            </div>
            <p className="text-xs text-muted">Interno: custos e margem não aparecem no documento nem no WhatsApp.</p>
          </>
        ) : (
          <EmptyState
            title="Calcule o preço desta proposta"
            text="Custos, margem e impostos da planilha de precificação. Fica salvo só aqui, o cliente não vê."
            action={
              <Button
                onClick={() => {
                  const v = blankPricing(tax.rate, { days: scopeDays(p), cars: p.vehicleIds.length, guards: p.guards });
                  set("pricing", v);
                  set("items", syncPricingItems(p.items, null, v));
                }}
              >
                Começar pela planilha
              </Button>
            }
          />
        ))}

      {tab === "team" && (
        <>
          <PickList
            hint="Motoristas e seguranças apresentados no documento. Na proposta comercial vão foto e bio; no serviço fechado, currículo, contato e CNH."
            empty="Cadastre a equipe em Agentes."
            items={agents
              .filter((a) => available(a) || p.agentIds.includes(a.id))
              .sort(byRank)
              .map((a) => ({
                id: a.id,
                leading: <Avatar name={a.name} photo={a.photoUrl} />,
                title: a.name,
                subtitle: [a.favorite ? "♥" : "", starsText(a.rating), clientScoreText(scores.get(a.id)), a.freelance ? "Avulso" : "", a.rolePt, a.languages.join(", ")].filter(Boolean).join(" · ") || "Sem função",
                warn: a.blacklisted ? "Lista negra" : a.cnhUrl ? "" : "Sem CNH",
              }))}
            selected={p.agentIds}
            onToggle={(id) => toggleIn("agentIds", id)}
          />
          <FreelanceForm onAdded={(id) => set("agentIds", [...p.agentIds, id])} />
        </>
      )}

      {tab === "vehicles" && (
        <PickList
          hint="Veículos apresentados no documento com foto, categoria, modelo e ano. A placa só aparece no serviço fechado."
          empty="Cadastre os veículos em Veículos."
          items={vehicles
            .filter((v) => v.active || p.vehicleIds.includes(v.id))
            .map((v) => ({
              id: v.id,
              leading: v.photoUrl ? (
                <img src={v.photoUrl} alt="" className="h-10 w-14 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="h-10 w-14 shrink-0 rounded-lg bg-navy-2" />
              ),
              title: v.model,
              subtitle: [vehicleCategoryName(v.categoryId), v.year, v.color].filter(Boolean).join(" · "),
              warn: v.photoUrl ? "" : "Sem foto",
            }))}
          selected={p.vehicleIds}
          onToggle={(id) => toggleIn("vehicleIds", id)}
        />
      )}
    </Sheet>
  );
}

// Lista de seleção da equipe e dos veículos da proposta
function PickList(props: {
  hint: string;
  empty: string;
  items: { id: string; leading: React.ReactNode; title: string; subtitle: string; warn: string }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  if (!props.items.length) return <EmptyState title="Nada cadastrado" text={props.empty} />;
  return (
    <div className="space-y-3">
      <p className="px-1 text-[0.875rem] text-muted">{props.hint}</p>
      <ul className="divide-y divide-line border-y border-line">
        {props.items.map((i) => {
          const on = props.selected.includes(i.id);
          return (
            <li key={i.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => props.onToggle(i.id)}
                className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-200 hover:bg-navy-2"
              >
                {i.leading}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{i.title}</span>
                  <span className="mt-0.5 block truncate text-[0.875rem] text-muted">{i.subtitle}</span>
                </span>
                {i.warn && <Badge tone="warn">{i.warn}</Badge>}
                <span
                  aria-hidden
                  className={`grid size-6 shrink-0 place-items-center rounded-full border transition-colors duration-200 ${
                    on ? "border-[#34c759] bg-[#34c759] text-ink" : "border-line-strong"
                  }`}
                >
                  {on && <IconCheck className="size-3.5" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Ação compacta da barra do topo da proposta: texto + ícone, sem borda de botão
function ActionLink(props: { onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-silver transition-colors hover:bg-white/6 hover:text-text ${props.className ?? ""}`}
    >
      {props.children}
    </button>
  );
}
