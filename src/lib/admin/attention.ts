import { brl } from "./labels";
import type { Job, JobCost, Proposal, ShareLink, Survey } from "./types";

// Pendências do Início: o que precisa de uma ação do Gabriel hoje
export type AttentionItem = { key: string; tone: "warn" | "bad" | "accent"; label: string; title: string; subtitle: string; href: string };

const dayMs = 86_400_000;
const toDay = (value: string) => Date.UTC(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10));
// Dias de a até b ("YYYY-MM-DD" ou ISO; só a data conta)
const daysBetween = (a: string, b: string) => Math.round((toDay(b) - toDay(a)) / dayMs);
const plusDays = (day: string, n: number) => new Date(toDay(day) + n * dayMs).toISOString().slice(0, 10);
const short = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function attentionItems(input: {
  today: string; // "YYYY-MM-DD" no fuso de São Paulo
  proposals: Proposal[];
  links: ShareLink[];
  jobs: Job[];
  costs: JobCost[];
  surveys: Survey[];
  clientName: (id: string | null) => string;
}): AttentionItem[] {
  const { today, proposals, links, jobs, costs, surveys, clientName } = input;
  const items: AttentionItem[] = [];

  // Propostas em aberto: vencida › vence em até 3 dias › link não aberto › sem resposta
  for (const p of proposals) {
    if (p.status !== "draft" && p.status !== "sent") continue;
    const name = `${p.number} · ${p.title || "Sem título"}`;
    const base = { key: `p-${p.id}`, title: name, href: `/admin/propostas?id=${p.id}` };
    const client = clientName(p.clientId);
    if (p.validUntil && p.validUntil < today) {
      items.push({ ...base, tone: "bad", label: "Vencida", subtitle: `${client} · venceu em ${short(p.validUntil)}. Renove a validade ou marque como expirada.` });
      continue;
    }
    if (p.validUntil && daysBetween(today, p.validUntil) <= 3) {
      items.push({ ...base, tone: "warn", label: "Vence logo", subtitle: `${client} · válida até ${short(p.validUntil)}` });
      continue;
    }
    if (p.status !== "sent") continue;
    const link = links.filter((l) => l.proposalId === p.id && !l.revoked).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (link && !link.views && daysBetween(link.createdAt, today) >= 2) {
      items.push({ ...base, tone: "warn", label: "Não aberta", subtitle: `${client} · link enviado há ${daysBetween(link.createdAt, today)} dias e ainda não aberto` });
      continue;
    }
    const sentOn = link?.createdAt ?? p.issuedAt;
    const waiting = sentOn ? daysBetween(sentOn, today) : 0;
    if (waiting >= 5) items.push({ ...base, tone: "warn", label: "Sem resposta", subtitle: `${client} · enviada há ${waiting} dias. Vale um retorno.` });
  }

  const nextWeek = plusDays(today, 7);
  for (const j of jobs) {
    if (j.status !== "scheduled") continue;
    const start = j.startsAt.slice(0, 10);
    const end = j.endsAt.slice(0, 10) || start;
    const base = { title: clientName(j.clientId), href: `/admin/servicos?id=${j.id}` };
    // Serviço da semana sem ninguém escalado
    if (start >= today && start <= nextWeek && !j.agentIds.length && !j.vehicleIds.length) {
      items.push({ ...base, key: `team-${j.id}`, tone: "warn", label: "Sem equipe", subtitle: `Começa ${short(start)} e ainda não tem equipe nem veículo` });
    }
    // Credenciamento que vence antes do fim do serviço
    const credential = links.filter((l) => l.jobId === j.id && !l.revoked).sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0];
    if (credential && end >= today && credential.expiresAt < end) {
      items.push({ ...base, key: `cred-${j.id}`, tone: "warn", label: "Credenciamento", subtitle: `O link vale até ${short(credential.expiresAt)} e o serviço vai até ${short(end)}` });
    }
  }

  // Concluídos nos últimos 30 dias sem pesquisa de satisfação
  for (const j of jobs) {
    const end = (j.endsAt || j.startsAt).slice(0, 10);
    if (j.status !== "done" || end > today || daysBetween(end, today) > 30) continue;
    if (surveys.some((s) => s.jobId === j.id)) continue;
    items.push({ key: `survey-${j.id}`, tone: "accent", label: "Pesquisa", title: clientName(j.clientId), subtitle: `Concluído em ${short(end)}. Envie a pesquisa de satisfação.`, href: `/admin/servicos?id=${j.id}` });
  }

  // Serviço já iniciado (terminado há até 60 dias, cobre o fechamento do mês anterior) com valor e sem nenhum custo: lucro e margem ficam irreais
  for (const j of jobs) {
    const start = j.startsAt.slice(0, 10);
    const end = (j.endsAt || j.startsAt).slice(0, 10);
    if ((j.status !== "scheduled" && j.status !== "done") || j.price <= 0 || start > today || daysBetween(end, today) > 60) continue;
    if (costs.some((c) => c.jobId === j.id)) continue;
    items.push({
      key: `costs-${j.id}`,
      tone: "warn",
      label: "Sem custos",
      title: clientName(j.clientId),
      subtitle: `${brl.format(j.price)} cobrados e nenhum custo lançado. Margem irreal.`,
      href: `/admin/servicos?id=${j.id}`,
    });
  }

  // Contas da equipe e fornecedores vencidas ou vencendo em 7 dias (uma linha só)
  const live = new Set(jobs.filter((j) => j.status === "scheduled" || j.status === "done").map((j) => j.id));
  const due = costs.filter((c) => !c.paid && c.dueDate && c.dueDate <= nextWeek && live.has(c.jobId));
  if (due.length) {
    const late = due.filter((c) => c.dueDate < today).length;
    const total = due.reduce((s, c) => s + c.amount - Math.min(c.advance, c.amount), 0);
    items.push({
      key: "payables",
      tone: late ? "bad" : "warn",
      label: late ? "Atrasado" : "A pagar",
      title: `${due.length} conta(s) a pagar até ${short(nextWeek)}`,
      subtitle: `${brl.format(total)}${late ? ` · ${late} atrasada(s)` : ""}`,
      href: "/admin/financeiro",
    });
  }

  const order = { bad: 0, warn: 1, accent: 2 };
  return items.sort((a, b) => order[a.tone] - order[b.tone]);
}
