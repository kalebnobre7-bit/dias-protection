"use client";

import { localContent } from "@/data/content";

import { DEFAULT_DAILY_HOURS, DEFAULT_PAYMENT, DEFAULT_TERMS, ITEM_PRESETS, UNITS, withDailyHours } from "./proposals";
import { useTable } from "./store";
import type { Settings } from "./types";

// Padrões do código: valem enquanto o Gabriel não salvar a tela Configurações (e para campo que faltar)
const { company } = localContent;
export const DEFAULT_SETTINGS: Settings = {
  id: "app",
  company: {
    founderName: company.founderName,
    founderRole: company.founderRole.pt,
    legalName: company.legalName,
    whatsapp: company.whatsapp,
    email: company.email,
    instagram: company.instagram,
    city: company.city,
  },
  proposal: {
    validityDays: 10,
    paymentTerms: DEFAULT_PAYMENT,
    terms: DEFAULT_TERMS,
    units: UNITS,
    presets: ITEM_PRESETS,
    pricingTemplates: [],
  },
  costs: {
    categories: ["Combustível", "Pedágio", "Alimentação", "Motorista", "Comissão", "Aluguel Veículo", "Transporte", "Amenidades", "Outros"],
    fixed: [],
    dailyHours: DEFAULT_DAILY_HOURS,
    paymentDays: 15,
    targetMargin: 0.19,
  },
  finance: { cashOpening: 0, cashDate: "", notes: {} },
  createdAt: "",
};

// Linha salva + padrões (a coluna jsonb pode vir vazia ou sem algum campo)
function merge(row: Settings | undefined): Settings {
  if (!row) return DEFAULT_SETTINGS;
  const costs = { ...DEFAULT_SETTINGS.costs, ...(row.costs || {}) };
  const proposal = { ...DEFAULT_SETTINGS.proposal, ...(row.proposal || {}) };
  return {
    ...row,
    company: { ...DEFAULT_SETTINGS.company, ...(row.company || {}) },
    // "Diária de até Xh" do catálogo segue as horas da diária
    proposal: { ...proposal, presets: proposal.presets.map((x) => ({ ...x, detail: withDailyHours(x.detail, costs.dailyHours) })) },
    costs,
    finance: { ...DEFAULT_SETTINGS.finance, ...(row.finance || {}) },
  };
}

export function useSettings(): { settings: Settings; loading: boolean } {
  const { rows, loading } = useTable("settings");
  return { settings: merge(rows.find((r) => r.id === "app")), loading };
}
