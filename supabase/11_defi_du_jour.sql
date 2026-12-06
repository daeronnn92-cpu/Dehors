-- =====================================================================
--  Dehors : le défi du jour à plusieurs
-- =====================================================================
--  - Le défi du jour est le même pour tout le monde (tiré d'après la date
--    dans l'app). Quand un joueur le relève (photo prise et vérifiée sur
--    son téléphone), l'app le signale ici : on compte combien de joueurs
--    l'ont relevé, et l'accueil affiche « 12 personnes l'ont relevé ».
--  - La photo n'est jamais envoyée : elle reste sur le téléphone. Le
--    serveur ne garde que le jour, le compte et le haut fait, 60 jours.
--  - On ne montre que des avatars et des couleurs, jamais les pseudos.
--  - Le jour est celui du téléphone (le défi change à minuit chez soi) :
--    on accepte la veille et le lendemain du jour UTC, pour couvrir tous
--    les fuseaux horaires.
--  - Ce qui est invalide (clé, jour, haut fait) renvoie null, sans erreur.
-- =====================================================================

create table if not exists public.daily_done (
  day        date not null,
  account_id uuid not null references public.accounts (id) on delete cascade,
  ach        text not null check (ach ~ '^honneur:[a-z]+:[a-z0-9_]+$'),
  at         timestamptz not null default now(),
  primary key (day, account_id)
);
create index if not exists daily_done_day_ach on public.daily_done (day, ach, at desc);
alter table public.daily_done enable row level security;
revoke all on public.daily_done from public, anon, authenticated;

-- Le joueur a relevé le défi du jour : on le note (une fois par jour) et on renvoie combien l'ont relevé
create or replace function public.daily_done(p_key text, p_day date, p_id text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid := private.account_of(p_key);
  v_today date := (now() at time zone 'utc')::date;
  v_n     integer;
begin
  if v_id is null or p_day is null or p_day < v_today - 1 or p_day > v_today + 1
     or coalesce(p_id, '') !~ '^honneur:[a-z]+:[a-z0-9_]+$' or char_length(p_id) > 80 then
    return null;
  end if;
  insert into public.daily_done (day, account_id, ach) values (p_day, v_id, p_id)
  on conflict (day, account_id) do nothing;
  select count(*) into v_n from public.daily_done d where d.day = p_day and d.ach = p_id;
  return v_n;
end
$$;

-- Combien ont relevé ce défi ce jour-là, et les avatars des 5 derniers (jamais les pseudos)
create or replace function public.daily_count(p_day date, p_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'n', (select count(*) from public.daily_done d where d.day = p_day and d.ach = p_id),
    'who', coalesce((
      select jsonb_agg(jsonb_build_object('avatar', w.avatar, 'color', w.color) order by w.at desc)
      from (
        select p.avatar, p.color, d.at
        from public.daily_done d
        join public.players p on p.id = d.account_id
        where d.day = p_day and d.ach = p_id
        order by d.at desc
        limit 5
      ) w
    ), '[]'::jsonb))
$$;

revoke all on function public.daily_done(text, date, text), public.daily_count(date, text) from public;
grant execute on function public.daily_done(text, date, text), public.daily_count(date, text) to anon, authenticated;

-- Ménage chaque nuit : on ne garde que les 60 derniers jours
select cron.schedule('dehors-defi-menage', '17 3 * * *',
  $$delete from public.daily_done where day < (now() at time zone 'utc')::date - 60$$);
