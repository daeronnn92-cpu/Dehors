-- =====================================================================
--  Dehors · Construction des incontournables depuis Wikidata
--  À lancer à la main (éditeur SQL de Supabase), jamais par l'app.
--  Nécessite l'extension http.
--
--    select private.spots_build(2);   -- 2 villes par appel, à répéter
--    select private.spots_finish();   -- villes, rangs, doublons
--
--  Les villes et les lieux mythiques de l'app sont recopiés dans
--  private.spot_cities et private.spot_sites (voir README).
--    select private.spots_sites_lookup(10); -- photos des lieux mythiques restants
--  Pour tout refaire : update private.spot_cities set done_at = null;
-- =====================================================================

create extension if not exists http with schema extensions;

create table if not exists private.spot_cities (
  name    text primary key,
  country text not null,
  lat     double precision not null,
  lng     double precision not null,
  r       double precision not null,
  capital boolean not null default false,
  done_at timestamptz,
  n       integer,
  err     text,
  tries   integer not null default 0,
  qlat    double precision,
  qlng    double precision
);
alter table public.spots add column if not exists site_by text;
alter table public.spots add column if not exists heritage boolean not null default false;

create table if not exists private.spot_sites (
  id     text primary key,
  title  text not null,
  lat    double precision not null,
  lng    double precision not null,
  radius integer not null,
  tried  boolean not null default false
);

-- Une requête SPARQL envoyée au service Wikidata
create or replace function private.sparql(q text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  r extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '70');
  r := extensions.http(('GET',
        'https://query.wikidata.org/sparql?format=json&query=' || extensions.urlencode(q),
        array[extensions.http_header('User-Agent', 'DehorsBot/1.0 (https://dehors-sandy.vercel.app)'),
              extensions.http_header('Accept', 'application/sparql-results+json')],
        null, null)::extensions.http_request);
  if r.content is null or left(ltrim(r.content), 1) <> '{' then
    raise exception 'sparql % : %', r.status, left(coalesce(r.content, ''), 300);
  end if;
  return (r.content::jsonb) -> 'results' -> 'bindings';
end
$$;

-- Ce qui n'est pas un lieu à visiter : communes et découpages administratifs,
-- événements, écoles, entreprises, clubs, unités militaires, gares et stations,
-- aéroports, réseaux de transport, rivières, hôpitaux, autoroutes, médias,
-- cités antiques disparues, sous-marins, pays et États, organisations internationales,
-- agglomérations, comtés, peintures. Le classement de Wikidata a des détours : un lieu
-- protégé (patrimoine) ou déclaré attraction touristique est gardé quoi qu'il arrive.
create or replace function private.wd_bad()
returns text
language sql
immutable
set search_path = ''
as $$
  select 'wd:Q1190554 wd:Q2385804 wd:Q4830453 wd:Q847017 wd:Q176799 wd:Q515 wd:Q3957 wd:Q532 wd:Q5084 '
      || 'wd:Q1549591 wd:Q15284 wd:Q484170 wd:Q747074 wd:Q2074737 wd:Q262166 wd:Q184188 wd:Q18524218 '
      || 'wd:Q702842 wd:Q194203 wd:Q22923920 wd:Q1907114 wd:Q55488 wd:Q928830 wd:Q22808403 wd:Q2175765 '
      || 'wd:Q953806 wd:Q1248784 wd:Q5503 wd:Q1199344 wd:Q12162186 wd:Q4022 wd:Q16917 wd:Q46622 '
      || 'wd:Q15265344 wd:Q1002697 wd:Q148837 wd:Q2811 wd:Q6256 wd:Q107390 wd:Q10864048 '
      || 'wd:Q13220204 wd:Q13221722 wd:Q14757767 wd:Q484652 wd:Q159313 wd:Q28575 wd:Q3305213'
$$;

-- Les lieux les plus connus (nombre d'éditions de Wikipédia) autour d'un point.
-- Trois étages pour rester sous le délai de Wikidata, même à Londres ou Tokyo :
-- les plus connus d'abord, puis le tri des types de lieux, puis les détails.
create or replace function private.wd_spots_query(p_lat float8, p_lng float8, p_r float8, p_min int, p_lim int)
returns text
language sql
immutable
set search_path = ''
as $f$
select format($q$SELECT ?item (SAMPLE(?lab) AS ?l) (SAMPLE(?labe) AS ?le) (SAMPLE(?ds) AS ?d) ?sl
 (SAMPLE(?lat) AS ?la) (SAMPLE(?lon) AS ?lo) (SAMPLE(?frt) AS ?fr) (SAMPLE(?ent) AS ?en) (SAMPLE(?im) AS ?img)
 (SAMPLE(?cc) AS ?com) (MAX(?ar) AS ?area) (SAMPLE(?kl) AS ?kind) (SAMPLE(?nat) AS ?n) (SAMPLE(?spo) AS ?s) (SAMPLE(?foo) AS ?f) (SAMPLE(?her) AS ?h)
WHERE {
  { SELECT ?item ?sl ?coord WHERE {
      { SELECT ?item ?sl ?coord WHERE {
          SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(%s %s)"^^geo:wktLiteral . bd:serviceParam wikibase:radius "%s" . }
          ?item wikibase:sitelinks ?sl . FILTER(?sl >= %s)
        } ORDER BY DESC(?sl) LIMIT %s }
      FILTER (NOT EXISTS { ?item wdt:P31/wdt:P279* ?bad . VALUES ?bad { %s } }
              || EXISTS { ?item wdt:P1435 ?heritage } || EXISTS { ?item wdt:P31 wd:Q570116 })
      FILTER NOT EXISTS { ?item wdt:P576 ?gone }
    } ORDER BY DESC(?sl) LIMIT %s }
  OPTIONAL { ?item rdfs:label ?lab FILTER(lang(?lab)="fr") }
  OPTIONAL { ?item rdfs:label ?labe FILTER(lang(?labe)="en") }
  OPTIONAL { ?item schema:description ?ds FILTER(lang(?ds)="fr") }
  OPTIONAL { ?a1 schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> ; schema:name ?frt }
  OPTIONAL { ?a2 schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?ent }
  OPTIONAL { ?item wdt:P18 ?im }
  OPTIONAL { ?item wdt:P373 ?cc }
  OPTIONAL { ?item p:P2046/psv:P2046/wikibase:quantityNormalized/wikibase:quantityAmount ?ar }
  OPTIONAL { ?item wdt:P31 ?k . ?k rdfs:label ?kl FILTER(lang(?kl)="fr") }
  BIND(EXISTS { ?item wdt:P31/wdt:P279* ?nn . VALUES ?nn { wd:Q22698 wd:Q40080 wd:Q23442 wd:Q8502 wd:Q46831 wd:Q473972 wd:Q35666 wd:Q23397 wd:Q34038 wd:Q39816 wd:Q4421 wd:Q1107656 wd:Q167346 wd:Q43501 wd:Q185113 wd:Q33837 wd:Q35509 wd:Q54050 wd:Q133056 wd:Q2281788 } } AS ?nat)
  BIND(EXISTS { ?item wdt:P31/wdt:P279* ?ss . VALUES ?ss { wd:Q1076486 wd:Q483110 wd:Q2338524 wd:Q130003 } } AS ?spo)
  BIND(EXISTS { ?item wdt:P31/wdt:P279* ?ff . VALUES ?ff { wd:Q330284 wd:Q11707 } } AS ?foo)
  BIND(EXISTS { ?item wdt:P1435 ?hh } AS ?her)
  BIND(geof:latitude(?coord) AS ?lat) BIND(geof:longitude(?coord) AS ?lon)
} GROUP BY ?item ?sl ORDER BY DESC(?sl)$q$, p_lng, p_lat, p_r, p_min, greatest(150, p_lim * 5), private.wd_bad(), p_lim)
$f$;

-- Range les résultats d'une requête dans public.spots
create or replace function private.spots_store(b jsonb, p_city text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
begin
  with raw as (
    select replace(x -> 'item' ->> 'value', 'http://www.wikidata.org/entity/', '') as qid,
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
           coalesce(x -> 'n' ->> 'value', 'false') = 'true' as nat,
           coalesce(x -> 's' ->> 'value', 'false') = 'true' as spo,
           coalesce(x -> 'f' ->> 'value', 'false') = 'true' as foo,
           coalesce(x -> 'h' ->> 'value', 'false') = 'true' as her
      from jsonb_array_elements(b) x
  ), v as (
    select qid, upper(left(lab, 1)) || substr(lab, 2) as name, descr, kind, sl, lat, lng, fr, en, img, commons, her,
           case when spo then 'sport' when foo then 'food' when nat then 'nature' else 'culture' end as cat,
           case when nat then least(2500, greatest(300, coalesce(sqrt(area / pi()), 400)))::int
                when spo then 250
                when coalesce(kind, '') ~* '(rue|avenue|boulevard|place|quartier|port|pont|promenade|quai|jardin|plage)' then 250
                else 150 end as radius,
           least(3, 1 + (sl >= 50)::int
                      + (nat and (coalesce(kind, '') ~* '(île|archipel|montagne|massif|sommet|grotte|glacier|volcan|chaîne|cap)'
                                  or coalesce(area, 0) > 5e6))::int) as tier
      from raw
     where lab is not null and qid ~ '^Q[0-9]{1,12}$' and lat is not null and lng is not null
  )
  insert into public.spots as s (qid, name, name_norm, descr, kind, cat, lat, lng, radius, tier, sl, city,
                                 fr, en, img, commons, heritage, updated_at)
  select qid, left(name, 160), private.norm(name), left(descr, 250), left(kind, 80), cat, lat, lng, radius, tier, sl,
         p_city, left(fr, 200), left(en, 200), left(img, 250), left(commons, 200), her, now()
    from v
  on conflict (qid) do update
     set name = excluded.name, name_norm = excluded.name_norm, descr = excluded.descr, kind = excluded.kind,
         cat = excluded.cat, lat = excluded.lat, lng = excluded.lng, radius = excluded.radius, tier = excluded.tier,
         sl = excluded.sl, fr = excluded.fr, en = excluded.en, img = excluded.img, commons = excluded.commons,
         heritage = excluded.heritage, city = coalesce(s.city, excluded.city), updated_at = now();
  get diagnostics v_n = row_count;
  return v_n;
end
$$;

-- Construit les villes pas encore faites, quelques-unes par appel
create or replace function private.spots_build(p_max integer default 8)
returns text
language plpgsql
set search_path = ''
as $$
declare
  c     record;
  b     jsonb;
  v_lim integer;
  v_n   integer;
  v_out text := '';
begin
  for c in select * from private.spot_cities where done_at is null and tries < 3
            order by tries, capital desc, r desc, name limit p_max loop
    v_lim := case when c.capital then 60 else least(45, greatest(12, round(c.r * 3)::int)) end;
    update private.spot_cities set tries = tries + 1 where name = c.name;
    begin
      -- Grandes villes : rayon plafonné et lieux assez connus seulement, sinon Wikidata dépasse
      -- son délai ; à chaque nouvel essai, on resserre encore autour du centre.
      b := private.sparql(private.wd_spots_query(coalesce(c.qlat, c.lat), coalesce(c.qlng, c.lng),
                            case c.tries when 0 then least(c.r, 15) when 1 then least(c.r, 8) else least(c.r, 5) end,
                            case when c.tries >= 1 then 12 when c.r >= 15 then 10 when c.r >= 10 then 6 else 4 end,
                            v_lim));
      v_n := private.spots_store(b, c.name);
      update private.spot_cities set done_at = now(), n = v_n, err = null where name = c.name;
      v_out := v_out || c.name || ' ' || v_n || ' · ';
      perform pg_sleep(2);  -- on reste poli avec le service de Wikidata
    exception when others then
      if sqlerrm like 'sparql 429%' then
        -- Trop de requêtes : cet essai ne compte pas, on s'arrête jusqu'au prochain passage
        update private.spot_cities set tries = tries - 1 where name = c.name;
        v_out := v_out || 'pause demandée par Wikidata · ';
        exit;
      end if;
      update private.spot_cities set err = left(sqlerrm, 200) where name = c.name;
      v_out := v_out || c.name || ' ERREUR · ';
      perform pg_sleep(5);
    end;
  end loop;
  return v_out || (select count(*) from private.spot_cities where done_at is null and tries < 3) || ' restantes';
end
$$;

-- Termine : chaque lieu va à la ville la plus proche, on écarte les doublons
-- des lieux mythiques de l'app, puis on numérote du plus connu au moins connu
-- (un monument protégé ou un lieu avec photo passe un peu devant).
create or replace function private.spots_finish()
returns text
language plpgsql
set search_path = ''
as $$
begin
  update public.spots s
     set city = c.name
    from (select distinct on (sp.qid) sp.qid, ci.name
            from public.spots sp
            join private.spot_cities ci on private.km(sp.lat, sp.lng, ci.lat, ci.lng) <= ci.r + 3
           order by sp.qid, private.km(sp.lat, sp.lng, ci.lat, ci.lng) / ci.r) c
   where c.qid = s.qid and s.city is distinct from c.name;

  -- Ce que Wikidata range parmi les lieux mais qui n'en est pas un (organisations,
  -- assemblées, fresques, découpages…) : repéré par sa description ou son type
  update public.spots set site = null, site_by = null, hidden = false where site_by = 'near';
  update public.spots set hidden = false where site is null and hidden;
  update public.spots set hidden = true
   where site is null
     and (coalesce(descr, '') ~* '^(organisation|organization|programme|agence|institution|prélature|fresque|peinture|tableau|comté|zone administrative|subdivision|région|chambre (basse|haute)|parti |club |équipe|entreprise|société|association|syndicat|ministère|ambassade|consulat|université|école|lycée|collège|banque|journal|chaîne de télévision|station de radio|compétition|tournoi|bataille|élection|conférence|traité|famille|dynastie|ordre )'
          or coalesce(kind, '') ~* '\m(organisation|programme|prélature|fresque|peinture|chambre des|comté|assemblée|parlement|parti politique|agence|ministère|ambassade|consulat|tribunal|université)\M'
          or coalesce(descr, '') ~* '^type '
          or name_norm in (select private.norm(name) from private.spot_cities));

  -- Chaque lieu mythique est relié à l'élément tout proche dont le nom lui ressemble le plus,
  -- sinon au plus connu (« Chapelle Sixtine » plutôt que la basilique Saint-Pierre voisine)
  update public.spots s
     set site = m.id, site_by = 'near', hidden = true
    from (select distinct on (st.id) st.id, sp.qid
            from private.spot_sites st
            join public.spots sp on not sp.hidden
                                and private.km(sp.lat, sp.lng, st.lat, st.lng) * 1000 <= least(greatest(st.radius, 250), 600)
            cross join lateral (select count(*) as score from unnest(string_to_array(private.norm(st.title), ' ')) w
                                 where char_length(w) > 3 and sp.name_norm like '%' || w || '%') nm
           where not exists (select 1 from public.spots z where z.site = st.id)
             and (nm.score > 0 or private.km(sp.lat, sp.lng, st.lat, st.lng) * 1000 <= least(st.radius, 250))
           order by st.id, nm.score desc, sp.sl desc) m
   where m.qid = s.qid and s.site is null;

  update public.spots s
     set rank = r.rk
    from (select qid, row_number() over (partition by city
                                         order by sl + case when heritage then 10 else 0 end
                                                     + case when img is not null then 2 else 0 end desc, qid) as rk
            from public.spots where not hidden) r
   where r.qid = s.qid;

  return (select count(*) filter (where not hidden) || ' lieux visibles, '
                 || count(*) filter (where site is not null) || ' lieux mythiques reliés, '
                 || count(*) filter (where hidden and site is null) || ' écartés, '
                 || count(distinct city) || ' villes'
            from public.spots);
end
$$;

-- Les lieux mythiques sans équivalent trouvé : on cherche l'élément Wikidata
-- le plus connu tout près (pour leurs photos et leur description)
create or replace function private.spots_sites_lookup(p_max integer default 10)
returns text
language plpgsql
set search_path = ''
as $$
declare
  st    record;
  b     jsonb;
  v_qid text;
  v_out text := '';
begin
  for st in select x.* from private.spot_sites x
             where not x.tried and not exists (select 1 from public.spots sp where sp.site = x.id)
             order by x.id limit p_max loop
    update private.spot_sites set tried = true where id = st.id;
    begin
      b := private.sparql(private.wd_spots_query(st.lat, st.lng,
                            greatest(0.3, least(st.radius * 1.2 / 1000.0, 2.0)), 3, 1));
      v_qid := replace(b -> 0 -> 'item' ->> 'value', 'http://www.wikidata.org/entity/', '');
      if v_qid is null then
        v_out := v_out || st.id || ' (rien) · ';
        continue;
      end if;
      perform private.spots_store(b, null);
      update public.spots set site = st.id, site_by = 'lookup', hidden = true where qid = v_qid;
      v_out := v_out || st.id || ' · ';
    exception when others then
      v_out := v_out || st.id || ' ERREUR · ';
      perform pg_sleep(3);
    end;
  end loop;
  return v_out;
end
$$;

-- Tout en tâche de fond (pg_cron), une étape par minute, puis la tâche s'arrête d'elle-même :
--   select cron.schedule('dehors-spots', '* * * * *',
--                        'set statement_timeout = ''9min''; select private.spots_cron();');
--  Le délai de 9 minutes est nécessaire : une requête Wikidata peut prendre jusqu'à 70 s.
create or replace function private.spots_cron()
returns text
language plpgsql
set search_path = ''
as $$
declare
  v text;
begin
  if not pg_try_advisory_lock(727001) then
    return 'déjà en cours';
  end if;
  begin
    if exists (select 1 from private.spot_cities where done_at is null and tries < 3) then
      v := private.spots_build(5);
    elsif exists (select 1 from private.spot_sites x
                   where not x.tried and not exists (select 1 from public.spots sp where sp.site = x.id)) then
      perform private.spots_finish();
      v := private.spots_sites_lookup(4);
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

revoke all on function private.sparql(text), private.wd_bad(), private.wd_spots_query(float8, float8, float8, int, int),
  private.spots_store(jsonb, text), private.spots_build(integer), private.spots_finish(),
  private.spots_sites_lookup(integer), private.spots_cron()
  from public, anon, authenticated;
