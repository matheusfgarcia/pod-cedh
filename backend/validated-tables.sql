-- Apply before deploying the Table client. Preserve unrelated pod_api changes.
do $migration$
declare
 def text:=pg_get_functiondef('public.pod_api(jsonb)'::regprocedure);
 old_guard text:=$old$jsonb_array_length(payload->'p') is distinct from 4 or payload->>'w' is null$old$;
 new_guard text:=$new$coalesce(jsonb_array_length(payload->'p'),0) not in (3,4) or payload->>'w' is null or (payload->>'w')::int not between -1 and jsonb_array_length(payload->'p')-1$new$;
begin
 if strpos(def,new_guard)>0 then return;end if;
 if strpos(def,old_guard)=0 then raise exception 'Unexpected pod_api save validation';end if;
 execute replace(def,old_guard,new_guard);
end $migration$;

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

create or replace function public.pod_live(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; a text:=q->>'action'; k uuid:=(q->>'ticket')::uuid; r pod.rooms; b int;
begin
select id into strict u from pod.people where uid=auth.uid();
if a='info' then
return jsonb_build_object('rooms',coalesce((select jsonb_agg(jsonb_build_object('ticket',ticket,'state',state,'game',gid,'votes',votes)) from pod.rooms where members@>array[u] and (state in ('open','playing') and expires>now() or state='finished' and gid is not null)),'[]'));
elsif a='create' then
perform 1 from pod.people where id=u for update;
if (select count(*) from pod.rooms where host=u and state in ('open','playing') and expires>now())>=4 then raise exception 'Close an active table first';end if;
insert into pod.rooms(host,members) values(u,array[u]) returning ticket into k;
end if;
select * into strict r from pod.rooms where ticket=k for update;
if r.state='cancelled' or (r.state<>'finished' and clock_timestamp()>=r.expires) then raise exception 'Table closed or expired';end if;
if a='join' and not u=any(r.members) then
if r.state<>'open' or cardinality(r.members)>=4 then raise exception 'Table full or locked';end if;
r.members:=array_append(r.members,u);
elsif a='join' then a:='read';
end if;
if not u=any(r.members) then raise exception 'Not seated';end if;
if a in ('join','create','pick') and r.state='open' then perform pod.seat_live(k,u,q);
elsif a='leave' and u<>r.host and r.state='open' then
r.members:=array_remove(r.members,u);delete from pod.chairs where ticket=k and pid=u;
elsif a='remove' and r.host=u and r.state='open' then
if q->>'player' is null or (q->>'player')::uuid=u or not ((q->>'player')::uuid=any(r.members)) then raise exception 'Select another seated player';end if;
r.members:=array_remove(r.members,(q->>'player')::uuid);
delete from pod.chairs where ticket=k and pid=(q->>'player')::uuid;
elsif a='cancel' and u=r.host and r.state in ('open','playing') then r.state:='cancelled';
elsif a in ('rotate','undo') and u=r.host and r.state='open' then
b:=case when a='rotate' then 1 else cardinality(r.members)-1 end;
r.members:=r.members[b+1:]||r.members[:b];
elsif a='begin' and u=r.host and r.state='open' then
if q?'order' and to_jsonb(r.members) is distinct from q->'order' then raise exception 'Seats changed. Refresh the table.';end if;
if cardinality(r.members) not in (3,4) or (select count(*) from pod.chairs where ticket=k and pid=any(r.members) and nullif(cmd,'') is not null)<>cardinality(r.members) then raise exception 'Three or four players must choose decks';end if;
r.state:='playing';r.started:=now();r.expires:=now()+interval '12 hours';
elsif a='finish' and u=r.host and r.state in ('playing','finished') then
if r.state='playing' then
if (q->>'winner')::int >= cardinality(r.members) then raise exception 'Check winner';end if;
r.gid:=pod.finish(r,q);
update pod.games set details=details||jsonb_strip_nulls(jsonb_build_object(
 'turn',left(q->>'turn',3),'reason',left(q->>'reason',60),'notes',left(q->>'notes',500))) where id=r.gid;
update pod.seats set m=(q->>'keep')::int where game=r.gid and player=u and (q->>'keep')::int between 0 and 8;
if q?'meta' then
 update pod.journal set meta=jsonb_build_object('session',left(q#>>'{meta,session}',80),'minutes',left(q#>>'{meta,minutes}',10),'notes',left(q#>>'{meta,notes}',500)) where gid=r.gid and pid=u;
end if;
r.state:='finished';
else a:='read';end if;
elsif a in ('confirm','dispute') and r.state='finished' and r.gid is not null then
if r.votes->>u::text=a then a:='read';else r.votes:=r.votes||jsonb_build_object(u::text,a);end if;
elsif a is distinct from 'read' then raise exception 'Action unavailable';end if;
if a<>'read' then
update pod.rooms set members=r.members,state=r.state,gid=r.gid,votes=r.votes,started=r.started,expires=r.expires where ticket=k;
insert into pod.actions(ticket,pid,action) values(k,u,a);
end if;
if a='leave' then return '{}';end if;
return jsonb_build_object('ticket',k,'host',r.host,'state',r.state,'game',r.gid,'started',r.started,'votes',r.votes,'expires',r.expires,'players',(select jsonb_agg(jsonb_build_object('id',y.id,'n',y.n,'d',x.cmd) order by array_position(r.members,y.id)) from pod.people y left join pod.chairs x on x.pid=y.id and x.ticket=k where y.id=any(r.members)));
end $$;
revoke all on function public.pod_live(jsonb) from public,anon;
grant execute on function public.pod_live(jsonb) to authenticated;
