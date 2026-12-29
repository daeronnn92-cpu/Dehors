-- Contenu vérifié lieu par lieu, validé par l'utilisateur le 29/12/2026 (« Oui, applique tout »).
-- À exécuter après 14_lieux_a_eviter.sql. Les données (lieux retirés, ajoutés, remis, corrigés, petits mots) sont dans
-- 15_contenu_verifie.json : la base va les lire sur GitHub, à une version précise, et vérifie leur empreinte.

-- Le petit mot simple montré sous un lieu (« Temple » au lieu de « wat ») : le type de Wikidata reste dans kind
alter table public.spots add column if not exists mot text;
-- Vérifié à la main : le tri automatique des faux lieux ne le cache plus (un parlement, un collège de Cambridge)
alter table public.spots add column if not exists checked boolean not null default false;

-- Les points et les distances corrigés à la main, remis après chaque construction
create table if not exists private.spot_fix (
  qid    text primary key,
  lat    double precision check (lat between -90 and 90),
  lng    double precision check (lng between -180 and 180),
  radius integer check (radius between 50 and 5000)
);
alter table private.spot_fix enable row level security;
revoke all on private.spot_fix from public, anon, authenticated;

alter table private.spot_hide drop constraint if exists spot_hide_why_check;
alter table private.spot_hide add constraint spot_hide_why_check check (why in ('lieu de mémoire', 'faux lieu',
  'interdit au public', 'dangereux', 'dans l''eau ou dans un port', 'route ou voie ferrée', 'chez quelqu''un', 'école',
  'pas pour tous les âges', 'disparu ou fermé', 'petite gare sans intérêt', 'jamais construit'));

create or replace function private.spot_row(s public.spots)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_array(s.qid, s.name, round(s.lat::numeric, 5), round(s.lng::numeric, 5), s.cat, s.tier, s.radius,
                           coalesce(s.mot, s.kind), s.city, s.fr, s.en, s.img, s.descr, s.commons)
$$;

-- Autour d'une position : les plus proches d'abord (avant, les plus connus : dans une grande ville, un petit lieu
-- juste à côté pouvait manquer)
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
                   order by private.km(lat, lng, v_lat, v_lng), qid
                   limit 200) s);
end
$$;

-- spots_finish remet d'abord les corrections, et ne cache plus un lieu vérifié
do $do$
declare
  d text := pg_get_functiondef('private.spots_finish()'::regprocedure);
begin
  if position('spot_fix' in d) = 0 then
    d := replace(d, E'begin\n  update public.spots s\n     set city = c.name',
E'begin\n  -- Les points et les distances corrigés à la main (15_contenu_verifie.sql)\n  update public.spots s
     set lat = coalesce(f.lat, s.lat), lng = coalesce(f.lng, s.lng), radius = coalesce(f.radius, s.radius)
    from private.spot_fix f
   where f.qid = s.qid
     and (s.lat, s.lng, s.radius) is distinct from (coalesce(f.lat, s.lat), coalesce(f.lng, s.lng), coalesce(f.radius, s.radius));\n\n  update public.spots s\n     set city = c.name');
    d := replace(d, E'where site is null\n     and (coalesce(descr', E'where site is null and not checked\n     and (coalesce(descr');
    if position('spot_fix' in d) = 0 or position('not checked' in d) = 0 then
      raise exception 'spots_finish : texte à changer non trouvé';
    end if;
    execute d;
  end if;
end
$do$;

-- Applique le fichier de données. À l'essai, tout est annulé et le compte rendu arrive dans le message d'erreur.
create or replace function private.spots_verifie(p_url text, p_md5 text, p_essai boolean default true)
returns jsonb
language plpgsql
set search_path = ''
as $fn$
declare
  t text; j jsonb; r jsonb; v_avant integer; v_deja jsonb;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '40000');
  select content into t from extensions.http_get(p_url);
  if md5(t) is distinct from p_md5 then raise exception 'fichier inattendu : % signes', length(t); end if;
  j := t::jsonb;
  select count(*) into v_avant from public.spots where not hidden;
  create temp table z_avant on commit drop as select qid, hidden, city from public.spots;
  create temp table z_liste on commit drop as
    select x ->> 0 as qid, 'ajout' as quoi from jsonb_array_elements(j -> 'add') x
    union all select x ->> 0, 'remis' from jsonb_array_elements(j -> 'show') x
    union all select q.v, 'retrait' from jsonb_each(j -> 'hide') h, jsonb_array_elements_text(h.value) q(v)
    union all select x ->> 0, 'corrigé' from jsonb_array_elements(j -> 'fix') x;
  select jsonb_agg(jsonb_build_array(s.name, s.hidden, s.site, s.site_by, h.why)) into v_deja
    from pg_temp.z_liste l join public.spots s on s.qid = l.qid left join private.spot_hide h on h.qid = s.qid where l.quoi = 'ajout';

  -- Remis au jeu, à un endroit sûr
  delete from private.spot_hide h using jsonb_array_elements(j -> 'show') x where h.qid = x ->> 0;
  update public.spots s set mot = left(x ->> 1, 90), checked = true
    from jsonb_array_elements(j -> 'show') x where s.qid = x ->> 0;
  insert into private.spot_fix (qid, lat, lng, radius)
    select x ->> 0, (x ->> 1)::float8, (x ->> 2)::float8, (x ->> 3)::int from jsonb_array_elements(j -> 'fix') x
    on conflict (qid) do update set lat = excluded.lat, lng = excluded.lng, radius = excluded.radius;

  -- Retirés
  insert into private.spot_hide (qid, why, name)
    select s.qid, h.key, s.name || coalesce(' (' || s.city || ')', '')
      from jsonb_each(j -> 'hide') h cross join lateral jsonb_array_elements_text(h.value) q(v)
      join public.spots s on s.qid = q.v
    on conflict (qid) do update set why = excluded.why, name = excluded.name;

  -- Ajoutés
  insert into public.spots as s (qid, name, name_norm, descr, kind, mot, cat, lat, lng, radius, tier, sl, city, heritage,
                                 fr, en, img, commons, checked, updated_at)
    select x ->> 0, x ->> 2, private.norm(x ->> 2), left(x ->> 3, 250), x ->> 4, x ->> 5, x ->> 6, (x ->> 7)::float8,
           (x ->> 8)::float8, (x ->> 9)::int, (x ->> 10)::smallint, (x ->> 11)::int, x ->> 1, (x ->> 12)::boolean,
           left(x ->> 13, 200), left(x ->> 14, 200), x ->> 15, x ->> 16, true, now()
      from jsonb_array_elements(j -> 'add') x
    on conflict (qid) do update
      set name = excluded.name, name_norm = excluded.name_norm, descr = excluded.descr, kind = excluded.kind, mot = excluded.mot,
          cat = excluded.cat, lat = excluded.lat, lng = excluded.lng, radius = excluded.radius, tier = excluded.tier,
          sl = excluded.sl, heritage = excluded.heritage, fr = excluded.fr, en = excluded.en, img = excluded.img,
          commons = excluded.commons, checked = true, updated_at = now(),
          site = case when s.site_by = 'extra' then null else s.site end,
          site_by = case when s.site_by = 'extra' then null else s.site_by end;

  -- Les petits mots
  update public.spots s set mot = w.key
    from jsonb_each(j -> 'mot') w cross join lateral jsonb_array_elements_text(w.value) q(v) where s.qid = q.v;

  perform private.spots_finish();

  r := jsonb_build_object(
    'avant', v_avant, 'apres', (select count(*) from public.spots where not hidden),
    'visibles', (select jsonb_object_agg(quoi, n) from (select l.quoi, count(*) filter (where not s.hidden) || '/' || count(*) as n
                   from pg_temp.z_liste l left join public.spots s on s.qid = l.qid group by 1) z),
    'ajouts_deja_la', v_deja,
    'ajouts_caches', (select jsonb_agg(jsonb_build_array(s.name, s.city, s.site, h.why, s.kind)) from pg_temp.z_liste l join public.spots s on s.qid = l.qid
                        left join private.spot_hide h on h.qid = s.qid where l.quoi in ('ajout', 'remis') and s.hidden),
    'autres_changes', (select count(*) from public.spots s join pg_temp.z_avant a on a.qid = s.qid
                        where not exists (select 1 from pg_temp.z_liste l where l.qid = s.qid)
                          and (s.hidden is distinct from a.hidden or s.city is distinct from a.city)),
    'mots', (select count(*) from public.spots where mot is not null and not hidden),
    'liste', (select count(*) from private.spot_hide),
    'rangs_faux', (select count(*) from (select count(*) n, max(rank) m from public.spots where not hidden group by city) z where n <> m),
    'villes_vides', (select count(*) from private.spot_cities c where not exists (select 1 from public.spots s where s.city = c.name and not s.hidden)),
    'plus_de_80', (select jsonb_object_agg(city, n) from (select city, count(*) n from public.spots where not hidden group by 1 having count(*) > 80) z),
    'autour', jsonb_build_object('Paris', jsonb_array_length(public.spots_near(48.86, 2.34)), 'Londres', jsonb_array_length(public.spots_near(51.51, -0.12)),
                                 'Rome', jsonb_array_length(public.spots_near(41.9, 12.48)), 'Marseille', jsonb_array_length(public.spots_near(43.3, 5.37))));
  if p_essai then raise exception '%', r; end if;
  return r;
end
$fn$;
revoke all on function private.spots_verifie(text, text, boolean) from public, anon, authenticated;

-- Les données, à une version précise du fichier
select private.spots_verifie('https://raw.githubusercontent.com/daeronnn92-cpu/Dehors/ac402b8f8655d62103166c9f1506afc7163d28f5/supabase/15_contenu_verifie.json',
                             '5b2c0c5bb91d3f9dc2ed61cbd462196a', false);
drop function private.spots_verifie(text, text, boolean);
