"use client";

import { Star as IconStar } from "lucide-react";
import { useEffect, useState } from "react";

import { Emblem, Wordmark } from "@/components/brand/Logo";
import { LinkLoading, LinkOffline } from "@/components/LinkStatus";
import { localContent } from "@/data/content";
import { docDate, type DocLang } from "@/lib/admin/proposal-i18n";
import { getBrowserClient } from "@/lib/supabase";

type Person = { id: string; name: string; rolePt: string | null; roleEn: string | null; kind: "agent" | "driver"; photoUrl: string | null };
type Share = { answered: boolean; language: string | null; serviceTypeIds: string[]; startsAt: string; endsAt: string | null; days: string[]; team: Person[] };
type Rating = { rating: number | null; comment: string };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Data local de São Paulo ("YYYY-MM-DD") de um timestamptz
const localDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : "");

const COPY = {
  pt: {
    kicker: "Pesquisa de satisfação",
    lead: "Sua opinião ajuda a manter o padrão da equipe. Leva um minuto.",
    overall: "Como foi o serviço?",
    recommend: "Recomendaria a Dias Protection?",
    yes: "Sim",
    no: "Não",
    comment: "Comentário",
    commentPh: "O que foi bem e o que podemos melhorar",
    team: "Equipe",
    teamHint: "Dê uma nota a cada profissional (opcional).",
    agent: "Agente de segurança",
    driver: "Motorista",
    personComment: "Comentário sobre",
    respondent: "Seu nome",
    respondentPh: "Opcional",
    send: "Enviar avaliação",
    sending: "Enviando…",
    needOverall: "Dê uma nota ao serviço para enviar.",
    failed: "Não deu para enviar. Tente de novo em instantes.",
    stars: (n: number) => `${n} estrela${n > 1 ? "s" : ""}`,
    thanks: "Obrigado pela avaliação!",
    thanksText: "Sua resposta foi registrada. Conte com a gente no próximo serviço.",
    answered: "Esta pesquisa já foi respondida.",
    invalid: "Link expirado ou inválido",
    invalidHint: "Peça um novo link da pesquisa à Dias Protection.",
  },
  en: {
    kicker: "Satisfaction survey",
    lead: "Your feedback helps us keep the team's standard. It takes a minute.",
    overall: "How was the service?",
    recommend: "Would you recommend Dias Protection?",
    yes: "Yes",
    no: "No",
    comment: "Comment",
    commentPh: "What went well and what we can improve",
    team: "Team",
    teamHint: "Rate each professional (optional).",
    agent: "Security agent",
    driver: "Driver",
    personComment: "Comment about",
    respondent: "Your name",
    respondentPh: "Optional",
    send: "Send feedback",
    sending: "Sending…",
    needOverall: "Rate the service to send.",
    failed: "We couldn't send it. Please try again shortly.",
    stars: (n: number) => `${n} star${n > 1 ? "s" : ""}`,
    thanks: "Thank you for your feedback!",
    thanksText: "Your answer has been recorded. Count on us for your next service.",
    answered: "This survey has already been answered.",
    invalid: "Expired or invalid link",
    invalidHint: "Ask Dias Protection for a new survey link.",
  },
} as const;

function StarPicker({ value, onChange, label, size = "size-8", stars }: { value: number | null; onChange: (v: number) => void; label: string; size?: string; stars: (n: number) => string }) {
  return (
    <div className="flex" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={stars(n)}
          onClick={() => onChange(n)}
          className="grid size-12 place-items-center rounded-md hover:bg-white/6"
        >
          <IconStar className={`${size} ${value && n <= value ? "fill-[#f5c84c] text-[#f5c84c]" : "text-muted"}`} />
        </button>
      ))}
    </div>
  );
}

function Initials({ name }: { name: string }) {
  return (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/8 font-semibold text-silver">
      {name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("")}
    </span>
  );
}

const fieldClass = "w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-[0.9375rem] text-text placeholder:text-muted focus:border-line-strong";

// Página aberta pelo cliente a partir do link gerado no serviço (?t=código). Rota estática: os dados vêm da
// função survey_share e a resposta vai pela submit_survey, que só aceitam código válido e uma resposta por link.
export default function SurveyPage() {
  const [share, setShare] = useState<Share | null | "loading" | "offline">("loading");
  const [token, setToken] = useState("");
  const [langChoice, setLangChoice] = useState<DocLang | null>(null);
  const [overall, setOverall] = useState<number | null>(null);
  const [recommend, setRecommend] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [ratings, setRatings] = useState<Record<string, Rating>>({});
  const [respondent, setRespondent] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "failed" | "missing" | "done">("idle");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") ?? "";
    if (!uuid.test(t)) {
      setShare(null);
      return;
    }
    setToken(t);
    getBrowserClient()
      .rpc("survey_share", { p_token: t })
      .then(({ data, error }) => setShare(error ? "offline" : ((data as Share | null) ?? null)));
  }, []);

  // Idioma da página segue a escolha do cliente (leitor de tela e tradutor do navegador)
  const pageLang = share && typeof share === "object" ? (langChoice ?? (share.language === "en" ? "en" : "pt")) : null;
  useEffect(() => {
    if (pageLang) document.documentElement.lang = pageLang === "en" ? "en" : "pt-BR";
  }, [pageLang]);

  if (share === "loading") return <LinkLoading />;
  if (share === "offline") return <LinkOffline />;

  if (!share) {
    // Sem a pesquisa não dá para saber o idioma do cliente: português e inglês juntos
    return (
      <main className="grid min-h-dvh place-items-center bg-ink px-4 text-center">
        <div className="max-w-sm space-y-2">
          <p className="text-lg font-semibold">{COPY.pt.invalid}</p>
          <p className="text-[0.9375rem] text-muted">{COPY.pt.invalidHint}</p>
          <p className="pt-3 text-[0.8125rem] text-muted">
            {COPY.en.invalid} · {COPY.en.invalidHint}
          </p>
        </div>
      </main>
    );
  }

  const lang: DocLang = langChoice ?? (share.language === "en" ? "en" : "pt");
  const t = COPY[lang];
  const services = share.serviceTypeIds
    .map((id) => localContent.serviceTypes.find((s) => s.id === id)?.name[lang])
    .filter(Boolean)
    .join(" · ");
  const start = localDay(share.startsAt);
  const end = localDay(share.endsAt);
  const dates = share.days.length
    ? share.days.map((d) => docDate(d, lang)).join(", ")
    : [start, end && end !== start ? end : ""].filter(Boolean).map((d) => docDate(d, lang)).join(" – ");
  const setRating = (id: string, patch: Partial<Rating>) =>
    setRatings((r) => ({ ...r, [id]: { ...(r[id] ?? { rating: null, comment: "" }), ...patch } }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    if (!overall) {
      setState("missing");
      document.querySelector<HTMLButtonElement>("#overall button")?.focus();
      return;
    }
    setState("sending");
    const answer = {
      overall,
      recommend,
      comment,
      respondent,
      ratings: Object.entries(ratings)
        .filter(([, r]) => r.rating)
        .map(([agentId, r]) => ({ agentId, rating: r.rating, comment: r.comment })),
    };
    const { data, error } = await getBrowserClient().rpc("submit_survey", { p_token: token, p_answer: answer });
    setState(error || data !== true ? "failed" : "done");
  }

  const closed = state === "done" || share.answered;

  return (
    <main className="min-h-dvh bg-ink">
      <div className="mx-auto max-w-xl space-y-8 px-4 py-8 md:py-12">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-2 text-text">
            <Emblem className="h-11" />
            <Wordmark className="h-10" />
          </div>
          <div className="inline-flex gap-x-1" role="group" aria-label="Idioma / Language">
            {(["pt", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLangChoice(l)}
                className={`min-h-11 border-b-2 px-3 text-[0.875rem] font-medium transition-colors duration-200 ${
                  lang === l ? "border-text text-text" : "border-transparent text-muted hover:text-text"
                }`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </header>

        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t.kicker}</p>
          {services && <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.02em]">{services}</h1>}
          <p className="num text-[0.9375rem] text-silver">{dates}</p>
        </div>

        {closed ? (
          <div className="space-y-2 rounded-xl border border-line bg-ink-2 p-5">
            <p className="text-lg font-semibold">{state === "done" ? t.thanks : t.answered}</p>
            {state === "done" && <p className="text-[0.9375rem] text-muted">{t.thanksText}</p>}
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-8">
            <p className="text-[0.9375rem] text-muted">{t.lead}</p>

            <section className="space-y-5 rounded-xl border border-line bg-ink-2 p-4 md:p-5">
              <div id="overall" className="space-y-1">
                <h2 className="font-semibold">{t.overall}</h2>
                <StarPicker value={overall} onChange={setOverall} label={t.overall} size="size-9" stars={t.stars} />
                {state === "missing" && !overall && (
                  <p role="alert" className="text-[0.875rem] text-danger">
                    {t.needOverall}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <h2 className="font-semibold">{t.recommend}</h2>
                <div className="flex gap-2">
                  {([true, false] as const).map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      aria-pressed={recommend === v}
                      onClick={() => setRecommend(recommend === v ? null : v)}
                      className={`min-h-11 rounded-full border px-5 text-[0.9375rem] font-medium transition-colors ${
                        recommend === v ? "border-text bg-text text-ink" : "border-line-strong text-text hover:border-silver"
                      }`}
                    >
                      {v ? t.yes : t.no}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block space-y-1.5">
                <span className="text-[0.875rem] font-medium text-silver">{t.comment}</span>
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t.commentPh} rows={3} maxLength={2000} className={`${fieldClass} resize-none`} />
              </label>
            </section>

            {share.team.length > 0 && (
              <section className="space-y-3">
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">
                    {t.team} · {share.team.length}
                  </h2>
                  <p className="text-[0.875rem] text-muted">{t.teamHint}</p>
                </div>
                <ul className="space-y-3">
                  {share.team.map((p) => {
                    const r = ratings[p.id];
                    const role = (lang === "en" ? p.roleEn : p.rolePt) || (p.kind === "driver" ? t.driver : t.agent);
                    return (
                      <li key={p.id} className="space-y-3 rounded-xl border border-line bg-ink-2 p-4">
                        <div className="flex items-center gap-3">
                          {p.photoUrl ? <img src={p.photoUrl} alt="" className="size-14 shrink-0 rounded-full object-cover" /> : <Initials name={p.name} />}
                          <div className="min-w-0">
                            <p className="font-semibold leading-tight">{p.name}</p>
                            <p className="text-[0.875rem] text-muted">{role}</p>
                          </div>
                        </div>
                        <StarPicker value={r?.rating ?? null} onChange={(v) => setRating(p.id, { rating: v })} label={p.name} size="size-7" stars={t.stars} />
                        {r?.rating && (
                          <input
                            value={r.comment}
                            onChange={(e) => setRating(p.id, { comment: e.target.value })}
                            placeholder={`${t.personComment} ${p.name.split(" ")[0]}`}
                            aria-label={`${t.personComment} ${p.name}`}
                            maxLength={1000}
                            className={`${fieldClass} min-h-11`}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <label className="block space-y-1.5">
              <span className="text-[0.875rem] font-medium text-silver">{t.respondent}</span>
              <input value={respondent} onChange={(e) => setRespondent(e.target.value)} placeholder={t.respondentPh} autoComplete="name" maxLength={120} className={`${fieldClass} min-h-11`} />
            </label>

            <div className="space-y-2">
              {state === "failed" && (
                <p role="alert" className="text-[0.875rem] text-danger">
                  {t.failed}
                </p>
              )}
              <button
                type="submit"
                disabled={state === "sending"}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-text px-5 text-[0.9375rem] font-medium text-ink hover:bg-white disabled:opacity-50"
              >
                {state === "sending" ? t.sending : t.send}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
