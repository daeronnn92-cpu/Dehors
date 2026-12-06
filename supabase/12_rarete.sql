-- =====================================================================
--  Dehors : la rareté des hauts faits (« 12 % des joueurs l'ont »)
-- =====================================================================
--  - L'app demande, pour quelques hauts faits (60 au plus), combien de
--    joueurs les ont débloqués, et combien de joueurs ont au moins un
--    haut fait (le total qui sert à faire le pourcentage).
--  - On ne renvoie que des nombres : jamais qui a quoi.
--  - Compté à la demande dans les progressions (public.progress). C'est
--    instantané tant qu'il y a peu de joueurs ; au-delà de quelques
--    milliers, garder les comptes dans une table refaite par pg_cron.
-- =====================================================================

create or replace function public.ach_rarity(p_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ids as (
    select distinct t.id
    from unnest(coalesce(p_ids, '{}'::text[])) with ordinality as t(id, o)
    where t.o <= 60 and t.id is not null and char_length(t.id) between 1 and 80
  ),
  u as materialized (
    select g.state->'unlocked' as un
    from public.progress g
    where jsonb_typeof(g.state->'unlocked') = 'object' and g.state->'unlocked' <> '{}'::jsonb
  )
  select jsonb_build_object(
    'total', (select count(*) from u),
    'n', coalesce((select jsonb_object_agg(ids.id, (select count(*) from u where u.un ? ids.id)) from ids), '{}'::jsonb)
  )
$$;

revoke all on function public.ach_rarity(text[]) from public;
grant execute on function public.ach_rarity(text[]) to anon, authenticated;
