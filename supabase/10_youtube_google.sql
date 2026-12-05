-- =====================================================================
--  Dehors · Relier sa chaîne YouTube avec Google, en un toucher
--  (5/12/2026, à lancer après 08_classement_et_youtube.sql)
--
--  Avec 08, on prouve que sa chaîne est à soi en collant un code dans sa
--  description. Ça reste possible. On peut aussi se connecter avec le
--  compte Google de sa chaîne :
--    1. l'app demande l'adresse de Google à la fonction Edge youtube
--       (action google). Le serveur garde, 10 minutes, l'empreinte d'un
--       jeton à usage unique (state) reliée au compte du joueur ;
--    2. le joueur accepte chez Google, qui revient vers la fonction youtube
--       (GET). Elle lit la chaîne du compte Google (channels.list mine=true),
--       rend aussitôt l'accès à Google, puis met la chaîne en attente sur le
--       compte qui a commencé, avec un second jeton qu'elle envoie à l'app
--       seulement (dehors://… ou exp://… avec Expo Go) ;
--    3. l'app renvoie ce jeton avec la clé du joueur (action google_finish) :
--       la chaîne est reliée, comme après une vérification par code.
--  Le second jeton empêche de se faire relier la chaîne de quelqu'un en lui
--  envoyant l'adresse de Google : sa chaîne attendrait sur le compte de
--  l'autre, mais le jeton n'arrive que sur le téléphone de celui qui a
--  accepté chez Google, et ne marche qu'avec le compte qui a commencé.
--  La base ne garde que les empreintes (SHA-256) des jetons, et jamais
--  l'accès au compte Google. Fonctions réservées au serveur (service_role).
-- =====================================================================

create table if not exists private.yt_google (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  state      text unique check (state ~ '^[0-9a-f]{64}$'),   -- jeton envoyé à Google
  back       text check (back ~ '^(dehors|exps?)://'),       -- où revenir dans l'app
  state_at   timestamptz,
  token      text unique check (token ~ '^[0-9a-f]{64}$'),   -- jeton rendu à l'app
  channel_id text check (channel_id ~ '^UC[0-9A-Za-z_-]{22}$'),
  title      text,
  subs       bigint check (subs >= 0),
  token_at   timestamptz
);
alter table private.yt_google enable row level security;
revoke all on private.yt_google from public, anon, authenticated;

-- 1. Commencer : l'empreinte du jeton envoyé à Google, et où revenir dans l'app
create or replace function public.yt_g_start(p_account uuid, p_state text, p_back text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_state, '') !~ '^[0-9a-f]{64}$' or coalesce(p_back, '') !~ '^(dehors|exps?)://'
     or length(p_back) > 300 then
    return false;
  end if;
  insert into private.yt_google as g (account_id, state, back, state_at)
  values (p_account, p_state, p_back, now())
  on conflict (account_id) do update set
    state = excluded.state, back = excluded.back, state_at = excluded.state_at,
    token = null, channel_id = null, title = null, subs = null, token_at = null;
  return true;
end
$$;

-- 2. Retour de Google : le jeton ne sert qu'une fois (fresh : moins de 10 minutes)
create or replace function public.yt_g_take(p_state text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  update private.yt_google g set state = null
   where g.state = p_state
  returning jsonb_build_object('id', g.account_id, 'back', g.back,
                               'fresh', g.state_at > now() - interval '10 minutes') into r;
  return r;
end
$$;

-- 3. La chaîne du compte Google attend sur le compte qui a commencé, avec le second jeton
create or replace function public.yt_g_hold(p_account uuid, p_token text, p_channel text,
                                            p_title text, p_subs bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' or coalesce(p_channel, '') !~ '^UC[0-9A-Za-z_-]{22}$'
     or p_subs is null or p_subs < 0 then
    return false;
  end if;
  update private.yt_google g
     set token = p_token, channel_id = p_channel, title = left(p_title, 100), subs = p_subs, token_at = now()
   where g.account_id = p_account;
  return found;
end
$$;

-- 4. L'app rend le second jeton avec la clé du joueur : la chaîne est reliée une seule fois,
--    comme après une vérification par code (yt_save : une chaîne ne compte que pour un compte)
create or replace function public.yt_g_finish(p_account uuid, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g private.yt_google;
begin
  delete from private.yt_google x
   where x.account_id = p_account and x.token = p_token and x.token_at > now() - interval '10 minutes'
  returning * into g;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  insert into public.youtube as y (account_id, pending_id, pending_title)
  values (p_account, g.channel_id, g.title)
  on conflict (account_id) do update set pending_id = excluded.pending_id, pending_title = excluded.pending_title;
  return public.yt_save(p_account, g.channel_id, g.title, g.subs, true);
end
$$;

revoke all on function public.yt_g_start(uuid, text, text), public.yt_g_take(text),
  public.yt_g_hold(uuid, text, text, text, bigint), public.yt_g_finish(uuid, text)
  from public, anon, authenticated;
grant execute on function public.yt_g_start(uuid, text, text), public.yt_g_take(text),
  public.yt_g_hold(uuid, text, text, text, bigint), public.yt_g_finish(uuid, text)
  to service_role;
