import type { DocLang } from "./proposal-i18n";
import type { Proposal, Risk, RiskLevel, RiskScore, RiskSupportKind } from "./types";

export const RISK_LEVELS: RiskLevel[] = ["low", "medium", "high", "critical"];

export const riskLevelLabel: Record<DocLang, Record<RiskLevel, string>> = {
  pt: { low: "Baixo", medium: "Médio", high: "Alto", critical: "Crítico" },
  en: { low: "Low", medium: "Medium", high: "High", critical: "Critical" },
};

export const riskScoreLabel: Record<DocLang, Record<RiskScore, string>> = {
  pt: { 1: "Baixa", 2: "Média", 3: "Alta" },
  en: { 1: "Low", 2: "Medium", 3: "High" },
};

// Cor do nível no documento (folha branca) e no painel (fundo escuro)
export const riskLevelColor: Record<RiskLevel, string> = {
  low: "#2f7d4f",
  medium: "#b7791f",
  high: "#c2410c",
  critical: "#b91c1c",
};

// Matriz 3×3: probabilidade × impacto → nível
export function threatLevel(likelihood: RiskScore, impact: RiskScore): RiskLevel {
  const score = likelihood * impact;
  return score >= 9 ? "critical" : score >= 6 ? "high" : score >= 3 ? "medium" : "low";
}

// Ameaças comuns em proteção executiva; no documento em inglês saem traduzidas
export const THREAT_PRESETS: Record<string, string> = {
  "Roubo ou assalto em trânsito": "Robbery in transit",
  "Sequestro ou sequestro relâmpago": "Kidnapping or express kidnapping",
  "Abordagem em semáforo ou trânsito parado": "Approach at traffic lights or in stopped traffic",
  "Furto de bagagem, equipamentos ou documentos": "Theft of luggage, equipment or documents",
  "Manifestação ou aglomeração no trajeto": "Protest or crowd along the route",
  "Assédio de fãs ou imprensa": "Harassment by fans or press",
  "Exposição da agenda em redes sociais": "Itinerary exposed on social media",
  "Acidente de trânsito": "Traffic accident",
  "Emergência médica": "Medical emergency",
  "Enchente ou chuva forte": "Flooding or heavy rain",
};

export const supportKindLabel: Record<DocLang, Record<RiskSupportKind, string>> = {
  pt: { hospital: "Hospital", police: "Delegacia", fire: "Bombeiros", other: "Apoio" },
  en: { hospital: "Hospital", police: "Police station", fire: "Fire station", other: "Support" },
};

export function blankRisk(): Risk {
  return {
    level: "medium",
    summary: "",
    threats: [],
    places: [],
    routes: [],
    measures: "",
    emergency: "",
    support: [],
    comms: "",
    codes: [],
    revisions: [],
    preparedBy: "",
    approvedBy: "",
    distribution: "",
    en: {},
  };
}

// Análises salvas antes dos pontos de apoio, comunicação e versão não têm esses campos
export function normalizeRisk(risk: Partial<Risk>): Risk {
  return { ...blankRisk(), ...risk };
}

// Textos digitados na análise que entram na aba Inglês (ameaças do catálogo já têm tradução)
export function riskTexts(risk: Proposal["risk"]): string[] {
  if (!risk) return [];
  risk = normalizeRisk(risk);
  return [
    risk.summary,
    ...risk.threats.flatMap((x) => [THREAT_PRESETS[x.threat] ? "" : x.threat, x.measures]),
    ...risk.places.flatMap((x) => [x.name, x.notes]),
    ...risk.routes.flatMap((x) => [x.from, x.to, x.notes]),
    ...risk.measures.split("\n"),
    ...risk.emergency.split("\n"),
    ...risk.support.flatMap((x) => [x.name, x.distance]),
    ...risk.comms.split("\n"),
    ...risk.codes.map((x) => x.meaning),
    ...risk.revisions.map((x) => x.notes),
  ];
}
