-- =====================================================================
--  Dehors · Parcs, jardins et nature autour de chaque ville
--  À lancer après 06_liens_lieux_mythiques.sql, à la main (éditeur SQL
--  de Supabase), jamais par l'app. Nécessite l'extension http.
--
--  Les incontournables de 05 retiennent les lieux les plus connus dans le
--  monde (nombre d'éditions de Wikipédia) : un musée passe toujours devant
--  un parc, et un parc aimé des gens du coin n'entre jamais. Exemple : le
--  Parc de Sceaux (6 éditions de Wikipédia, monument historique, 181 ha),
--  alors que les lieux de Paris retenus en ont 38 au moins.
--
--  Ici, un second passage cherche autour de chaque ville les parcs,
--  jardins, bois, plages, lacs, zoos et points de vue, et garde les plus
--  remarquables : connus, protégés (monument historique, jardin
--  remarquable…) ou grands. Puis, dans la liste de chaque ville, un lieu
--  de nature est placé tous les trois lieux, pour qu'on les voie.
--
--  Grandes villes : la recherche est faite en 7 morceaux (un au centre,
--  six autour), sinon Wikidata dépasse son délai de 60 s. Les villes les
--  plus denses (Paris, le 4/12/2026) échouent encore : après trois essais,
--  chaque morceau est recoupé en 7, soit 49 petits cercles d'environ 4 km,
--  gardés au fur et à mesure dans private.green_scratch.
--
--  Lancement en tâche de fond (pg_cron), environ 1 h :
--    update private.spot_cities set green_at = null, green_tries = 0, green_err = null;
--    delete from private.green_scratch;
--    select cron.schedule('dehors-spots', '* * * * *',
--                         'set statement_timeout = ''9min''; select private.spots_cron();');
--  La tâche s'arrête d'elle-même à la fin (spots_finish, puis plus rien).
-- =====================================================================

alter table private.spot_cities add column if not exists green_at timestamptz;
alter table private.spot_cities add column if not exists green_n integer;
alter table private.spot_cities add column if not exists green_err text;
alter table private.spot_cities add column if not exists green_tries integer not null default 0;
alter table public.spots add column if not exists heritage boolean not null default false;

-- Les réponses de Wikidata pour une ville faite en petits morceaux, gardées d'un passage à l'autre
create table if not exists private.green_scratch (
  city text not null,
  tile text not null,
  b    jsonb not null,
  at   timestamptz not null default now(),
  primary key (city, tile)
);
alter table private.green_scratch enable row level security;
revoke all on private.green_scratch from public, anon, authenticated;

-- Les parcs, jardins, bois, plages, lacs, zoos et points de vue autour d'un point.
-- Les types de Wikidata sont pris tels quels, sans leurs sous-types : c'est ce qui garde
-- la requête rapide. La recherche autour du point passe en premier (optimiseur coupé),
-- sinon Wikidata parcourt tous les parcs du monde avant de regarder où ils sont.
create or replace function private.wd_green_query(p_lat float8, p_lng float8, p_r float8)
returns text
language sql
immutable
set search_path = ''
as $f$
select format($q$SELECT ?item (SAMPLE(?lab) AS ?l) (SAMPLE(?labe) AS ?le) (SAMPLE(?ds) AS ?d) ?sl
 (SAMPLE(?lat) AS ?la) (SAMPLE(?lon) AS ?lo) (SAMPLE(?frt) AS ?fr) (SAMPLE(?ent) AS ?en) (SAMPLE(?im) AS ?img)
 (SAMPLE(?cc) AS ?com) (MAX(?ar) AS ?area) (SAMPLE(?kl) AS ?kind) (SAMPLE(?hh) AS ?h)
WHERE {
  { SELECT ?item ?sl ?coord WHERE {
      { SELECT DISTINCT ?item ?coord WHERE {
          hint:Query hint:optimizer "None" .
          SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(%s %s)"^^geo:wktLiteral . bd:serviceParam wikibase:radius "%s" . }
          ?item wdt:P31 ?t .
          VALUES ?t { wd:Q22698 wd:Q22746 wd:Q1107656 wd:Q12774 wd:Q2244647 wd:Q167346 wd:Q43501 wd:Q179049 wd:Q46169 wd:Q4421 wd:Q40080 wd:Q23397 wd:Q3215290 wd:Q34038 wd:Q6017969 }
        } }
      ?item wikibase:sitelinks ?sl . FILTER(?sl >= 2)
    } ORDER BY DESC(?sl) LIMIT 150 }
  FILTER NOT EXISTS { ?item wdt:P576 ?gone }
  OPTIONAL { ?item rdfs:label ?lab FILTER(lang(?lab)="fr") }
  OPTIONAL { ?item rdfs:label ?labe FILTER(lang(?labe)="en") }
  OPTIONAL { ?item schema:description ?ds FILTER(lang(?ds)="fr") }
  OPTIONAL { ?a1 schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> ; schema:name ?frt }
  OPTIONAL { ?a2 schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?ent }
  OPTIONAL { ?item wdt:P18 ?im }
  OPTIONAL { ?item wdt:P373 ?cc }
  OPTIONAL { ?item p:P2046/psv:P2046/wikibase:quantityNormalized/wikibase:quantityAmount ?ar }
  OPTIONAL { ?item wdt:P31 ?k . ?k rdfs:label ?kl FILTER(lang(?kl)="fr") }
  OPTIONAL { ?item wdt:P1435 ?hh }
  BIND(geof:latitude(?coord) AS ?lat) BIND(geof:longitude(?coord) AS ?lon)
} GROUP BY ?item ?sl ORDER BY DESC(?sl)$q$, p_lng, p_lat, p_r)
$f$;

-- Les morceaux d'une recherche : un seul cercle pour une petite zone ; pour une grande,
-- un cercle au centre et six autour, qui se recouvrent jusqu'au bord.
create or replace function private.green_tiles(p_lat float8, p_lng float8, p_r float8, p_split boolean)
returns table (lat float8, lng float8, r float8)
language sql
immutable
set search_path = ''
as $$
  select p_lat, p_lng, p_r where not p_split
  union all
  select p_lat, p_lng, p_r * 0.5 where p_split
  union all
  select p_lat + 0.65 * p_r / 111.32 * cos(radians(a)),
         p_lng + 0.65 * p_r / (111.32 * greatest(cos(radians(p_lat)), 0.05)) * sin(radians(a)),
         p_r * 0.55
    from generate_series(0, 300, 60) a
   where p_split
$$;

-- Range les lieux de nature trouvés autour d'une ville : les plus remarquables d'abord
-- (connus, protégés, grands), p_lim au plus. Un lieu déjà connu de l'app n'est pas touché.
create or replace function private.spots_store_green(b jsonb, p_city text, p_lim integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
begin
  with raw as (
    select distinct on (qid) *
      from (select replace(x -> 'item' ->> 'value', 'http://www.wikidata.org/entity/', '') as qid,
                   coalesce(x -> 'l' ->> 'value', x -> 'le' ->> 'value') as lab,
                   x -> 'd' ->> 'value' as descr,
                   x -> 'kind' ->> 'value' as kind,
                   (x -> 'sl' ->> 'value')::int as sl,
                   (x -> 'la' ->> 'value')::float8 as lat,
                   (x -> 'lo' ->> 'value')::float8 as lng,
                   x -> 'fr' ->> 'value' as fr,
                   x -> 'en' ->> 'value' as en,
                   nullif(regexp_replace(coalesce(x -> 'img' ->> 'value', ''), '^.*/Special:FilePath/', ''), '') as img,
                   x -> 'com' ->> 'value' as commons,
                   (x -> 'area' ->> 'value')::float8 as area,
                   x ? 'h' as her
              from jsonb_array_elements(b) x) r0
     order by qid, sl desc
  ), v as (
    -- Une surface n'est crue que pour un lieu protégé ou assez connu : Wikidata en a de fausses
    select raw.*, case when her or sl >= 10 then area end as area_ok
      from raw
     where lab is not null and qid ~ '^Q[0-9]{1,12}$' and lat is not null and lng is not null
       and not exists (select 1 from public.spots s where s.qid = raw.qid)
  ), pick as (
    select *,
           -- Le titre de l'article Wikipédia s'il est plus court que le nom de Wikidata :
           -- « Parc de Sceaux » plutôt que « domaine départemental de Sceaux - château de Sceaux »
           case when fr is not null and length(regexp_replace(fr, ' \(.*\)$', '')) < length(lab)
                then regexp_replace(fr, ' \(.*\)$', '') else lab end as nm
      from v
     order by sl + case when her then 10 else 0 end + least(20, coalesce(area_ok, 0) / 1e5) desc, qid
     limit greatest(p_lim, 0)
  )
  insert into public.spots (qid, name, name_norm, descr, kind, cat, lat, lng, radius, tier, sl, city,
                            fr, en, img, commons, heritage, updated_at)
  select qid, left(upper(left(nm, 1)) || substr(nm, 2), 160), private.norm(nm), left(descr, 250), left(kind, 80),
         'nature', lat, lng,
         (case when area_ok is not null then least(2500, greatest(250, sqrt(area_ok / pi()) + 50))
               when coalesce(kind, '') ~* '(plage|lac|forêt|réserve|parc national|chute)' then 500
               else 250 end)::int,
         least(3, 1 + (sl >= 50)::int + (coalesce(area_ok, 0) > 5e6)::int),
         sl, p_city, left(fr, 200), left(en, 200), left(img, 250), left(commons, 200), her, now()
    from pick
  on conflict (qid) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end
$$;

-- Le passage « nature », quelques villes par appel. Une petite zone est cherchée d'un coup ;
-- une grande, ou après un échec, en morceaux. Chaque appel s'arrête avant le délai de pg_cron.
create or replace function private.spots_green(p_max integer default 4)
returns text
language plpgsql
set search_path = ''
as $$
declare
  c       record;
  t       record;
  b       jsonb;
  v_r     float8;
  v_lim   integer;
  v_n     integer;
  v_out   text := '';
  v_start timestamptz := clock_timestamp();
begin
  for c in select * from private.spot_cities where green_at is null and green_tries < 3
            order by green_tries, capital desc, r desc, name limit p_max loop
    exit when clock_timestamp() - v_start > interval '2 minutes';
    v_lim := case when c.capital then 25 else least(15, greatest(5, round(c.r * 1.2)::int)) end;
    v_r := case c.green_tries when 0 then least(c.r + 3, 20) when 1 then least(c.r + 3, 15) else least(c.r, 10) end;
    update private.spot_cities set green_tries = green_tries + 1 where name = c.name;
    begin
      b := '[]'::jsonb;
      for t in select * from private.green_tiles(c.lat, c.lng, v_r, c.green_tries > 0 or v_r > 12) loop
        if clock_timestamp() - v_start > interval '7 minutes' then
          raise exception 'trop long, on reprendra plus tard';
        end if;
        b := b || private.sparql(private.wd_green_query(t.lat, t.lng, t.r));
        perform pg_sleep(2);  -- on reste poli avec le service de Wikidata
      end loop;
      v_n := private.spots_store_green(b, c.name, v_lim);
      update private.spot_cities set green_at = now(), green_n = v_n, green_err = null where name = c.name;
      v_out := v_out || c.name || ' ' || v_n || ' · ';
    exception when others then
      if sqlerrm like 'sparql 429%' then
        -- Trop de requêtes : cet essai ne compte pas, on s'arrête jusqu'au prochain passage
        update private.spot_cities set green_tries = green_tries - 1 where name = c.name;
        v_out := v_out || 'pause demandée par Wikidata · ';
        exit;
      end if;
      update private.spot_cities set green_err = left(sqlerrm, 200) where name = c.name;
      v_out := v_out || c.name || ' ERREUR · ';
      perform pg_sleep(5);
    end;
  end loop;
  return v_out || (select count(*) from private.spot_cities where green_at is null and green_tries < 3) || ' restantes';
end
$$;

-- Le rang de chaque lieu dans sa ville. La nature est mêlée au reste, un lieu tous les trois,
-- pour que les parcs et les plages se voient parmi les premiers incontournables d'une ville.
-- Dans chaque groupe : le plus connu d'abord, un lieu protégé ou avec photo passe un peu devant.
create or replace function private.spots_rank()
returns void
language sql
set search_path = ''
as $$
  update public.spots s
     set rank = r.rk
    from (select qid, row_number() over (partition by city order by pos * case when nat then 3 else 1 end, score desc, qid) as rk
            from (select qid, city, nat, score,
                         row_number() over (partition by city, nat order by score desc, qid) as pos
                    from (select qid, city, cat = 'nature' as nat,
                                 sl + case when heritage then 10 else 0 end + case when img is not null then 2 else 0 end as score
                            from public.spots
                           where not hidden) x) p) r
   where r.qid = s.qid and s.rank is distinct from r.rk;
$$;

-- Une ville trop dense pour les 7 morceaux (Paris, Londres, Tokyo…) : chaque morceau est recoupé
-- en 7, soit 49 petits cercles d'environ 4 km. Les réponses sont gardées dans green_scratch :
-- chaque passage reprend là où le précédent s'est arrêté. Renvoie le nombre de lieux ajoutés
-- quand la ville est finie, null s'il reste des morceaux à chercher.
create or replace function private.spots_green_fine(p_city text, p_budget interval default interval '6 minutes')
returns integer
language plpgsql
set search_path = ''
as $$
declare
  c       record;
  t       record;
  v_n     integer;
  v_miss  integer := 0;
  v_start timestamptz := clock_timestamp();
begin
  select * into c from private.spot_cities where name = p_city;
  if not found then
    raise exception 'ville inconnue : %', p_city;
  end if;
  for t in
    select s.lat, s.lng, s.r,
           round(s.lat::numeric, 4) || ',' || round(s.lng::numeric, 4) || ',' || round(s.r::numeric, 2) as k
      from private.green_tiles(c.lat, c.lng, least(c.r + 3, 20), true) m,
           lateral private.green_tiles(m.lat, m.lng, m.r, true) s
  loop
    continue when exists (select 1 from private.green_scratch g where g.city = p_city and g.tile = t.k);
    v_miss := v_miss + 1;
    exit when clock_timestamp() - v_start > p_budget;
    begin
      insert into private.green_scratch (city, tile, b)
      values (p_city, t.k, private.sparql(private.wd_green_query(t.lat, t.lng, t.r)));
      v_miss := v_miss - 1;
    exception when others then
      -- Un morceau en erreur est retenté au prochain passage ; trop de requêtes : on s'arrête là
      exit when sqlerrm like 'sparql 429%';
    end;
    perform pg_sleep(2);  -- on reste poli avec le service de Wikidata
  end loop;
  if v_miss > 0 then
    return null;
  end if;
  v_n := private.spots_store_green(
           (select jsonb_agg(x) from private.green_scratch g, jsonb_array_elements(g.b) x where g.city = p_city),
           p_city,
           case when c.capital then 25 else least(15, greatest(5, round(c.r * 1.2)::int)) end);
  update private.spot_cities set green_at = now(), green_n = v_n, green_err = null where name = p_city;
  delete from private.green_scratch where city = p_city;
  return v_n;
end
$$;

-- Tout en tâche de fond : d'abord les lieux connus (05), puis la nature (en petits morceaux
-- pour les villes qui ont échoué trois fois, sept passages au plus), puis la fin (05)
create or replace function private.spots_cron()
returns text
language plpgsql
set search_path = ''
as $$
declare
  v      text;
  v_city text;
begin
  if not pg_try_advisory_lock(727001) then
    return 'déjà en cours';
  end if;
  begin
    if exists (select 1 from private.spot_cities where done_at is null and tries < 3) then
      v := private.spots_build(5);
    elsif exists (select 1 from private.spot_cities where green_at is null and green_tries < 3) then
      v := private.spots_green(4);
    elsif exists (select 1 from private.spot_cities where green_at is null and green_tries < 10) then
      select name into v_city from private.spot_cities
       where green_at is null and green_tries < 10 order by green_tries, name limit 1;
      update private.spot_cities set green_tries = green_tries + 1 where name = v_city;
      v := v_city || ' en petits morceaux : ' || coalesce(private.spots_green_fine(v_city) || ' lieux', 'à suivre');
    else
      v := private.spots_finish();
      perform cron.unschedule('dehors-spots');
    end if;
  exception when others then
    v := 'erreur : ' || sqlerrm;
  end;
  perform pg_advisory_unlock(727001);
  return v;
end
$$;

revoke all on function private.wd_green_query(float8, float8, float8), private.green_tiles(float8, float8, float8, boolean),
  private.spots_store_green(jsonb, text, integer), private.spots_green(integer), private.spots_green_fine(text, interval),
  private.spots_rank(), private.spots_cron()
  from public, anon, authenticated;
