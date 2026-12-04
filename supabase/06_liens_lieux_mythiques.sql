-- =====================================================================
--  Dehors · Liaison des lieux mythiques avec les incontournables
--  (4/12/2026, à lancer après 05_incontournables_wikidata.sql)
--
--  Un lieu mythique de l'app (SITES) et un incontournable (public.spots)
--  peuvent être le même endroit : on cache alors l'incontournable, pour ne
--  pas montrer deux fois le Vieux-Port. Avant, on cachait le lieu le plus
--  connu tout près, sans regarder ce que c'était (l'Opéra de Marseille à la
--  place du Vieux-Port), et une recherche autour de chaque lieu mythique
--  ajoutait des éléments sans rapport (« Hot d'or », « Black Taj Mahal »).
--
--  Désormais un incontournable n'est relié à un lieu mythique que si :
--    1. c'est le même élément Wikidata que l'article Wikipédia du lieu
--       mythique (SITE_WIKI dans l'app), ou un autre élément pour le même
--       endroit (le parc national pour les Calanques) ;
--    2. sinon, il porte le même nom (vrai nom ou titre du lieu mythique)
--       à 1 km au plus.
--  private.spots_finish() appelle private.spots_link_sites() à chaque passage.
--
--  En production (version 2 du tri), spots_finish et spots_cron ont reçu le
--  même jour les mêmes changements que dans 05 : liaison par
--  spots_link_sites, cérémonies, prix et objets écartés, et plus de
--  recherche autour des lieux mythiques.
-- =====================================================================

alter table private.spot_sites add column if not exists name text;
alter table private.spot_sites add column if not exists qids text[] not null default '{}';

-- id, titre, lat, lng, rayon (m) : comme SITES dans l'app ; puis le vrai nom
-- et les éléments Wikidata du même endroit (celui de l'article Wikipédia d'abord)
insert into private.spot_sites as s (id, title, lat, lng, radius, name, qids) values
  ('louvre', 'La Joconde', 48.8606, 2.3376, 250, 'Musée du Louvre', '{Q19675}'),
  ('eiffel', 'Dame de fer', 48.8584, 2.2945, 200, 'Tour Eiffel', '{Q243}'),
  ('arc', 'Arc de Triomphe', 48.8738, 2.295, 150, 'Arc de triomphe de l''Étoile', '{Q64436}'),
  ('sacrecoeur', 'Butte Montmartre', 48.8867, 2.3431, 150, 'Basilique du Sacré-Cœur de Montmartre', '{Q28785,Q186115}'),  -- et Montmartre : le lieu mythique s'appelle « Butte Montmartre »
  ('notredame', 'Notre-Dame', 48.853, 2.3499, 150, 'Cathédrale Notre-Dame de Paris', '{Q2981}'),
  ('versailles', 'Roi Soleil', 48.8049, 2.1204, 450, 'Château de Versailles', '{Q2946}'),
  ('msm', 'Merveille de l''Occident', 48.6361, -1.5115, 500, 'Mont-Saint-Michel', '{Q20892,Q651388}'),  -- et l'abbaye, « la Merveille »
  ('chambord', 'Chambord', 47.6162, 1.517, 400, 'Château de Chambord', '{Q205367}'),
  ('pontdugard', 'Pont du Gard', 43.9475, 4.5353, 300, 'Pont du Gard', '{Q189764}'),
  ('carcassonne', 'Cité médiévale', 43.2063, 2.3637, 300, 'Cité de Carcassonne', '{Q389269}'),
  ('colisee', 'Gladiateur', 41.8902, 12.4922, 200, 'Colisée', '{Q10285}'),
  ('vatican', 'Chapelle Sixtine', 41.9022, 12.4539, 400, 'Chapelle Sixtine', '{Q2943}'),
  ('pise', 'Tour penchée', 43.723, 10.3966, 200, 'Tour de Pise', '{Q39054}'),
  ('sagrada', 'Sagrada Família', 41.4036, 2.1744, 200, 'Sagrada Família', '{Q48435}'),
  ('alhambra', 'Alhambra', 37.1761, -3.5881, 400, 'Alhambra', '{Q47476}'),
  ('bigben', 'Big Ben', 51.5007, -0.1246, 200, 'Big Ben', '{Q41225}'),
  ('acropole', 'Acropole', 37.9715, 23.7257, 300, 'Acropole d''Athènes', '{Q131013}'),
  ('brandebourg', 'Porte de Brandebourg', 52.5163, 13.3777, 200, 'Porte de Brandebourg', '{Q82425}'),
  ('atomium', 'Atomium', 50.8949, 4.3415, 200, 'Atomium', '{Q180901}'),
  ('liberte', 'Lady Liberty', 40.6892, -74.0445, 300, 'Statue de la Liberté', '{Q9202}'),
  ('timessquare', 'Times Square', 40.758, -73.9855, 200, 'Times Square', '{Q11259}'),
  ('goldengate', 'Golden Gate', 37.8199, -122.4783, 600, 'Golden Gate Bridge', '{Q44440}'),
  ('gizeh', 'Pharaon', 29.9792, 31.1342, 900, 'Pyramides de Gizeh', '{Q37200}'),
  ('tajmahal', 'Taj Mahal', 27.1751, 78.0421, 400, 'Taj Mahal', '{Q9141}'),
  ('muraille', 'Grande Muraille', 40.3588, 116.0204, 900, 'Grande Muraille', '{Q12501}'),
  ('christ', 'Corcovado', -22.9519, -43.2105, 300, 'Christ Rédempteur', '{Q79961}'),
  ('machupicchu', 'Cité inca', -13.1631, -72.545, 600, 'Machu Picchu', '{Q676203}'),
  ('opera_sydney', 'Opéra de Sydney', -33.8568, 151.2153, 250, 'Opéra de Sydney', '{Q45178}'),
  ('shibuya', 'Shibuya Crossing', 35.6595, 139.7005, 150, 'Shibuya Crossing', '{Q21083961}'),
  ('burj', 'Burj Khalifa', 25.1972, 55.2744, 250, 'Burj Khalifa', '{Q12495}'),
  ('montecarlo', 'Monte-Carlo', 43.7393, 7.4277, 150, 'Casino de Monte-Carlo', '{Q1779905}'),
  ('vendome', 'Place Vendôme', 48.8675, 2.3294, 120, 'Place Vendôme', '{Q643520}'),
  ('montaigne', 'Avenue Montaigne', 48.8663, 2.3047, 200, 'Avenue Montaigne', '{Q735620}'),
  ('croisette', 'La Croisette', 43.5505, 7.023, 400, 'Boulevard de la Croisette', '{Q2455184}'),
  ('burjarab', 'Burj Al Arab', 25.1412, 55.1853, 300, 'Burj Al Arab', '{Q62939}'),
  ('rodeo', 'Rodeo Drive', 34.0696, -118.4053, 300, 'Rodeo Drive', '{Q1156726}'),
  ('montblanc', 'Toit des Alpes', 45.8786, 6.8873, 400, 'Mont Blanc', '{Q583,Q404728}'),  -- et l'Aiguille du Midi, où se valide le lieu mythique
  ('verdon', 'Gorges du Verdon', 43.7496, 6.3285, 3000, 'Gorges du Verdon', '{Q687057}'),
  ('pilat', 'Dune du Pilat', 44.5893, -1.2132, 800, 'Dune du Pilat', '{Q501726}'),
  ('falaises', 'Falaises d''Étretat', 49.7072, 0.2033, 900, 'Falaises d''Étretat', '{Q290936}'),
  ('calanques', 'Calanques', 43.213, 5.456, 1500, 'Calanques de Marseille', '{Q2933615,Q2600427}'),  -- et le parc national des Calanques
  ('gavarnie', 'Cirque de Gavarnie', 42.735, -0.01, 2000, 'Cirque de Gavarnie', '{Q1093112}'),
  ('fournaise', 'Piton de la Fournaise', -21.2444, 55.7089, 2000, 'Piton de la Fournaise', '{Q1049644}'),
  ('bluelagoon', 'Blue Lagoon', 63.8804, -22.4495, 400, 'Blue Lagoon', '{Q886946}'),
  ('geiranger', 'Fjord', 62.1008, 7.2059, 3000, 'Geirangerfjord', '{Q193989}'),
  ('merzouga', 'Sahara', 31.0802, -4.0133, 5000, 'Erg Chebbi', '{Q146219}'),
  ('niagara', 'Niagara', 43.0962, -79.0377, 800, 'Chutes du Niagara', '{Q34221}'),
  ('grandcanyon', 'Grand Canyon', 36.1069, -112.1129, 3000, 'Grand Canyon', '{Q118841}'),
  ('sdf', 'Stade de France', 48.9245, 2.3602, 300, 'Stade de France', '{Q13205}'),
  ('parc', 'Parc des Princes', 48.8414, 2.253, 200, 'Parc des Princes', '{Q193431}'),
  ('rg', 'Terre battue', 48.847, 2.249, 200, 'Stade Roland-Garros', '{Q1613027}'),
  ('velodrome', 'Vélodrome', 43.2698, 5.3959, 250, 'Stade Vélodrome', '{Q202150}'),
  ('bernabeu', 'Santiago Bernabéu', 40.4531, -3.6883, 250, 'Stade Santiago-Bernabéu', '{Q164027}'),
  ('campnou', 'Camp Nou', 41.3809, 2.1228, 250, 'Camp Nou', '{Q159848}'),
  ('wembley', 'Wembley', 51.556, -0.2796, 250, 'Stade de Wembley', '{Q128468}'),
  ('oldtrafford', 'Old Trafford', 53.4631, -2.2913, 250, 'Old Trafford', '{Q83457}'),
  ('lemans', '24 Heures', 47.956, 0.207, 1500, 'Circuit des 24 Heures du Mans', '{Q174090}'),
  ('alpedhuez', '21 virages', 45.092, 6.07, 1500, 'Alpe d''Huez', '{Q214364}'),
  ('tourmalet', 'Tourmalet', 42.9089, 0.1453, 400, 'Col du Tourmalet', '{Q942322}'),
  ('bocuse', 'Halles Bocuse', 45.763, 4.8508, 120, 'Halles de Lyon-Paul Bocuse', '{Q3126137}'),
  ('boqueria', 'La Boqueria', 41.3817, 2.1716, 100, 'Mercat de la Boqueria', '{Q1334899}'),
  ('borough', 'Borough Market', 51.5055, -0.091, 120, 'Borough Market', '{Q894072}'),
  ('tsukiji', 'Tsukiji', 35.6655, 139.7707, 200, 'Marché de Tsukiji', '{Q859471}'),
  ('bonnemere', 'Bonne Mère', 43.284, 5.3713, 250, 'Notre-Dame-de-la-Garde', '{Q975925}'),
  ('vieuxport', 'Vieux-Port', 43.2951, 5.374, 350, 'Vieux-Port de Marseille', '{Q437959}'),
  ('mucem', 'MuCEM', 43.2967, 5.3611, 200, 'MuCEM', '{Q2808698}'),
  ('chateaudif', 'Château d''If', 43.2799, 5.3254, 250, 'Château d''If', '{Q622500}'),
  ('fourviere', 'Colline qui prie', 45.7623, 4.8228, 250, 'Basilique Notre-Dame de Fourvière', '{Q1516}'),
  ('vieuxlyon', 'Traboules', 45.762, 4.8275, 300, 'Vieux Lyon', '{Q8399}'),
  ('teteor', 'Parc de la Tête d''Or', 45.7774, 4.8553, 600, 'Parc de la Tête d''or', '{Q3991}'),
  ('miroir', 'Miroir d''eau', 44.8414, -0.5697, 200, 'Miroir d''eau de Bordeaux', '{Q16664710}'),
  ('citeduvin', 'Cité du Vin', 44.8625, -0.5503, 200, 'Cité du Vin', '{Q16964634}'),
  ('capitolet', 'Place du Capitole', 43.6045, 1.444, 200, 'Capitole de Toulouse', '{Q2351013}'),
  ('citeespace', 'Cité de l''espace', 43.5866, 1.4934, 400, 'Cité de l''espace', '{Q1094325}'),
  ('promenade', 'Promenade des Anglais', 43.695, 7.265, 800, 'Promenade des Anglais', '{Q1849491}'),
  ('collinenice', 'Colline du Château', 43.6952, 7.2808, 300, 'Colline du Château', '{Q2970127,Q2942491}'),  -- et la cathédrale du château, sur la colline
  ('grandplace', 'Grand-Place', 50.637, 3.0635, 200, 'Grand-Place de Lille', '{Q3390627}'),
  ('cathstras', 'Cathédrale de Strasbourg', 48.5818, 7.751, 200, 'Cathédrale Notre-Dame de Strasbourg', '{Q745460}'),
  ('petitefrance', 'Petite France', 48.5806, 7.7397, 300, 'Petite France', '{Q965606}'),
  ('elephant', 'Grand Éléphant', 47.2063, -1.564, 300, 'Les Machines de l''île', '{Q1820547}'),
  ('chateaunantes', 'Château des ducs', 47.216, -1.55, 250, 'Château des ducs de Bretagne', '{Q1289258}'),
  ('cathrouen', 'Cathédrale de Rouen', 49.4402, 1.0949, 200, 'Cathédrale Notre-Dame de Rouen', '{Q476516}'),
  ('groshorloge', 'Gros-Horloge', 49.4407, 1.0904, 150, 'Gros-Horloge', '{Q3116957}'),
  ('comedie', 'Place de la Comédie', 43.6086, 3.88, 250, 'Place de la Comédie', '{Q1065164}'),
  ('papes', 'Palais des Papes', 43.951, 4.8075, 250, 'Palais des papes', '{Q143463}'),
  ('cathreims', 'Cathédrale des sacres', 49.2538, 4.034, 200, 'Cathédrale Notre-Dame de Reims', '{Q206823}'),
  ('pompidou', 'Centre Pompidou', 48.8606, 2.3522, 200, 'Centre Pompidou', '{Q178065}'),
  ('garnier', 'Opéra Garnier', 48.872, 2.3316, 200, 'Palais Garnier', '{Q187840}'),
  ('luxembourg', 'Jardin du Luxembourg', 48.8462, 2.3372, 450, 'Jardin du Luxembourg', '{Q309458}')
on conflict (id) do update set name = excluded.name, qids = excluded.qids;

-- Ce que l'ancienne recherche autour des lieux mythiques avait ajouté, et qui
-- n'est dans la liste d'aucune ville (jamais montré), reste caché
update public.spots set site = null, site_by = 'extra', hidden = true
 where site_by = 'lookup' and rank is null;
drop function if exists private.spots_sites_lookup(integer);

-- Relie chaque lieu mythique à son ou ses incontournables identiques, qui sont cachés.
-- Appelée par spots_finish, après la remise à zéro des anciennes liaisons.
create or replace function private.spots_link_sites()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
begin
  -- 1. Le même élément Wikidata
  update public.spots sp
     set site = st.id, site_by = 'qid', hidden = true
    from private.spot_sites st
   where sp.qid = any (st.qids) and sp.site is null and sp.site_by is null;

  -- 2. Sinon le même nom, à 1 km au plus
  update public.spots sp
     set site = st.id, site_by = 'name', hidden = true
    from private.spot_sites st
   where sp.site is null and sp.site_by is null
     and sp.name_norm in (private.norm(st.name), private.norm(st.title))
     and private.km(sp.lat, sp.lng, st.lat, st.lng) <= 1;

  select count(*) into v_n from public.spots where site is not null;
  return v_n;
end
$$;

revoke all on function private.spots_link_sites() from public, anon, authenticated;
