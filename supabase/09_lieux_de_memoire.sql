-- =====================================================================
--  Dehors · Les lieux de mémoire ne sont pas des hauts faits
--  (5/12/2026, à lancer après 07_parcs_et_nature.sql)
--
--  Wikidata range parmi les lieux des camps de concentration, des ghettos
--  et des mémoriaux de la Shoah : ils sortaient comme des monuments à
--  débloquer (le ghetto de Varsovie était premier à Varsovie). Dehors ne
--  fait pas un jeu d'un lieu de mémoire (Auschwitz est déjà écarté des
--  villes) : ces lieux restent cachés, construction après construction.
--  Même chose pour quelques faux lieux : un programme, un geste, un arbre
--  tombé en 2010.
--
--  Deux façons de les repérer :
--    1. un par un, dans private.spot_hide (élément Wikidata) ;
--    2. par leur nom, leur type ou leur description : camp de
--       concentration, d'extermination ou d'internement, Shoah,
--       Holocauste, génocide, ghetto des nazis.
--  Restent visibles : les musées d'histoire (Mémorial de Caen, musées de
--  la Résistance…), les cimetières, les monuments aux morts et les
--  anciennes prisons devenues monuments (Conciergerie, Kilmainham).
--
--  private.spots_finish() appelle private.spots_memoire() à chaque
--  passage (version 3 dans 05). En production (version 2 du tri), le même
--  appel a été ajouté le même jour à spots_finish, au même endroit : après
--  les faux lieux, avant la liaison des lieux mythiques.
-- =====================================================================

create table if not exists private.spot_hide (
  qid   text primary key check (qid ~ '^Q[0-9]+$'),
  why   text not null check (why in ('lieu de mémoire', 'faux lieu')),
  name  text not null,
  added timestamptz not null default now()
);
alter table private.spot_hide enable row level security;
revoke all on private.spot_hide from public, anon, authenticated;

insert into private.spot_hide (qid, why, name) values
  ('Q481647',  'lieu de mémoire', 'Camp des Milles (Aix-en-Provence)'),
  ('Q8261202', 'lieu de mémoire', 'Camp de concentration de Los Almendros (Alicante)'),
  ('Q165366',  'lieu de mémoire', 'Maison Anne Frank (Amsterdam)'),
  ('Q698270',  'lieu de mémoire', 'Camp de concentration de Banjica (Belgrade)'),
  ('Q701910',  'lieu de mémoire', 'Camp de concentration de Sajmište (Belgrade)'),
  ('Q160700',  'lieu de mémoire', 'Mémorial aux Juifs assassinés d''Europe (Berlin)'),
  ('Q473811',  'lieu de mémoire', 'Chaussures au bord du Danube (Budapest)'),
  ('Q309472',  'lieu de mémoire', 'Ghetto de Cracovie'),
  ('Q160408',  'lieu de mémoire', 'Camp de Płaszów (Cracovie)'),
  ('Q535035',  'lieu de mémoire', 'Musée de l''Holocauste (Montréal)'),
  ('Q698342',  'lieu de mémoire', 'Ghetto de Riga'),
  ('Q692676',  'lieu de mémoire', 'Camp de concentration de Varsovie'),
  ('Q154607',  'lieu de mémoire', 'Ghetto de Varsovie'),
  ('Q429007',  'lieu de mémoire', 'Monument aux héros du ghetto (Varsovie)'),
  ('Q116366',  'lieu de mémoire', 'Prison de Pawiak, prison de la Gestapo (Varsovie)'),
  ('Q707539',  'lieu de mémoire', 'Ghetto de Vilnius'),
  ('Q49057',   'faux lieu',       'Arbre d''Anne Frank (Amsterdam), tombé en 2010'),
  ('Q154494',  'faux lieu',       'Aktion T4 (Berlin), un programme d''extermination'),
  ('Q703911',  'faux lieu',       'Agenouillement de Willy Brandt (Varsovie), un geste')
on conflict (qid) do update set why = excluded.why, name = excluded.name;

-- Appelée par spots_finish, après le dévoilement de ce qui n'est plus relié
-- à un lieu mythique et après les faux lieux. Renvoie le nombre de lieux cachés.
create or replace function private.spots_memoire()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
begin
  update public.spots s
     set hidden = true
   where s.site is null and not s.hidden
     and (s.qid in (select h.qid from private.spot_hide h)
          or concat_ws(' | ', s.name, s.kind, s.descr)
             ~* '(camp de concentration|camp d.extermination|camp d.internement|centre de mise à mort|extermination|shoah|holocauste?|génocide)'
          -- Les ghettos des nazis, pas les anciens quartiers juifs (Venise, Rome)
          or concat_ws(' | ', s.name, s.kind, s.descr) ~* 'ghetto.*(nazi|reich|guerre mondiale|occupée)');
  get diagnostics v_n = row_count;
  return v_n;
end
$$;

revoke all on function private.spots_memoire() from public, anon, authenticated;
