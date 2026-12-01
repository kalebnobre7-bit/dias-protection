"use client";

import { ArrowLeft as IconBack, Printer as IconPrint } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { DocBrandHeader, DocLabel, DocSheet, DocShell as Shell } from "@/components/admin/doc";
import { today } from "@/components/admin/ShareLinks";
import { localContent } from "@/data/content";
import { useSession } from "@/lib/admin/auth";
import { formatDateLong } from "@/lib/admin/labels";
import { docDate, docPeriod, docText, type DocLang } from "@/lib/admin/proposal-i18n";
import { normalizeRisk, riskLevelColor, riskLevelLabel, riskScoreLabel, supportKindLabel, THREAT_PRESETS, threatLevel } from "@/lib/admin/risk";
import { useSettings } from "@/lib/admin/settings";
import { useTable } from "@/lib/admin/store";
import type { RiskLevel, RiskScore } from "@/lib/admin/types";

const LABELS = {
  pt: {
    kind: "Análise de risco",
    confidential: "Confidencial",
    issuedOn: "Emitido em",
    client: "Cliente",
    period: "Período",
    location: "Local",
    overall: "Nível geral",
    summary: "Resumo da operação",
    threats: "Ameaças",
    threat: "Ameaça",
    likelihood: "Probabilidade",
    impact: "Impacto",
    level: "Nível",
    matrix: "Matriz de risco",
    places: "Locais",
    place: "Local",
    notes: "Observações",
    routes: "Rotas",
    route: "Trajeto",
    main: "Principal",
    alternative: "Alternativa",
    measures: "Medidas e protocolos",
    emergency: "Emergência",
    team: "Equipe designada",
    version: "Versão",
    support: "Pontos de apoio",
    distance: "Distância",
    comms: "Plano de comunicação",
    codes: "Códigos da equipe",
    revisions: "Controle de versão",
    date: "Data",
    by: "Responsável",
    changes: "Alterações",
    preparedBy: "Elaborado por",
    approvedBy: "Aprovado por",
    distribution: "Distribuição",
    footer: "Documento confidencial. Distribuição restrita ao cliente e à equipe designada.",
  },
  en: {
    kind: "Risk assessment",
    confidential: "Confidential",
    issuedOn: "Issued on",
    client: "Client",
    period: "Period",
    location: "Location",
    overall: "Overall level",
    summary: "Operation summary",
    threats: "Threats",
    threat: "Threat",
    likelihood: "Likelihood",
    impact: "Impact",
    level: "Level",
    matrix: "Risk matrix",
    places: "Locations",
    place: "Location",
    notes: "Notes",
    routes: "Routes",
    route: "Route",
    main: "Main",
    alternative: "Alternative",
    measures: "Measures and protocols",
    emergency: "Emergency",
    team: "Assigned team",
    version: "Version",
    support: "Support points",
    distance: "Distance",
    comms: "Communication plan",
    codes: "Team codes",
    revisions: "Version control",
    date: "Date",
    by: "Owner",
    changes: "Changes",
    preparedBy: "Prepared by",
    approvedBy: "Approved by",
    distribution: "Distribution",
    footer: "Confidential document. Distribution restricted to the client and the assigned team.",
  },
} as const;

const SCORES: RiskScore[] = [1, 2, 3];
const th = "py-2 pr-3 text-left text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[#141922]/55";
const td = "py-2.5 pr-3 align-top";

function Level({ level, lang }: { level: RiskLevel; lang: DocLang }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold" style={{ color: riskLevelColor[level] }}>
      <span className="size-2 rounded-full" style={{ background: riskLevelColor[level] }} />
      {riskLevelLabel[lang][level]}
    </span>
  );
}

// Análise de risco da proposta: folha A4 interna (ameaças, locais, rotas, pontos de apoio, medidas, comunicação, equipe e versão), PT/EN.
// Rota estática como o documento da proposta; a proposta vem de ?id=
export default function RiskDocumentPage() {
  const session = useSession();
  const { rows: proposals, loading } = useTable("proposals");
  const { rows: clients } = useTable("clients");
  const { rows: agents } = useTable("agents");
  const { settings, loading: settingsLoading } = useSettings();
  const [id, setId] = useState<string | null>(null);
  const [langChoice, setLangChoice] = useState<DocLang | null>(null);

  useEffect(() => setId(new URLSearchParams(window.location.search).get("id")), []);

  if (session === "loading" || loading || settingsLoading || id === null) return <div className="min-h-dvh bg-[#e9ebee]" />;
  if (session === "out") {
    return (
      <Shell>
        <p className="text-center text-muted">
          Faça login no{" "}
          <Link href="/admin/login" className="text-accent">
            painel
          </Link>{" "}
          para ver este documento.
        </p>
      </Shell>
    );
  }

  const p = proposals.find((x) => x.id === id);
  const risk = p?.risk ? normalizeRisk(p.risk) : null;
  if (!p || !risk) {
    return (
      <Shell>
        <p className="text-center text-muted">{p ? "Esta proposta ainda não tem análise de risco. Monte na aba Risco da proposta." : "Proposta não encontrada."}</p>
      </Shell>
    );
  }

  const client = clients.find((c) => c.id === p.clientId) ?? null;
  // Equipe só com nome e função: telefone, documento e CNH ficam fora
  const team = p.agentIds.map((x) => agents.find((a) => a.id === x)).filter((a) => a !== undefined);
  const lang: DocLang = langChoice ?? (client?.language === "en" ? "en" : "pt");
  const t = LABELS[lang];
  // Traduções da análise (risk.en) e, para textos iguais aos da proposta, as da proposta
  const en = { ...p.en, ...risk.en };
  const tx = (text: string) => docText(text, lang, en);
  const threatName = (text: string) => (lang === "en" && THREAT_PRESETS[text] && !en[text] ? THREAT_PRESETS[text] : tx(text));
  const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
  const threats = risk.threats.filter((x) => x.threat.trim());
  const places = risk.places.filter((x) => x.name.trim());
  const routes = risk.routes.filter((x) => x.from.trim() || x.to.trim());
  const measures = lines(risk.measures);
  const emergency = lines(risk.emergency);
  const support = risk.support.filter((x) => x.name.trim());
  const comms = lines(risk.comms);
  const codes = risk.codes.filter((x) => x.word.trim());
  const revisions = risk.revisions.filter((x) => x.version.trim());
  const distribution = lines(risk.distribution);
  // Versão vigente = última revisão; sem revisão, vale a data de hoje
  const current = revisions.at(-1);
  const signers = ([
    [t.preparedBy, risk.preparedBy],
    [t.approvedBy, risk.approvedBy],
  ] as const).filter(([, v]) => v.trim());
  const company = { ...settings.company, brandName: localContent.company.brandName, tagline: localContent.company.tagline };
  const highlights = ([
    [t.client, client ? client.company || client.name : ""],
    [t.period, tx(docPeriod(p, lang))],
    [t.location, tx(p.location)],
  ] as const).filter(([, v]) => v);

  return (
    <Shell
      toolbar={
        <>
          <Link href="/admin/propostas" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-[0.9375rem] hover:border-silver">
            <IconBack className="size-4" /> Propostas
          </Link>
          <span className="text-[0.875rem] text-muted">{p.number} · Análise de risco</span>
          <div className="inline-flex gap-x-1" role="group" aria-label="Idioma do documento">
            {(["pt", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLangChoice(l)}
                className={`min-h-9 border-b-2 px-3 text-[0.875rem] font-medium transition-colors duration-200 ${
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
          <p className="mt-2 text-[0.8125rem] text-[#141922]/65">
            {t.issuedOn} {docDate(current?.date || today(), lang)}
          </p>
          {current && (
            <p className="mt-0.5 text-[0.8125rem] text-[#141922]/65">
              {t.version} {current.version}
            </p>
          )}
          <p className="mt-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-[#b91c1c]">{t.confidential}</p>
        </DocBrandHeader>

        <section className="mt-8">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] md:text-[2rem]">{tx(p.title) || t.kind}</h1>
          <dl className="mt-6 grid grid-cols-2 gap-2 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
            {highlights.map(([label, value]) => (
              <div key={label} className="rounded-lg bg-[#141922]/[0.05] px-4 py-3">
                <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[#141922]/55">{label}</dt>
                <dd className="mt-1 text-[0.9375rem] font-semibold leading-snug">{value}</dd>
              </div>
            ))}
            <div className="rounded-lg bg-[#141922] px-4 py-3 text-white">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-white/60">{t.overall}</dt>
              <dd className="mt-1 flex items-center gap-2 text-[1.125rem] font-semibold leading-snug">
                <span className="size-2.5 rounded-full" style={{ background: riskLevelColor[risk.level] }} />
                {riskLevelLabel[lang][risk.level]}
              </dd>
            </div>
          </dl>
          {risk.summary.trim() && (
            <div className="mt-2 rounded-lg bg-[#141922]/[0.05] px-4 py-3">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-[#141922]/55">{t.summary}</p>
              <p className="mt-1.5 whitespace-pre-line text-[0.9375rem] leading-relaxed">{tx(risk.summary)}</p>
            </div>
          )}
        </section>

        {threats.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <DocLabel>{t.threats}</DocLabel>
            <table className="mt-3 w-full text-[0.875rem]">
              <thead className="border-b border-[#141922]/25">
                <tr>
                  <th className={th}>{t.threat}</th>
                  <th className={`${th} hidden sm:table-cell`}>{t.likelihood}</th>
                  <th className={`${th} hidden sm:table-cell`}>{t.impact}</th>
                  <th className={`${th} !pr-0`}>{t.level}</th>
                </tr>
              </thead>
              <tbody>
                {threats.map((x) => (
                  <tr key={x.id} className="border-b border-[#141922]/10">
                    <td className={td}>
                      <p className="font-medium">{threatName(x.threat)}</p>
                      {x.measures.trim() && <p className="mt-0.5 text-[0.8125rem] text-[#141922]/70">{tx(x.measures)}</p>}
                    </td>
                    <td className={`${td} hidden sm:table-cell`}>{riskScoreLabel[lang][x.likelihood]}</td>
                    <td className={`${td} hidden sm:table-cell`}>{riskScoreLabel[lang][x.impact]}</td>
                    <td className={`${td} !pr-0`}>
                      <Level level={threatLevel(x.likelihood, x.impact)} lang={lang} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Matriz 3×3: impacto no eixo vertical, probabilidade no horizontal; número = ameaças na célula */}
            <div className="mt-6 flex items-end gap-3">
              <p className="w-4 shrink-0 self-center text-[0.625rem] font-semibold uppercase tracking-[0.12em] text-[#141922]/55 [writing-mode:vertical-rl] rotate-180">{t.impact}</p>
              <div>
                <DocLabel className="mb-2">{t.matrix}</DocLabel>
                <div className="grid grid-cols-[auto_repeat(3,3.25rem)] gap-1 text-[0.75rem]">
                  {[...SCORES].reverse().map((impact) => (
                    <div key={impact} className="contents">
                      <span className="flex items-center pr-1 text-[#141922]/60">{riskScoreLabel[lang][impact]}</span>
                      {SCORES.map((likelihood) => {
                        const level = threatLevel(likelihood, impact);
                        const count = threats.filter((x) => x.likelihood === likelihood && x.impact === impact).length;
                        return (
                          <span
                            key={likelihood}
                            className="grid h-9 place-items-center rounded font-semibold"
                            style={{ background: `${riskLevelColor[level]}${count ? "e6" : "26"}`, color: count ? "#fff" : riskLevelColor[level] }}
                          >
                            {count || ""}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                  <span />
                  {SCORES.map((n) => (
                    <span key={n} className="text-center text-[#141922]/60">
                      {riskScoreLabel[lang][n]}
                    </span>
                  ))}
                </div>
                <p className="mt-1 pl-12 text-[0.625rem] font-semibold uppercase tracking-[0.12em] text-[#141922]/55">{t.likelihood}</p>
              </div>
            </div>
          </section>
        )}

        {places.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <DocLabel>{t.places}</DocLabel>
            <table className="mt-3 w-full text-[0.875rem]">
              <thead className="border-b border-[#141922]/25">
                <tr>
                  <th className={th}>{t.place}</th>
                  <th className={`${th} !pr-0`}>{t.level}</th>
                </tr>
              </thead>
              <tbody>
                {places.map((x) => (
                  <tr key={x.id} className="border-b border-[#141922]/10">
                    <td className={td}>
                      <p className="font-medium">{tx(x.name)}</p>
                      {x.notes.trim() && <p className="mt-0.5 text-[0.8125rem] text-[#141922]/70">{tx(x.notes)}</p>}
                    </td>
                    <td className={`${td} !pr-0`}>
                      <Level level={x.level} lang={lang} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {routes.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <DocLabel>{t.routes}</DocLabel>
            <table className="mt-3 w-full text-[0.875rem]">
              <thead className="border-b border-[#141922]/25">
                <tr>
                  <th className={th}>{t.route}</th>
                  <th className={`${th} !pr-0`}>{t.level}</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((x) => (
                  <tr key={x.id} className="border-b border-[#141922]/10">
                    <td className={td}>
                      <p className="font-medium">
                        {tx(x.from)} → {tx(x.to)}
                        <span className="ml-2 text-[0.75rem] font-normal text-[#141922]/55">{x.alternative ? t.alternative : t.main}</span>
                      </p>
                      {x.notes.trim() && <p className="mt-0.5 text-[0.8125rem] text-[#141922]/70">{tx(x.notes)}</p>}
                    </td>
                    <td className={`${td} !pr-0`}>
                      <Level level={x.level} lang={lang} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {support.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <DocLabel>{t.support}</DocLabel>
            <table className="mt-3 w-full text-[0.875rem]">
              <thead className="border-b border-[#141922]/25">
                <tr>
                  <th className={th}>{t.place}</th>
                  <th className={`${th} !pr-0 text-right`}>{t.distance}</th>
                </tr>
              </thead>
              <tbody>
                {support.map((x) => (
                  <tr key={x.id} className="border-b border-[#141922]/10">
                    <td className={td}>
                      <p className="font-medium">
                        <span className="mr-2 text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[#141922]/55">{supportKindLabel[lang][x.kind]}</span>
                        {tx(x.name)}
                      </p>
                      {(x.address.trim() || x.phone.trim()) && (
                        <p className="mt-0.5 text-[0.8125rem] text-[#141922]/70">{[x.address.trim(), x.phone.trim()].filter(Boolean).join(" · ")}</p>
                      )}
                    </td>
                    <td className={`${td} !pr-0 whitespace-nowrap text-right`}>{tx(x.distance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {(measures.length > 0 || emergency.length > 0) && (
          <section className="mt-10 grid gap-8 break-inside-avoid sm:grid-cols-2">
            {([
              [t.measures, measures],
              [t.emergency, emergency],
            ] as const).map(
              ([label, items]) =>
                items.length > 0 && (
                  <div key={label}>
                    <DocLabel>{label}</DocLabel>
                    <ul className="mt-3 space-y-1.5 text-[0.875rem] leading-relaxed">
                      {items.map((line) => (
                        <li key={line} className="flex gap-2">
                          <span className="mt-2 size-1 shrink-0 rounded-full bg-[#141922]/50" />
                          {tx(line)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
            )}
          </section>
        )}

        {(comms.length > 0 || codes.length > 0) && (
          <section className="mt-10 grid gap-8 break-inside-avoid sm:grid-cols-2">
            {comms.length > 0 && (
              <div>
                <DocLabel>{t.comms}</DocLabel>
                <ul className="mt-3 space-y-1.5 text-[0.875rem] leading-relaxed">
                  {comms.map((line) => (
                    <li key={line} className="flex gap-2">
                      <span className="mt-2 size-1 shrink-0 rounded-full bg-[#141922]/50" />
                      {tx(line)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {codes.length > 0 && (
              <div>
                <DocLabel>{t.codes}</DocLabel>
                <dl className="mt-3 text-[0.875rem]">
                  {codes.map((x) => (
                    <div key={x.id} className="flex gap-3 border-b border-[#141922]/10 py-1.5">
                      <dt className="w-28 shrink-0 font-semibold">{x.word}</dt>
                      <dd className="text-[#141922]/75">{tx(x.meaning)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </section>
        )}

        {team.length > 0 && (
          <section className="mt-10 break-inside-avoid">
            <DocLabel>{t.team}</DocLabel>
            <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-[0.875rem] sm:grid-cols-2">
              {team.map((a) => (
                <li key={a.id} className="flex justify-between gap-3 border-b border-[#141922]/10 py-1.5">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-[#141922]/60">{lang === "en" ? a.roleEn || a.rolePt : a.rolePt}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(revisions.length > 0 || signers.length > 0 || distribution.length > 0) && (
          <section className="mt-10 break-inside-avoid">
            <DocLabel>{t.revisions}</DocLabel>
            {revisions.length > 0 && (
              <table className="mt-3 w-full text-[0.875rem]">
                <thead className="border-b border-[#141922]/25">
                  <tr>
                    <th className={th}>{t.version}</th>
                    <th className={th}>{t.date}</th>
                    <th className={`${th} !pr-0`}>{t.changes}</th>
                  </tr>
                </thead>
                <tbody>
                  {revisions.map((x) => (
                    <tr key={x.id} className="border-b border-[#141922]/10">
                      <td className={`${td} font-semibold`}>{x.version}</td>
                      <td className={`${td} whitespace-nowrap`}>{x.date ? docDate(x.date, lang) : ""}</td>
                      <td className={`${td} !pr-0`}>
                        {tx(x.notes)}
                        {x.by.trim() && <span className="block text-[0.8125rem] text-[#141922]/60">{x.by}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {distribution.length > 0 && (
              <p className="mt-4 text-[0.8125rem] text-[#141922]/70">
                <span className="font-semibold text-[#141922]">{t.distribution}:</span> {distribution.join(" · ")}
              </p>
            )}
            {/* Assinaturas: linha em branco para assinar o impresso */}
            {signers.length > 0 && (
              <div className="mt-10 grid gap-10 sm:grid-cols-2">
                {signers.map(([label, name]) => (
                  <div key={label} className="border-t border-[#141922]/40 pt-2 text-[0.8125rem]">
                    <p className="font-semibold">{name}</p>
                    <p className="text-[#141922]/60">{label}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <footer className="mt-10 border-t border-[#141922]/15 pt-4 text-[0.75rem] text-[#141922]/55">
          <p>{t.footer}</p>
          <p className="mt-1">{[company.brandName, company.city, company.tagline].filter(Boolean).join(" · ")}</p>
        </footer>
      </DocSheet>
      <p className="mx-auto mt-6 max-w-[210mm] text-center text-xs text-muted print:hidden">
        Gerado em {formatDateLong(today())}. Na janela de impressão, escolha “Salvar como PDF” e desative cabeçalhos e rodapés.
      </p>
    </Shell>
  );
}
