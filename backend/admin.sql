create or replace function public.pod_admin(q jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=coalesce(q->>'action','overview'); target uuid;
begin
 if not exists(select from pod.people where uid=auth.uid() and id='00000000-0000-0000-0000-000000000000') then
  raise exception 'Administrator access required' using errcode='42501';
 end if;
 if op='rescan' then
  target:=(q->>'pid')::uuid;
  update pod.td_backfill set started=now(),until_s=floor(extract(epoch from now()))::bigint,finished=null,due=now(),ticket=null,lease=null,issue=null,failures=0,games=0,skipped=0,batches=0
  where pid=target and finished is not null and finished=(q->>'finished')::timestamptz;
  if not found then raise exception 'Refresh the import status first';end if;
 elsif op='decline' then
  delete from pod.topdeck where pid=(q->>'pid')::uuid and tid is null and handle=q->>'handle' and xmin::text=q->>'requested';
  if not found then raise exception 'Request already changed';end if;
 elsif op='access' then return 'true'::jsonb;
 elsif op<>'overview' then raise exception 'Unknown operation';end if;
 return jsonb_build_object(
 'players',(select count(*) from pod.people),
 'active',(select count(distinct s.player) from pod.games g join pod.seats s on s.game=g.id where g.t>=extract(epoch from now()-interval '30 days')*1000),
 'decks',(select count(*) from pod.decks),
 'games',(select count(*) from pod.games),
 'events',(select count(distinct details->>'topdeck') from pod.games),
 'draws',(select count(*) from pod.games where w=-1),
 'imported',(select count(*) from pod.games where details->>'topdeck' is not null),
 'unknown',(select count(*) from pod.seats where coalesce(trim(d),'')=''),
 'guests',(select count(*) from pod.seats where player is null),
 'activity',(select jsonb_agg(jsonb_build_object('month',to_char(m,'Mon YY'),'games',n,'td',nt) order by m) from (
 select m,count(g.id) n,count(g.details->>'topdeck') nt from generate_series(date_trunc('month',now())-interval '5 months',date_trunc('month',now()),interval '1 month') m left join pod.games g on g.t>=extract(epoch from m)*1000 and g.t<extract(epoch from m+interval '1 month')*1000 group by m) chart),
 'links',coalesce((select jsonb_agg(jsonb_build_object('pid',p.id,'name',p.n,'handle',t.handle,'requested',t.xmin::text,'pending',t.tid is null,'until',b.until_s,'finished',b.finished,'issue',b.issue,'due',b.due,'skipped',b.skipped,'games',b.games) order by t.tid is not null,p.n) from pod.topdeck t join pod.people p on p.id=t.pid left join pod.td_backfill b on b.pid=t.pid),'[]'::jsonb));
end $$;
revoke all on function public.pod_admin(jsonb) from public,anon;
grant execute on function public.pod_admin(jsonb) to authenticated;
