import type { Survey } from "./types";

export type ClientScore = { average: number; count: number; comments: { text: string; rating: number; date: string }[] };

// Notas que os clientes deram a cada profissional nas pesquisas respondidas (comentários do mais novo ao mais antigo)
export function clientScores(surveys: Survey[]): Map<string, ClientScore> {
  const out = new Map<string, ClientScore>();
  for (const s of [...surveys].sort((a, b) => b.answeredAt.localeCompare(a.answeredAt))) {
    if (!s.answeredAt) continue;
    for (const r of s.ratings) {
      const cur = out.get(r.agentId) ?? { average: 0, count: 0, comments: [] };
      cur.average = (cur.average * cur.count + r.rating) / (cur.count + 1);
      cur.count++;
      if (r.comment) cur.comments.push({ text: r.comment, rating: r.rating, date: s.answeredAt });
      out.set(r.agentId, cur);
    }
  }
  return out;
}

export const scoreNumber = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// "Clientes 4,8★ (3)" para as listas; vazio sem avaliação
export const clientScoreText = (s: ClientScore | undefined) => (s ? `Clientes ${scoreNumber(s.average)}★ (${s.count})` : "");
