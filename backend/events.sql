create table pod.event_results(pid uuid references pod.people on delete cascade,tid text,participants int,points numeric,final_rank int,primary key(pid,tid));
alter table pod.event_results enable row level security;
create function public.pod_event_results() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_object_agg(r.tid,to_jsonb(r)-'pid'-'tid'),'{}') from pod.event_results r join pod.people p on p.id=r.pid where p.uid=auth.uid()
$$;
create function public.pod_set_events(owner_id uuid,results jsonb) returns void language sql security definer set search_path='' as $$
insert into pod.event_results select owner_id,z.tid,z.participants,z.points,z.final_rank from jsonb_to_recordset(results) z(tid text,participants int,points numeric,final_rank int)
where exists(select from pod.games g join pod.seats s on s.game=g.id where s.player=owner_id and g.details->>'topdeck'=z.tid)
on conflict(pid,tid) do update set participants=coalesce(excluded.participants,pod.event_results.participants),points=coalesce(excluded.points,pod.event_results.points),final_rank=coalesce(excluded.final_rank,pod.event_results.final_rank)
$$;
revoke all on function public.pod_set_events(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.pod_set_events(uuid,jsonb) to service_role;
revoke all on function public.pod_event_results() from public,anon;
grant execute on function public.pod_event_results() to authenticated;
