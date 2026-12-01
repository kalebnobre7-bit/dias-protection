"use client";

import { ArrowLeft as IconBack, Printer as IconPrint } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { DocBrandHeader, DocLabel, DocSheet, DocShell as Shell } from "@/components/admin/doc";
import { today } from "@/components/admin/ShareLinks";
import { localContent } from "@/data/content";
import { useSession } from "@/lib/admin/auth";
import { serviceTypeName } from "@/lib/admin/catalog";
import { brl } from "@/lib/admin/labels";
import { jobDates } from "@/lib/admin/overtime";
import { docDate, type DocLang } from "@/lib/admin/proposal-i18n";
import { useTable } from "@/lib/admin/store";
import type { Job } from "@/lib/admin/types";

// Relatório do cliente por período: serviços concluídos, dias, valores, equipe e satisfação.
// Feito para renovação de contrato; da equipe, só nome e função (nada de documento ou contato)

const LABELS = {
  pt: {
    kind: "Relatório de serviços",
    period: "Período",
    summary: "Resumo",
    services: "Serviços",
    days: "Dias de operação",
    total: "Valor total",
    satisfaction: "Satisfação",
    recommend: "recomendariam",
    detail: "Serviços realizados",
    date: "Data",
    service: "Serviço",
    route: "Local",
    value: "Valor",
    team: "Equipe envolvida",
    role: "Função",
    jobs: "Serviços",
    rating: "Nota dos clientes",
    feedback: "O que o cliente disse",
    none: "Nenhum serviço concluído neste período.",
    to: "a",
  },
  en: {
    kind: "Service report",
    period: "Period",
    summary: "Summary",
    services: "Services",
    days: "Operating days",
    total: "Total value",
    satisfaction: "Satisfaction",
    recommend: "would recommend",
    detail: "Services delivered",
    date: "Date",
    service: "Service",
    route: "Location",
    value: "Value",
    team: "Team involved",
    role: "Role",
    jobs: "Services",
    rating: "Client rating",
    feedback: "Client feedback",
    none: "No completed services in this period.",
    to: "to",
  },
} as const;

const serviceName = (j: Job, lang: DocLang) =>
  (j.serviceTypeIds.length ? j.serviceTypeIds : [j.serviceTypeId])
    .map((id) => (lang === "en" && localContent.serviceTypes.find((s) => s.id === id)?.name.en) || serviceTypeName(id))
    .join(" + ");
const average = (values: number[]) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);
const stars = (value: number | null, lang: DocLang) => (value === null ? "—" : `${value.toLocaleString(lang === "en" ? "en-US" : "pt-BR", { maximumFractionDigits: 1 })} / 5`);

export default function ClientReportPage() {
  const session = useSession();
  const { rows: clients, loading } = useTable("clients");
  const { rows: jobs, loading: jobsLoading } = useTable("jobs");
  const { rows: agents } = useTable("agents");
  const { rows: surveys } = useTable("surveys");
  const [id, setId] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [langChoice, setLangChoice] = useState<DocLang | null>(null);

  // Período vem de ?de=&ate=; sem ele, do começo do ano até hoje
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setId(params.get("id"));
    setFrom(params.get("de") || `${today().slice(0, 4)}-01-01`);
    setTo(params.get("ate") || today());
  }, []);

  const setPeriod = (key: "de" | "ate", value: string) => {
    (key === "de" ? setFrom : setTo)(value);
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
  };

  if (session === "loading" || loading || jobsLoading || id === null) return <div className="min-h-dvh bg-[#e9ebee]" />;
  if (session === "out") {
    return (
      <Shell>
        <p className="text-center text-muted">
          Faça login no{" "}
          <Link href="/admin/login" className="text-accent">
            painel
          </Link>{" "}
          para ver este relatório.
        </p>
      </Shell>
    );
  }

  const client = clients.find((c) => c.id === id);
  if (!client) {
    return (
      <Shell>
        <p className="text-center text-muted">Cliente não encontrado.</p>
      </Shell>
    );
  }

  const lang: DocLang = langChoice ?? (client.language === "en" ? "en" : "pt");
  const t = LABELS[lang];
  // Serviços concluídos que começaram dentro do período
  const done = jobs
    .filter((j) => j.clientId === client.id && j.status === "done" && j.startsAt.slice(0, 10) >= from && j.startsAt.slice(0, 10) <= to)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const doneIds = new Set(done.map((j) => j.id));
  const answered = surveys.filter((s) => doneIds.has(s.jobId) && s.answeredAt).sort((a, b) => a.answeredAt.localeCompare(b.answeredAt));
  const operatingDays = new Set(done.flatMap(jobDates)).size;
  const total = done.reduce((s, j) => s + j.price, 0);
  const overall = average(answered.flatMap((s) => (s.overall === null ? [] : [s.overall])));
  const recommendVotes = answered.filter((s) => s.recommend !== null);
  const recommend = recommendVotes.length ? Math.round((recommendVotes.filter((s) => s.recommend).length / recommendVotes.length) * 100) : null;
  // Equipe: quem trabalhou, em quantos serviços e a média das notas que o cliente deu
  const team = agents
    .map((a) => ({
      agent: a,
      count: done.filter((j) => j.agentIds.includes(a.id)).length,
      rating: average(answered.flatMap((s) => s.ratings.filter((r) => r.agentId === a.id && r.rating > 0).map((r) => r.rating))),
    }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || a.agent.name.localeCompare(b.agent.name));
  const comments = answered.filter((s) => s.comment.trim());
  const dateOf = (j: Job) => {
    const dates = jobDates(j);
    return dates.length > 1 ? `${docDate(dates[0], lang)} ${t.to} ${docDate(dates.at(-1) ?? "", lang)}` : docDate(dates[0] ?? "", lang);
  };

  return (
    <Shell
      toolbar={
        <>
          <Link href="/admin/clientes" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-[0.9375rem] hover:border-silver">
            <IconBack className="size-4" /> Clientes
          </Link>
          <label className="flex items-center gap-2 text-[0.875rem] text-muted">
            De
            <input type="date" className="input sm:!min-h-9 !w-auto" value={from} onChange={(e) => setPeriod("de", e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-[0.875rem] text-muted">
            até
            <input type="date" className="input sm:!min-h-9 !w-auto" value={to} onChange={(e) => setPeriod("ate", e.target.value)} />
          </label>
          <div className="inline-flex gap-x-1" role="group" aria-label="Idioma do relatório">
            {(["pt", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLangChoice(l)}
                className={`min-h-11 border-b-2 px-3 text-[0.875rem] sm:min-h-9 font-medium transition-colors duration-200 ${
                  lang === l ? "border-text text-text" : "border-transparent text-muted hover:text-text"
                }`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-text px-5 text-[0.9375rem] font-medium text-ink hover:bg-white"
          >
            <IconPrint className="size-4" /> Imprimir / Salvar PDF
          </button>
        </>
      }
    >
      <DocSheet>
        <DocBrandHeader kind={t.kind}>
          <p className="mt-2 text-[1.1875rem] font-semibold leading-tight">{client.company || client.name}</p>
          <p className="text-[0.875rem] text-[#141922]/65">
            {docDate(from, lang)} {t.to} {docDate(to, lang)}
          </p>
        </DocBrandHeader>

        <section className="mt-8">
          <DocLabel>{t.summary}</DocLabel>
          <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#141922]/12 bg-[#141922]/12 sm:grid-cols-4">
            {[
              [t.services, String(done.length)],
              [t.days, String(operatingDays)],
              [t.total, brl.format(total)],
              [t.satisfaction, overall === null ? "—" : `${stars(overall, lang)}${recommend === null ? "" : ` · ${recommend}% ${t.recommend}`}`],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-4 py-3">
                <dt className="text-[0.75rem] text-[#141922]/55">{label}</dt>
                <dd className="num mt-1 text-[1.0625rem] font-semibold leading-snug">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-8">
          <DocLabel>{t.detail}</DocLabel>
          {done.length ? (
            <table className="mt-3 w-full text-left text-[0.875rem]">
              <thead className="text-[0.75rem] uppercase tracking-[0.08em] text-[#141922]/55">
                <tr className="border-b border-[#141922]/15">
                  <th className="py-2 pr-3 font-semibold">{t.date}</th>
                  <th className="py-2 pr-3 font-semibold">{t.service}</th>
                  <th className="hidden py-2 pr-3 font-semibold sm:table-cell">{t.route}</th>
                  <th className="py-2 text-right font-semibold">{t.value}</th>
                </tr>
              </thead>
              <tbody>
                {done.map((j) => (
                  <tr key={j.id} className="break-inside-avoid border-b border-[#141922]/8 align-top">
                    <td className="num whitespace-nowrap py-2 pr-3">{dateOf(j)}</td>
                    <td className="py-2 pr-3">
                      {serviceName(j, lang)}
                      {/* Celular: trajeto embaixo do serviço */}
                      <span className="block text-[0.8125rem] text-[#141922]/65 sm:hidden">{[j.origin, j.destination].filter(Boolean).join(" → ")}</span>
                    </td>
                    <td className="hidden py-2 pr-3 text-[#141922]/65 sm:table-cell">{[j.origin, j.destination].filter(Boolean).join(" → ")}</td>
                    <td className="num whitespace-nowrap py-2 text-right">{brl.format(j.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-[0.875rem] text-[#141922]/55">{t.none}</p>
          )}
        </section>

        {team.length > 0 && (
          <section className="mt-8 break-inside-avoid">
            <DocLabel>{t.team}</DocLabel>
            <table className="mt-3 w-full text-left text-[0.875rem]">
              <thead className="text-[0.75rem] uppercase tracking-[0.08em] text-[#141922]/55">
                <tr className="border-b border-[#141922]/15">
                  <th className="py-2 pr-3 font-semibold">{lang === "en" ? "Name" : "Nome"}</th>
                  <th className="py-2 pr-3 font-semibold">{t.role}</th>
                  <th className="py-2 pr-3 text-right font-semibold">{t.jobs}</th>
                  <th className="py-2 text-right font-semibold">{t.rating}</th>
                </tr>
              </thead>
              <tbody>
                {team.map(({ agent: a, count, rating }) => (
                  <tr key={a.id} className="border-b border-[#141922]/8">
                    <td className="py-2 pr-3 font-medium">{a.name}</td>
                    <td className="py-2 pr-3 text-[#141922]/65">{(lang === "en" && a.roleEn) || a.rolePt}</td>
                    <td className="num py-2 pr-3 text-right">{count}</td>
                    <td className="num py-2 text-right">{stars(rating, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {comments.length > 0 && (
          <section className="mt-8">
            <DocLabel>{t.feedback}</DocLabel>
            <ul className="mt-3 space-y-3">
              {comments.map((s) => (
                <li key={s.id} className="break-inside-avoid border-l-2 border-[#141922]/20 pl-4 text-[0.875rem] leading-relaxed">
                  <p>“{s.comment.trim()}”</p>
                  <p className="mt-1 text-[0.8125rem] text-[#141922]/55">
                    {[s.respondent, docDate(s.answeredAt.slice(0, 10), lang), s.overall === null ? "" : stars(s.overall, lang)].filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </DocSheet>
    </Shell>
  );
}
