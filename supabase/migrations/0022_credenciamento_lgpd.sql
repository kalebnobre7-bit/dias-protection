-- LGPD no credenciamento: o link da portaria deixa de devolver o documento completo e a CNH.
-- CPF sai mascarado no padrão gov.br (***.456.789-**); outro documento mostra só os 3 últimos caracteres.
create or replace function mask_document(p_doc text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_doc is null or btrim(p_doc) = '' then null
    when regexp_replace(p_doc, '\D', '', 'g') ~ '^\d{11}$' then
      '***.' || substr(regexp_replace(p_doc, '\D', '', 'g'), 4, 3) || '.' || substr(regexp_replace(p_doc, '\D', '', 'g'), 7, 3) || '-**'
    when length(btrim(p_doc)) <= 3 then repeat('*', length(btrim(p_doc)))
    else repeat('*', length(btrim(p_doc)) - 3) || right(btrim(p_doc), 3)
  end
$$;
-- uso interno da função do link: ninguém chama direto
revoke all on function mask_document(text) from public, anon, authenticated;

create or replace function credential_share(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l share_links;
  j jobs;
begin
  select * into l from share_links where id = p_token;
  if not found or l.job_id is null or l.revoked or l.expires_at < (now() at time zone 'America/Sao_Paulo')::date then
    return null;
  end if;
  update share_links set views = views + 1, last_view_at = now() where id = l.id;
  select * into j from jobs where id = l.job_id;
  return jsonb_build_object(
    'expiresAt', l.expires_at,
    'startsAt', j.starts_at,
    'endsAt', j.ends_at,
    'days', j.days,
    'team', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', a.name, 'role', a.role_pt, 'kind', a.kind, 'photoUrl', a.photo_url,
        'documentId', mask_document(a.document_id)
      ) order by a.kind, a.name)
      from job_agents ja join agents a on a.id = ja.agent_id
      where ja.job_id = j.id
    ), '[]'::jsonb),
    'vehicles', coalesce((
      select jsonb_agg(jsonb_build_object('model', v.model, 'plate', v.plate, 'color', v.color, 'photoUrl', v.photo_url) order by v.model)
      from job_vehicles jv join vehicles v on v.id = jv.vehicle_id
      where jv.job_id = j.id
    ), '[]'::jsonb)
  );
end $$;
