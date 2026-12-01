-- Proposta: análise de risco (ameaças, locais, rotas, níveis e medidas). Interna: vai só para o documento A4
-- do painel; proposal_share monta os campos um a um e não devolve esta coluna.
alter table proposals add column if not exists risk jsonb;
