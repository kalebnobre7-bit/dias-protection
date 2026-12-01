"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus as IconPlus, X as IconClose } from "lucide-react";

import { Avatar, Badge, Button, buttonClass, DeleteButton, EmptyState, Field, List, PageHeader, PhoneInput, Row, SearchBox, Section, Select, Sheet, Skeleton, TextArea, useForm } from "@/components/admin/ui";
import { serviceTypeName } from "@/lib/admin/catalog";
import { countsAsRevenue } from "@/lib/admin/finance";
import { brl, clientLanguageLabel, formatDate, formatDateTime, formatPhone, jobStatusLabel, proposalStatusLabel, proposalStatusTone } from "@/lib/admin/labels";
import { proposalTotals } from "@/lib/admin/proposals";
import { newId, repo, useTable } from "@/lib/admin/store";
import type { Client, Job, Representative } from "@/lib/admin/types";

const blank = (): Client => ({
  id: newId(),
  name: "",
  company: "",
  phone: "",
  email: "",
  language: "pt",
  representatives: [],
  preferences: "",
  notes: "",
  createdAt: new Date().toISOString(),
});

export default function ClientsPage() {
  const { rows, loading } = useTable("clients");
  const { rows: jobs } = useTable("jobs");
  const [editing, setEditing] = useState<Client | null>(null);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const filtered = rows
    .filter((c) => !q || `${c.name} ${c.company} ${c.email} ${c.phone}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader
        title="Clientes"
        subtitle="Cadastro e histórico de serviços de cada cliente."
        action={
          <Button onClick={() => setEditing(blank())}>
            <IconPlus className="size-4" /> Novo cliente
          </Button>
        }
      />
      {loading ? (
        <Skeleton />
      ) : !rows.length ? (
        <EmptyState title="Nenhum cliente ainda" text="Os clientes também podem ser criados ao registrar um serviço." />
      ) : (
        <>
          <SearchBox value={query} onChange={setQuery} placeholder="Buscar por cliente, contratante, e-mail ou telefone" />
          <List>
            {filtered.map((c) => {
              const mine = jobs.filter((j) => j.clientId === c.id && countsAsRevenue(j));
              return (
                <Row
                  key={c.id}
                  onClick={() => setEditing(c)}
                  leading={<Avatar name={c.name} />}
                  title={c.name}
                  subtitle={[c.company, formatPhone(c.phone) || c.email].filter(Boolean).join(" · ") || "Sem contato"}
                  trailing={
                    <span className="flex flex-col items-end">
                      <span className="num font-medium">{brl.format(mine.reduce((s, j) => s + j.price, 0))}</span>
                      <span className="num text-xs text-muted">{mine.length} serviço(s)</span>
                    </span>
                  }
                />
              );
            })}
          </List>
          {!filtered.length && <p className="mt-6 text-center text-muted">Nenhum cliente encontrado.</p>}
        </>
      )}
      {editing && (
        <ClientSheet
          client={editing}
          isNew={!rows.some((r) => r.id === editing.id)}
          history={jobs.filter((j) => j.clientId === editing.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function ClientSheet(props: { client: Client; isNew: boolean; history: Job[]; onClose: () => void }) {
  const { value: c, set, dirty } = useForm(props.client);
  const { rows: proposals } = useTable("proposals");
  const [error, setError] = useState("");
  const mineProposals = proposals.filter((p) => p.clientId === c.id).sort((a, b) => b.number.localeCompare(a.number));
  const history = [...props.history].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const billed = history.filter(countsAsRevenue).reduce((s, j) => s + j.price, 0);

  const updateRep = (id: string, patch: Partial<Representative>) =>
    set("representatives", c.representatives.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!c.name.trim()) return setError("Informe o cliente.");
    const representatives = c.representatives.filter((r) => r.name.trim()).map((r) => ({ ...r, name: r.name.trim() }));
    try {
      await repo.upsert("clients", { ...c, name: c.name.trim(), representatives });
      props.onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
  };
  const remove = async () => {
    try {
      await repo.remove("clients", c.id);
      props.onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível excluir.");
    }
  };

  return (
    <Sheet
      open
      error={error}
      dirty={dirty}
      onClose={props.onClose}
      title={props.isNew ? "Novo cliente" : c.name || "Cliente"}
      footer={
        <>
          {!props.isNew && <DeleteButton onConfirm={remove} />}
          <Button className="ml-auto" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <Field label="Cliente">
        <input className="input" value={c.name} onChange={(e) => set("name", e.target.value)} autoFocus={props.isNew} />
      </Field>
      <Field label="Contratante">
        <input className="input" value={c.company} onChange={(e) => set("company", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Telefone / WhatsApp">
          <PhoneInput value={c.phone} onChange={(v) => set("phone", v)} label="Telefone" />
        </Field>
        <Field label="E-mail">
          <input className="input" type="email" value={c.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
      </div>
      <Field label="Idioma de atendimento">
        <Select value={c.language ?? ""} onChange={(e) => set("language", (e.target.value || null) as Client["language"])}>
          <option value="">Não informado</option>
          {Object.entries(clientLanguageLabel).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Section
        title="Representantes do cliente"
        action={
          <Button variant="ghost" className="sm:!min-h-9 !px-3" onClick={() => set("representatives", [...c.representatives, { id: newId(), name: "", role: "", contact: "" }])}>
            <IconPlus className="size-4" /> Adicionar
          </Button>
        }
      >
        {c.representatives.length ? (
          <ul className="divide-y divide-line">
            {c.representatives.map((r) => (
              <li key={r.id} className="space-y-2 py-3 first:pt-0">
                <div className="flex gap-2">
                  <input className="input" value={r.name} onChange={(e) => updateRep(r.id, { name: e.target.value })} placeholder="Nome" aria-label="Nome do representante" />
                  <button
                    type="button"
                    onClick={() => set("representatives", c.representatives.filter((x) => x.id !== r.id))}
                    aria-label="Remover representante"
                    className="grid size-11 sm:size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/6 hover:text-danger"
                  >
                    <IconClose className="size-4" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className="input" value={r.role} onChange={(e) => updateRep(r.id, { role: e.target.value })} placeholder="Cargo" aria-label="Cargo" />
                  <input className="input" value={r.contact} onChange={(e) => updateRep(r.id, { contact: e.target.value })} placeholder="Telefone ou e-mail" aria-label="Contato" />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 text-sm text-muted">Quem fala pelo cliente: assistente, segurança corporativa, compras…</p>
        )}
      </Section>

      <Field label="Preferências de atendimento" hint="Motorista ou veículo preferido, discrição, horários, restrições. Aparece no serviço e na proposta.">
        <TextArea rows={3} value={c.preferences} onChange={(e) => set("preferences", e.target.value)} />
      </Field>

      <Field label="Observações" hint="Uso interno: quem indicou, histórico…">
        <TextArea rows={3} value={c.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>

      {!props.isNew && mineProposals.length > 0 && (
        <Section title="Propostas">
          <List>
            {mineProposals.map((p) => (
              <Row
                key={p.id}
                href={dirty ? undefined : `/admin/propostas?id=${p.id}`} // com alteração não salva, não sai da janela
                title={`${p.number} · ${p.title || "Sem título"}`}
                subtitle={`Válida até ${formatDate(p.validUntil)}`}
                trailing={
                  <span className="flex flex-col items-end gap-1">
                    <span className="num text-sm font-medium">{brl.format(proposalTotals(p).total)}</span>
                    <Badge tone={proposalStatusTone(p.status)}>{proposalStatusLabel[p.status]}</Badge>
                  </span>
                }
              />
            ))}
          </List>
        </Section>
      )}

      {!props.isNew && (
        <Section
          title={`Histórico · ${brl.format(billed)}`}
          action={
            history.some((j) => j.status === "done") && !dirty ? (
              <Link href={`/admin/clientes/relatorio?id=${c.id}`} className={`${buttonClass("secondary")} sm:!min-h-9 !px-3`}>
                Relatório
              </Link>
            ) : undefined
          }
        >
          {history.length ? (
            <List>
              {history.map((j) => (
                <Row
                  key={j.id}
                  href={dirty ? undefined : `/admin/servicos?id=${j.id}`}
                  title={serviceTypeName(j.serviceTypeId)}
                  subtitle={[formatDateTime(j.startsAt), j.destination].filter(Boolean).join(" · ")}
                  trailing={
                    <span className="flex flex-col items-end gap-1">
                      <span className="num text-sm font-medium">{brl.format(j.price)}</span>
                      <Badge tone={j.status === "done" ? "good" : j.status === "canceled" ? "bad" : "neutral"}>{jobStatusLabel[j.status]}</Badge>
                    </span>
                  }
                />
              ))}
            </List>
          ) : (
            <p className="text-sm text-muted">Nenhum serviço registrado para este cliente.</p>
          )}
        </Section>
      )}
    </Sheet>
  );
}
