-- =====================================================================
--  Dehors · Incontournables
--  Les lieux les plus connus autour de chaque ville du catalogue
--  (monuments, musées, parcs, plages, quartiers…), tirés de Wikidata.
--  Ils se débloquent par GPS, comme les lieux mythiques.
--
--  L'app ne lit jamais la table directement : elle passe par trois
--  fonctions publiques (une ville, autour d'une position arrondie à
--  environ 1 km, recherche par nom).
--  La construction des données (requêtes Wikidata) est dans
--  05_incontournables_wikidata.sql.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;

create table if not exists public.spots (
  qid        text primary key check (qid ~ '^Q[0-9]{1,12}$'),
  name       text not null check (char_length(name) between 1 and 160),
  name_norm  text not null,
  descr      text,
  kind       text,
  cat        text not null default 'culture' check (cat in ('culture','nature','sport','food')),
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  radius     integer not null default 150 check (radius between 50 and 5000),
  tier       smallint not null default 1 check (tier between 1 and 5),
  sl         integer not null default 0,
  city       text,
  rank       integer,
  fr         text,
  en         text,
  img        text,
  commons    text,
  site       text,
  hidden     boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists spots_city_rank on public.spots (city, rank);
create index if not exists spots_lat on public.spots (lat);

alter table public.spots enable row level security;
revoke all on public.spots from anon, authenticated;

-- Texte normalisé pour la recherche : minuscules, sans accents ni ponctuation
create or replace function private.norm(t text)
returns text
language sql
stable
set search_path = ''
as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))),
                              '[^a-z0-9]+', ' ', 'g'))
$$;

-- Distance en km (formule de haversine)
create or replace function private.km(a double precision, b double precision, c double precision, d double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371 * asin(sqrt(power(sin(radians(c - a) / 2), 2)
                               + cos(radians(a)) * cos(radians(c)) * power(sin(radians(d - b) / 2), 2)))
$$;

-- Une ligne compacte pour l'app :
-- [qid, nom, lat, lng, catégorie, palier, rayon (m), type, ville, article fr, article en, photo, description, catégorie Commons]
create or replace function private.spot_row(s public.spots)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_array(s.qid, s.name, round(s.lat::numeric, 5), round(s.lng::numeric, 5), s.cat, s.tier, s.radius,
                           s.kind, s.city, s.fr, s.en, s.img, s.descr, s.commons)
$$;

-- Les incontournables d'une ville, du plus connu au moins connu
create or replace function public.spots_city(p_city text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.spot_row(s) order by s.rank, s.qid), '[]'::jsonb)
  from (select * from public.spots
         where city = left(coalesce(p_city, ''), 80) and not hidden
         order by rank, qid
         limit 80) s
$$;

-- Autour d'une position. Elle est arrondie ici aussi (environ 1 km) :
-- la position exacte ne quitte jamais le téléphone.
create or replace function public.spots_near(p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lat double precision := round(p_lat::numeric, 2);
  v_lng double precision := round(p_lng::numeric, 2);
  v_dl  double precision;
begin
  if p_lat is null or p_lng is null or abs(p_lat) > 89 or abs(p_lng) > 180 then
    return '[]'::jsonb;
  end if;
  v_dl := 0.07 / greatest(cos(radians(v_lat)), 0.05);
  return (select coalesce(jsonb_agg(private.spot_row(s) order by s.sl desc, s.qid), '[]'::jsonb)
            from (select * from public.spots
                   where not hidden
                     and lat between v_lat - 0.07 and v_lat + 0.07
                     and lng between v_lng - v_dl and v_lng + v_dl
                   order by sl desc, qid
                   limit 150) s);
end
$$;

-- Recherche par nom ; si une position (arrondie) est donnée, les lieux proches passent devant
create or replace function public.spots_search(p_q text, p_lat double precision default null,
                                               p_lng double precision default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q   text := private.norm(left(coalesce(p_q, ''), 80));
  v_lat double precision := round(p_lat::numeric, 1);
  v_lng double precision := round(p_lng::numeric, 1);
begin
  if char_length(v_q) < 2 then
    return '[]'::jsonb;
  end if;
  return (select coalesce(jsonb_agg(private.spot_row(s.r) order by s.o1, s.o2, s.sl desc, s.qid), '[]'::jsonb)
            from (select sp as r, sp.sl, sp.qid,
                         case when sp.name_norm = v_q then 0
                              when sp.name_norm like v_q || '%' then 1
                              when (' ' || sp.name_norm) like '% ' || v_q || '%' then 2
                              else 3 end as o1,
                         case when v_lat is not null and v_lng is not null
                                   and abs(sp.lat - v_lat) < 0.6 and abs(sp.lng - v_lng) < 0.9 then 0 else 1 end as o2
                    from public.spots sp
                   where not sp.hidden
                     and (sp.name_norm like '%' || v_q || '%'
                          or private.norm(sp.city) = v_q)
                   order by o1, o2, sp.sl desc, sp.qid
                   limit 25) s);
end
$$;

revoke all on function public.spots_city(text), public.spots_near(double precision, double precision),
  public.spots_search(text, double precision, double precision) from public;
grant execute on function public.spots_city(text), public.spots_near(double precision, double precision),
  public.spots_search(text, double precision, double precision) to anon, authenticated;
revoke all on function private.norm(text), private.km(double precision, double precision, double precision, double precision),
  private.spot_row(public.spots) from public, anon, authenticated;
