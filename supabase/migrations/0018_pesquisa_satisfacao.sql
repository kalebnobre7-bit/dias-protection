-- Pesquisa de satisfação: o cliente avalia o serviço e cada profissional da equipe pelo link (no lugar do Google Forms).
-- Cada linha é um link (o id é o código da URL) e guarda a resposta; vale até expires_at e responde uma vez só.
create table if not exists surveys (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references jobs (id) on delete cascade,
  expires_at   date not null,
  revoked      boolean not null default false,
  views        integer not null default 0,
  last_view_at timestamptz,
  answered_at  timestamptz,
  respondent   text not null default '',
  overall      smallint check (overall between 1 and 5),
  recommend    boolean,
  comment      text not null default '',
  ratings      jsonb not null default '[]'::jsonb, -- [{agentId, rating (1 a 5), comment}]
  created_at   timestamptz not null default now()
);
create index if not exists surveys_job_idx on surveys (job_id);

alter table surveys enable row level security;
drop policy if exists "admin all" on surveys;
create policy "admin all" on surveys for all to authenticated using (true) with check (true);
revoke all on surveys from anon;

-- Link válido (não revogado e dentro do prazo) → a pesquisa; senão null
create or replace function survey_link(p_token uuid) returns surveys
language sql stable security definer set search_path = public as $$
  select * from surveys
  where id = p_token and not revoked and expires_at >= (now() at time zone 'America/Sao_Paulo')::date;
$$;
revoke all on function survey_link(uuid) from public, anon, authenticated;

-- O que a pesquisa mostra: datas e tipos do serviço, idioma do cliente e foto, nome e função da equipe
-- (sem telefone, documento nem CNH). Conta o acesso enquanto não respondeu.
create or replace function survey_share(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s surveys;
  j jobs;
begin
  s := survey_link(p_token);
  if s.id is null then
    return null;
  end if;
  if s.answered_at is null then
    update surveys set views = views + 1, last_view_at = now() where id = s.id;
  end if;
  select * into j from jobs where id = s.job_id;
  return jsonb_build_object(
    'answered', s.answered_at is not null,
    'language', (select c.language from clients c where c.id = j.client_id),
    -- Serviços antigos só têm o tipo na coluna service_type_id
    'serviceTypeIds', case when coalesce(cardinality(j.service_type_ids), 0) > 0 then to_jsonb(j.service_type_ids)
      when j.service_type_id is not null then jsonb_build_array(j.service_type_id) else '[]'::jsonb end,
    'startsAt', j.starts_at,
    'endsAt', j.ends_at,
    'days', j.days,
    'team', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'name', a.name, 'rolePt', a.role_pt, 'roleEn', a.role_en, 'kind', a.kind, 'photoUrl', a.photo_url
      ) order by a.kind, a.name)
      from job_agents ja join agents a on a.id = ja.agent_id
      where ja.job_id = j.id
    ), '[]'::jsonb)
  );
end $$;

-- Resposta pelo link, uma vez só. Nota geral de 1 a 5 é obrigatória; notas da equipe só de quem está no serviço.
-- Link inválido, já respondido ou sem nota geral → false.
create or replace function submit_survey(p_token uuid, p_answer jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  s surveys;
  v_ratings jsonb;
begin
  s := survey_link(p_token);
  if s.id is null or coalesce(p_answer->>'overall', '') !~ '^[1-5]$' then
    return false;
  end if;
  select * into s from surveys where id = s.id for update;
  if s.answered_at is not null then
    return false;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('agentId', r.agent_id, 'rating', r.rating, 'comment', r.comment)), '[]'::jsonb)
  into v_ratings
  from (
    select distinct on (e->>'agentId') e->>'agentId' as agent_id, (e->>'rating')::int as rating, left(btrim(coalesce(e->>'comment', '')), 1000) as comment
    from jsonb_array_elements(case when jsonb_typeof(p_answer->'ratings') = 'array' then p_answer->'ratings' else '[]'::jsonb end) e
    where jsonb_typeof(e) = 'object'
      and coalesce(e->>'rating', '') ~ '^[1-5]$'
      and exists (select 1 from job_agents ja where ja.job_id = s.job_id and ja.agent_id::text = e->>'agentId')
  ) r;
  update surveys set
    answered_at = now(),
    overall = (p_answer->>'overall')::smallint,
    recommend = case when jsonb_typeof(p_answer->'recommend') = 'boolean' then (p_answer->>'recommend')::boolean end,
    respondent = left(btrim(coalesce(p_answer->>'respondent', '')), 120),
    comment = left(btrim(coalesce(p_answer->>'comment', '')), 2000),
    ratings = v_ratings
  where id = s.id;
  return true;
end $$;

revoke all on function survey_share(uuid) from public;
revoke all on function submit_survey(uuid, jsonb) from public;
grant execute on function survey_share(uuid) to anon, authenticated;
grant execute on function submit_survey(uuid, jsonb) to anon, authenticated;
