-- Proposta: cronograma dia a dia (data, horário, atividade) e link de vídeo institucional
alter table proposals add column if not exists schedule jsonb not null default '[]'::jsonb;
alter table proposals add column if not exists video_url text not null default '';

-- Proposta pelo link: passa a devolver o cronograma e o vídeo (o resto igual à 0019)
create or replace function proposal_share(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l share_links;
  p proposals;
begin
  l := proposal_link(p_token);
  if l.id is null then
    return null;
  end if;
  update share_links set views = views + 1, last_view_at = now() where id = l.id;
  select * into p from proposals where id = l.proposal_id;
  return jsonb_build_object(
    'expiresAt', l.expires_at,
    'proposal', jsonb_build_object(
      'number', p.number, 'title', p.title, 'status', p.status, 'issuedAt', p.issued_at, 'validUntil', p.valid_until,
      'serviceIds', p.service_ids, 'summary', p.summary, 'period', p.period, 'startDate', p.start_date,
      'endDate', p.end_date, 'days', p.days, 'en', p.en, 'nature', p.nature, 'guards', p.guards,
      'location', p.location, 'discount', p.discount, 'paymentTerms', p.payment_terms, 'terms', p.terms,
      'acceptedName', p.accepted_name, 'acceptedAt', p.accepted_at,
      'schedule', p.schedule, 'videoUrl', p.video_url,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object('id', i.id, 'description', i.description, 'detail', i.detail, 'qty', i.qty, 'unit', i.unit, 'unitPrice', i.unit_price) order by i.sort_order)
        from proposal_items i where i.proposal_id = p.id
      ), '[]'::jsonb)
    ),
    -- Da planilha, só a categoria de cada item (agrupa a tabela de investimento como no PDF)
    'categories', case when p.pricing is null then null else coalesce((
      select jsonb_object_agg(c ->> 'id', c ->> 'category') from jsonb_array_elements(p.pricing -> 'costs') c
    ), '{}'::jsonb) end,
    'client', (select jsonb_build_object('name', c.name, 'company', c.company, 'language', c.language) from clients c where c.id = p.client_id),
    'team', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'name', a.name, 'rolePt', a.role_pt, 'roleEn', a.role_en, 'bioPt', a.bio_pt, 'bioEn', a.bio_en,
        'languages', a.languages, 'yearsExperience', a.years_experience, 'photoUrl', a.photo_url
      ) order by u.ord)
      from unnest(p.agent_ids) with ordinality u(id, ord) join agents a on a.id = u.id
    ), '[]'::jsonb),
    'fleet', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'model', v.model, 'categoryId', v.category_id, 'year', v.year, 'color', v.color,
        'capacity', v.capacity, 'armored', v.armored, 'descriptionPt', v.description_pt, 'descriptionEn', v.description_en,
        'photoUrl', v.photo_url, 'photos', v.photos
      ) order by u.ord)
      from unnest(p.vehicle_ids) with ordinality u(id, ord) join vehicles v on v.id = u.id
    ), '[]'::jsonb),
    'company', (select s.company from settings s where s.id = 'app'),
    -- Horas da diária (Configurações › Custos), para o destaque de hora extra na proposta
    'dailyHours', (select s.costs -> 'dailyHours' from settings s where s.id = 'app')
  );
end $$;
