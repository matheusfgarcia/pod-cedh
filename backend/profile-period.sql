create or replace function public.pod_profile_period(q jsonb) returns jsonb language sql stable security definer set search_path='' as $$
with played as (
select s.d commander,s.pos,g.w,g.t,coalesce(g.details->>'topdeck','')<>'' tournament
from pod.seats s join pod.games g on s.game=g.id
where s.player=(q->>'id')::uuid and exists(select from pod.people where uid=auth.uid())
), summary as (
select commander,pos,tournament,count(*) total,count(*) filter(where w=pos) wins,count(*) filter(where w=-1) draws from played
where (q->>'since' is null or t>=(q->>'since')::bigint) and (q->>'until' is null or t<(q->>'until')::bigint)
group by commander,pos,tournament
)
select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(s)) from summary s),'[]'::jsonb),
'years',coalesce((select jsonb_agg(distinct extract(year from timezone(coalesce(q->>'zone','UTC'),to_timestamp(t/1000.0)))::int) from played),'[]'::jsonb))
$$;
revoke all on function public.pod_profile_period(jsonb) from public,anon;
grant execute on function public.pod_profile_period(jsonb) to authenticated;
create or replace function public.pod_profile_form(q jsonb) returns jsonb language sql stable security definer set search_path='' as $$
with results as (
 select g.id,g.t,case when g.w=-1 then 'D' when s.pos=g.w then 'W' else 'L' end outcome,
 case when g.details->>'round'='Finals' then 10001 when g.details->>'round' ~ '^Top [0-9]{1,4}$' then 10000-substr(g.details->>'round',5)::int when g.details->>'round' ~ '^[0-9]{1,4}$' then (g.details->>'round')::int else 0 end r
 from pod.seats s join pod.games g on s.game=g.id where s.player=(q->>'id')::uuid and exists(select from pod.people p where p.uid=auth.uid())
 and (q->>'since' is null or g.t>=(q->>'since')::bigint) and (q->>'until' is null or g.t<(q->>'until')::bigint)
 and (not (q?'decks') or q->'decks' ? coalesce(s.d,''))
), ranked as (
 select *,row_number() over w as num,count(*) filter(where outcome<>'W') over w as island from results window w as (order by t desc,r desc,id)
), runs as (select island,count(*) n from ranked where outcome='W' group by island)
select jsonb_build_object('last',max(t),'recent',jsonb_agg(outcome order by num) filter(where num<=10),'current',coalesce((select n from runs where island=0),0),'best',coalesce((select max(n) from runs),0)) from ranked
$$;
