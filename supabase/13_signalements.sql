-- =====================================================================
--  Dehors : « Signaler un problème » sur un lieu
-- =====================================================================
--  - Sur la fiche d'un lieu, un joueur dit ce qui ne va pas : il ne se
--    débloque pas, il est mal placé, fermé, dangereux… avec un détail
--    s'il le veut. Les raisons sont dans l'app (core/src/report.ts).
--  - Un signalement par joueur et par lieu : s'il recommence, le dernier
--    remplace le précédent. 20 lieux par jour au plus.
--  - Aucune position n'est envoyée : seulement le lieu, la raison, le
--    détail et la version de l'app.
--  - Seuls les administrateurs les lisent (écran « Signalements »), sans
--    savoir qui les envoie. Le compte sert à limiter les abus, et à tout
--    effacer si le joueur supprime son compte.
--  - Un signalement réglé est effacé au bout de 90 jours.
-- =====================================================================

create table if not exists public.reports (
  account_id uuid not null references public.accounts (id) on delete cascade,
  target     text not null check (target ~ '^(ville|site|spot|lieu):.{1,110}$'),
  why        text not null check (why ~ '^[a-z]{2,20}$'),
  note       text not null default '' check (char_length(note) <= 300),
  app        text not null default '' check (char_length(app) <= 30),
  at         timestamptz not null default now(),
  done_at    timestamptz,
  primary key (account_id, target)
);
create index if not exists reports_open on public.reports (target, at desc) where done_at is null;
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;

-- Un joueur signale un lieu
create or replace function public.report_send(p_key text, p_target text, p_why text, p_note text default '', p_app text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id   uuid := private.account_of(p_key);
  v_note text := left(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 300);
begin
  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'key');
  end if;
  if coalesce(p_target, '') !~ '^(ville|site|spot|lieu):.{1,110}$' or coalesce(p_why, '') !~ '^[a-z]{2,20}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if (select count(*) from public.reports r
      where r.account_id = v_id and r.target <> p_target and r.at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into public.reports (account_id, target, why, note, app)
  values (v_id, p_target, p_why, v_note, left(coalesce(p_app, ''), 30))
  on conflict (account_id, target) do update
    set why = excluded.why, note = excluded.note, app = excluded.app, at = now(), done_at = null;
  return jsonb_build_object('ok', true);
end
$$;

-- Administrateurs : les lieux à regarder, les dangereux d'abord (null pour les autres joueurs)
create or replace function public.report_list(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(private.account_of(p_key)) then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('target', g.target, 'items', g.items,
             'spot', (select private.spot_row(s) from public.spots s where g.target like 'spot:%' and s.qid = substr(g.target, 6)))
             order by g.danger desc, g.at desc)
    from (
      select r.target, max(r.at) as at, bool_or(r.why = 'danger') as danger,
             jsonb_agg(jsonb_build_object('why', r.why, 'note', r.note, 'app', r.app, 'at', r.at) order by r.at desc) as items
      from public.reports r
      where r.done_at is null
      group by r.target
      order by bool_or(r.why = 'danger') desc, max(r.at) desc
      limit 100
    ) g
  ), '[]'::jsonb);
end
$$;

-- Administrateurs : ce lieu est réglé (p_done à false pour annuler, dans les 10 minutes)
create or replace function public.report_done(p_key text, p_target text, p_done boolean default true)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(private.account_of(p_key)) then
    return false;
  end if;
  if p_done then
    update public.reports r set done_at = now() where r.target = p_target and r.done_at is null;
  else
    update public.reports r set done_at = null where r.target = p_target and r.done_at > now() - interval '10 minutes';
  end if;
  return found;
end
$$;

revoke all on function public.report_send(text, text, text, text, text), public.report_list(text), public.report_done(text, text, boolean) from public;
grant execute on function public.report_send(text, text, text, text, text), public.report_list(text), public.report_done(text, text, boolean) to anon, authenticated;

-- Ménage chaque nuit : ce qui est réglé depuis 90 jours
select cron.schedule('dehors-signalements-menage', '27 3 * * *',
  $$delete from public.reports where done_at < now() - interval '90 days'$$);
