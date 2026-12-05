-- =====================================================================
--  Dehors : classement des hauts faits prouvés, et chaîne YouTube vérifiée
-- =====================================================================
--  - players.points ne compte plus que les hauts faits prouvés : GPS,
--    défis du téléphone, lieux partenaires, paliers d'abonnés d'une chaîne
--    YouTube vérifiée. C'est l'app qui le calcule, comme avant.
--  - Le rang (de Touriste à Légende du monde réel) compte tous les points,
--    sur l'honneur compris : l'app l'envoie dans players.rank (0 à 4).
--  - Chaîne YouTube : on prouve qu'elle est à soi en mettant un code dans
--    sa description. La fonction Edge youtube lit la description et le
--    nombre d'abonnés public avec l'API YouTube, puis appelle les fonctions
--    ci-dessous, réservées au serveur (service_role) : l'app ne peut pas se
--    donner des abonnés elle-même.
-- =====================================================================

-- ---------------------------------------------------------------------
--  Rang affiché au classement
-- ---------------------------------------------------------------------
alter table public.players
  add column if not exists rank smallint not null default 0 check (rank between 0 and 4);

-- Jusqu'ici, points comptait tout : on en déduit le rang des joueurs actuels
-- (RANKS de l'app : 0, 250, 1 000, 3 000, 8 000 points)
update public.players set rank = case when points >= 8000 then 4 when points >= 3000 then 3
                                      when points >= 1000 then 2 when points >= 250 then 1 else 0 end;

create or replace function public.save(p_key text, p_player jsonb default null,
                                       p_state jsonb default null, p_rev integer default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid := private.account_of(p_key);
  v_rev   integer;
  v_pts   integer;
  v_color text;
  v_sc    jsonb;
  v_last  jsonb;
begin
  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'key');
  end if;

  if p_state is not null then
    if jsonb_typeof(p_state) <> 'object' or octet_length(p_state::text) > 400000 then
      return jsonb_build_object('ok', false, 'error', 'state');
    end if;
    update public.progress
       set state = p_state, rev = rev + 1, updated_at = now()
     where id = v_id and rev = coalesce(p_rev, -1)
    returning rev into v_rev;
    if v_rev is null then
      return (select jsonb_build_object('ok', false, 'error', 'conflict', 'state', g.state, 'rev', g.rev)
              from public.progress g where g.id = v_id);
    end if;
  end if;

  if p_player is not null and jsonb_typeof(p_player) = 'object' then
    v_pts   := private.try_int(p_player ->> 'points', 0, 1000000);
    v_color := p_player ->> 'color';
    v_sc    := case when jsonb_typeof(p_player -> 'showcase') = 'array'
                     and octet_length((p_player -> 'showcase')::text) <= 3000
                    then jsonb_path_query_array(p_player -> 'showcase',
                           (case when private.is_plus(v_id) then '$[0 to 5]' else '$[0 to 2]' end)::jsonpath)
                    else '[]'::jsonb end;
    v_last  := case when jsonb_typeof(p_player -> 'last') = 'object'
                     and octet_length((p_player -> 'last')::text) <= 300
                    then p_player -> 'last' end;
    update public.players set
      avatar      = coalesce(nullif(left(p_player ->> 'avatar', 16), ''), avatar),
      color       = case when v_color ~ '^#[0-9A-Fa-f]{6}$' then v_color else color end,
      title       = left(coalesce(p_player ->> 'title', ''), 40),
      bio         = left(coalesce(p_player ->> 'bio', ''), 90),
      showcase    = v_sc,
      points_at   = case when v_pts <> points then now() else points_at end,
      points      = v_pts,
      rank        = case when (p_player ->> 'rank') is not null then private.try_int(p_player ->> 'rank', 0, 4) else rank end,
      got         = private.try_int(p_player ->> 'count', 0, 10000),
      last_unlock = coalesce(v_last, last_unlock),
      since       = coalesce(private.try_date(p_player ->> 'since'), since),
      updated_at  = now()
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'rev', v_rev);
end
$$;

-- ---------------------------------------------------------------------
--  Chaîne YouTube : une ligne par compte
-- ---------------------------------------------------------------------
create table if not exists public.youtube (
  account_id    uuid primary key references public.accounts (id) on delete cascade,
  channel_id    text unique check (channel_id ~ '^UC[0-9A-Za-z_-]{22}$'),  -- chaîne vérifiée
  title         text,
  subs          bigint check (subs >= 0),        -- abonnés à la dernière lecture
  best          bigint check (best >= 0),        -- record vérifié : un palier atteint reste acquis
  verified_at   timestamptz,
  checked_at    timestamptz,
  pending_id    text check (pending_id ~ '^UC[0-9A-Za-z_-]{22}$'),  -- chaîne en cours de vérification
  pending_title text,
  code          text check (code ~ '^DEHORS-[0-9A-HJKMNP-TV-Z]{6}$'),
  code_at       timestamptz,
  tried_at      timestamptz,                     -- dernier appel à YouTube (limite par compte)
  created_at    timestamptz not null default now()
);
alter table public.youtube enable row level security;
revoke all on public.youtube from anon, authenticated;

-- État de la chaîne d'un compte, retrouvé par la clé du joueur
create or replace function public.yt_get(p_key text)
returns jsonb
language sql stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', a.id,
           'channel', y.channel_id, 'title', y.title, 'subs', y.subs, 'best', y.best,
           'at', y.verified_at, 'checked', y.checked_at,
           'pending', y.pending_id, 'pending_title', y.pending_title, 'code', y.code, 'code_at', y.code_at)
  from public.accounts a
  left join public.youtube y on y.account_id = a.id
  where a.id = private.account_of(p_key)
$$;

-- Un appel à YouTube toutes les 10 secondes au plus par compte (le quota du jour est partagé)
create or replace function public.yt_try(p_account uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  insert into public.youtube as y (account_id, tried_at) values (p_account, now())
  on conflict (account_id) do update set tried_at = now()
    where y.tried_at is null or y.tried_at < now() - interval '10 seconds'
  returning true into v_ok;
  return coalesce(v_ok, false);
end
$$;

-- Commencer : la chaîne à relier et le code à mettre dans sa description.
-- Pour la même chaîne, le même code reste valable 24 h (on a pu le coller déjà).
create or replace function public.yt_start(p_account uuid, p_channel text, p_title text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if coalesce(p_channel, '') !~ '^UC[0-9A-Za-z_-]{22}$' then
    return jsonb_build_object('ok', false, 'error', 'channel');
  end if;
  insert into public.youtube as y (account_id, pending_id, pending_title, code, code_at)
  values (p_account, p_channel, left(p_title, 100), 'DEHORS-' || private.rand_code(6), now())
  on conflict (account_id) do update set
    pending_id    = excluded.pending_id,
    pending_title = excluded.pending_title,
    code    = case when y.pending_id = excluded.pending_id and y.code_at > now() - interval '24 hours'
                   then y.code else excluded.code end,
    code_at = case when y.pending_id = excluded.pending_id and y.code_at > now() - interval '24 hours'
                   then y.code_at else now() end
  returning jsonb_build_object('ok', true, 'code', y.code, 'title', y.pending_title, 'at', y.code_at) into r;
  return r;
end
$$;

-- La chaîne est prouvée (le code est dans sa description), ou ses abonnés sont relus.
-- Une chaîne ne compte que pour un seul compte : celui qui l'a prouvée en dernier.
create or replace function public.yt_save(p_account uuid, p_channel text, p_title text,
                                          p_subs bigint, p_verify boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if coalesce(p_channel, '') !~ '^UC[0-9A-Za-z_-]{22}$' or p_subs is null or p_subs < 0 then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if p_verify then
    if not exists (select 1 from public.youtube m where m.account_id = p_account and m.pending_id = p_channel) then
      return jsonb_build_object('ok', false, 'error', 'state');
    end if;
    update public.youtube y
       set channel_id = null, title = null, subs = null, best = null, verified_at = null, checked_at = null
     where y.channel_id = p_channel and y.account_id <> p_account;
    update public.youtube y set
      best          = case when y.channel_id = p_channel then greatest(coalesce(y.best, 0), p_subs) else p_subs end,
      channel_id    = p_channel,
      title         = left(p_title, 100),
      subs          = p_subs,
      verified_at   = now(),
      checked_at    = now(),
      pending_id    = null,
      pending_title = null,
      code          = null,
      code_at       = null
     where y.account_id = p_account and y.pending_id = p_channel;
  else
    update public.youtube y set
      title      = left(p_title, 100),
      subs       = p_subs,
      best       = greatest(coalesce(y.best, 0), p_subs),
      checked_at = now()
     where y.account_id = p_account and y.channel_id = p_channel;
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    return jsonb_build_object('ok', false, 'error', 'state');
  end if;
  return (select jsonb_build_object('ok', true, 'title', y.title, 'subs', y.subs, 'best', y.best,
                                    'at', y.verified_at, 'checked', y.checked_at)
          from public.youtube y where y.account_id = p_account);
end
$$;

-- Délier sa chaîne (l'heure du dernier essai reste, pour la limite)
create or replace function public.yt_unlink(p_account uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  update public.youtube
     set channel_id = null, title = null, subs = null, best = null, verified_at = null, checked_at = null,
         pending_id = null, pending_title = null, code = null, code_at = null
   where account_id = p_account;
  select jsonb_build_object('ok', true);
$$;

-- ---------------------------------------------------------------------
--  Ouvrir son compte : on ajoute la chaîne vérifiée (yt), ou null
-- ---------------------------------------------------------------------
create or replace function public.me(p_key text, p_rev integer default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := private.account_of(p_key);
  r    jsonb;
begin
  if v_id is null then
    return null;
  end if;
  update public.accounts set seen_at = now()
  where id = v_id and seen_at < now() - interval '1 hour';
  perform private.sync_plus(v_id);

  select jsonb_build_object(
           'id', p.id,
           'pseudo', p.pseudo,
           'rev', g.rev,
           'admin', private.is_admin(v_id),
           'email', a.auth_email,
           'provider', a.auth_provider,
           'plus', private.is_plus(v_id),
           'plan', a.plan,
           'plan_until', a.plan_until,
           'plan_started', a.plan_started,
           'managed', a.stripe_customer_id is not null,
           'subscribed', a.stripe_subscription_id is not null,
           'passes', coalesce((select jsonb_agg(sp.season order by sp.season) from public.season_passes sp where sp.account_id = v_id), '[]'::jsonb),
           'yt', (select jsonb_build_object('title', y.title, 'subs', y.subs, 'best', y.best,
                                            'at', y.verified_at, 'checked', y.checked_at)
                  from public.youtube y where y.account_id = v_id and y.verified_at is not null))
         || case when p_rev is distinct from g.rev then jsonb_build_object('state', g.state) else '{}'::jsonb end
    into r
  from public.players p
  join public.progress g on g.id = p.id
  join public.accounts a on a.id = p.id
  where p.id = v_id;
  return r;
end
$$;

-- ---------------------------------------------------------------------
--  Droits : les fonctions YouTube sont réservées au serveur
-- ---------------------------------------------------------------------
revoke all on function
  public.yt_get(text), public.yt_try(uuid), public.yt_start(uuid, text, text),
  public.yt_save(uuid, text, text, bigint, boolean), public.yt_unlink(uuid)
  from public, anon, authenticated;
grant execute on function
  public.yt_get(text), public.yt_try(uuid), public.yt_start(uuid, text, text),
  public.yt_save(uuid, text, text, bigint, boolean), public.yt_unlink(uuid)
  to service_role;
