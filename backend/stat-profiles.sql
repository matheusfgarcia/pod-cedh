-- Computed from existing seats. No inserts into people, auth or backfill.
create or replace function public.pod_stat_profiles(q jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 target text:=q->>'id';
 term text:=lower(left(trim(coalesce(q->>'term','')),80));
 skip_rows int:=greatest(0,coalesce((q->>'offset')::int,0));
 result jsonb;
begin
 if not exists(select from pod.people where uid=auth.uid()) then
  raise exception 'Membership required' using errcode='42501';
 end if;
 if target is null and term='' then
  if q->>'admin' is distinct from 'true' then return '[]'::jsonb; end if;
  perform public.pod_admin('{"action":"access"}'::jsonb);
 end if;
 if target is not null and target !~ '^td-[a-f0-9]{32}$' then
  raise exception 'Invalid profile';
 end if;
 -- Only a verified link can redirect an old URL. Never use a display name.
 if target is not null then
  select jsonb_build_object('linked',pid) into result from pod.topdeck
   where tid is not null and 'td-'||md5(tid)=target;
  if found then return result; end if;
 end if;
 with imported as (
  select s.td_id,s.n,s.d,s.pos,s.player,g.w,g.t,g.id
  from pod.seats s join pod.games g on g.id=s.game
  where coalesce(g.details->>'topdeck','')<>''
   and s.td_id ~ '^[A-Za-z0-9_-]{4,120}$'
   and (target is null or 'td-'||md5(s.td_id)=target)
   and not exists(select from pod.topdeck l where l.tid=s.td_id)
 ), profiles as (
  select td_id,'td-'||md5(td_id) as id,
   coalesce((array_agg(nullif(trim(n),'') order by t desc,id desc)
    filter(where nullif(trim(n),'') is not null))[1],'Player') as name,
   count(*) as total,count(*) filter(where w=pos) as wins,
   count(*) filter(where w=-1) as draws
  from imported group by td_id having bool_and(player is null)
 ), page_rows as (
  select * from profiles where target is not null or strpos(lower(name),term)>0
  order by lower(name),id limit 21 offset case when target is null then skip_rows else 0 end
 )
 select case when target is null then
  coalesce((select jsonb_agg(to_jsonb(p)-'td_id' order by lower(name),id) from page_rows p),'[]'::jsonb)
 else (select (to_jsonb(p)-'td_id')||jsonb_build_object('decks',(
  select jsonb_agg(to_jsonb(d) order by d.total desc,d.commander) from (
   select coalesce(nullif(trim(i.d),''),'Unknown') commander,count(*) total,
    count(*) filter(where i.w=i.pos) wins,count(*) filter(where i.w=-1) draws
   from imported i where i.td_id=p.td_id group by 1
  ) d)) from page_rows p) end into result;
 return result;
end $$;
revoke all on function public.pod_stat_profiles(jsonb) from public,anon;
grant execute on function public.pod_stat_profiles(jsonb) to authenticated;
