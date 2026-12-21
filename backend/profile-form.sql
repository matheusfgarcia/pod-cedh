create function public.pod_profile_form(q jsonb) returns jsonb language sql stable security definer set search_path='' as $$
with results as (
 select g.id,g.t,case when g.w=-1 then 'D' when s.pos=g.w then 'W' else 'L' end outcome,
 case when g.details->>'round'='Finals' then 10001 when g.details->>'round' ~ '^Top [0-9]{1,4}$' then 10000-substr(g.details->>'round',5)::int when g.details->>'round' ~ '^[0-9]{1,4}$' then (g.details->>'round')::int else 0 end r
 from pod.seats s join pod.games g on s.game=g.id where s.player=(q->>'id')::uuid and exists(select from pod.people p where p.uid=auth.uid())
 and (not (q?'decks') or q->'decks' ? coalesce(s.d,''))
), ranked as (
 select *,row_number() over w as num,count(*) filter(where outcome<>'W') over w as island from results window w as (order by t desc,r desc,id)
), runs as (select island,count(*) n from ranked where outcome='W' group by island)
select jsonb_build_object('last',max(t),'recent',jsonb_agg(outcome order by num) filter(where num<=10),'current',coalesce((select n from runs where island=0),0),'best',coalesce((select max(n) from runs),0)) from ranked
$$;
revoke all on function public.pod_profile_form(jsonb) from public,anon;
grant execute on function public.pod_profile_form(jsonb) to authenticated;
