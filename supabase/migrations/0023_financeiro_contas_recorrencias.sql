-- Financeiro: contas, recorrências e cor/ícone/orçamento das categorias.
-- Só acrescenta (nada é apagado nem renomeado); lançamentos antigos ficam sem conta, sem cliente e sem recorrência.
-- Visões salvas e o layout do Resumo vão no settings.finance (jsonb), sem migração.

-- Contas (banco, caixa, cartão…): só nome, cor e ícone; o saldo continua um só
create table finance_accounts (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  color      text not null default '',
  icon       text not null default '',
  created_at timestamptz not null default now()
);
create unique index finance_accounts_name on finance_accounts (lower(name));
alter table finance_accounts enable row level security;
create policy "finance_accounts_owner" on finance_accounts for all to authenticated using (true) with check (true);

-- Recorrências: o painel gera os lançamentos até um mês à frente; generated_until guarda até onde já gerou,
-- então um lançamento excluído não volta
create table finance_recurrences (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('income', 'expense')),
  description     text not null,
  category        text not null default '',
  amount          numeric(12, 2) not null check (amount >= 0),
  account_id      uuid references finance_accounts (id) on delete set null,
  client_id       uuid references clients (id) on delete set null,
  every           text not null default 'month' check (every in ('week', 'month', 'year')),
  starts_on       date not null,
  ends_on         date,
  paused          boolean not null default false,
  generated_until date,
  created_at      timestamptz not null default now()
);
alter table finance_recurrences enable row level security;
create policy "finance_recurrences_owner" on finance_recurrences for all to authenticated using (true) with check (true);

-- Lançamento avulso: conta, cliente e de qual recorrência veio
alter table transactions add column if not exists account_id uuid references finance_accounts (id) on delete set null;
alter table transactions add column if not exists client_id uuid references clients (id) on delete set null;
alter table transactions add column if not exists recurrence_id uuid references finance_recurrences (id) on delete set null;
-- Uma ocorrência por data em cada recorrência (duas abas abertas não duplicam)
create unique index if not exists transactions_recurrence_date on transactions (recurrence_id, date) where recurrence_id is not null;

-- Categoria: cor, ícone e orçamento mensal (null = sem orçamento)
alter table finance_categories add column if not exists color text not null default '';
alter table finance_categories add column if not exists icon text not null default '';
alter table finance_categories add column if not exists budget numeric(12, 2) check (budget is null or budget >= 0);
