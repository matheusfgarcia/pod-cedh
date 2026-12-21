create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table pod.td_backfill(
 pid uuid primary key references pod.topdeck(pid) on delete cascade,
 started timestamptz default now(), until_s bigint default floor(extract(epoch from now()))::bigint,
 finished timestamptz, due timestamptz default now(), ticket uuid, lease uuid, issue text, failures int default 0,
 games int default 0, skipped int default 0, batches int default 0);
alter table pod.td_backfill enable row level security;
create function pod.td_begin() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.tid is not distinct from old.tid then return new; end if;
 delete from pod.td_backfill where pid=new.pid;
 if new.tid is not null then insert into pod.td_backfill(pid) values(new.pid); end if;
 return new;
end $$;
create trigger td_first_sync after insert or update of tid on pod.topdeck for each row execute function pod.td_begin();
insert into pod.td_backfill(pid) select pid from pod.topdeck where tid is not null;
create function pod.td_tick() returns void language plpgsql security definer set search_path='' as $$
declare k uuid:=gen_random_uuid(); c bigint;
begin
 if not pg_try_advisory_xact_lock(75102836) then return;end if;
 if exists(select from pod.td_backfill where finished is null and due>now() and (ticket is not null or lease is not null)) then return;end if;
 select until_s into c from pod.td_backfill where finished is null and due<=now() order by due limit 1;
 if c is null then return;end if;
 update pod.td_backfill set ticket=k,lease=null,due=now()+interval '150 seconds' where finished is null and until_s=c and due<=now();
 perform net.http_post(url:='https://example-project.supabase.co/functions/v1/pod-history',body:=jsonb_build_object('ticket',k),timeout_milliseconds:=115000);
end $$;
create function public.pod_history_claim(k uuid) returns jsonb language sql security definer set search_path='' as $$
with j as (update pod.td_backfill set lease=gen_random_uuid(),ticket=null where ticket=k and due>now() and finished is null returning pid,lease,until_s)
select jsonb_agg(jsonb_build_object('pid',j.pid,'lease',j.lease,'stop',j.until_s,'tid',t.tid)) from j join pod.topdeck t on t.pid=j.pid
$$;
create function public.pod_history_step(k uuid,edge_s bigint,matched int,ignored int,problem text,delay_s int,release_job boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update pod.td_backfill set until_s=coalesce(edge_s,until_s),games=games+matched,skipped=skipped+ignored,batches=batches+(edge_s is not null)::int,
 finished=case when edge_s=1546300800 then now() end,
 issue=problem,failures=case when problem is null then 0 else failures+1 end,
 due=now()+make_interval(secs=>case when problem is not null then greatest(delay_s,least(3600,30*(1<<least(7,failures)))) when release_job then 0 else 150 end),
 lease=case when release_job then null else lease end
 where lease=k and finished is null and (edge_s is null or edge_s between 1546300800 and until_s-1);
 return found;
end $$;
create function public.pod_history_status() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('started',b.started,'until',b.until_s,'finished',b.finished,'games',b.games,'skipped',b.skipped,'retry',b.issue is not null)
from pod.td_backfill b join pod.people p on p.id=b.pid where p.uid=auth.uid()
$$;
revoke all on function pod.td_tick(),pod.td_begin(),public.pod_history_claim(uuid),public.pod_history_step(uuid,bigint,int,int,text,int,boolean),public.pod_history_status() from public,anon,authenticated;
grant execute on function public.pod_history_claim(uuid),public.pod_history_step(uuid,bigint,int,int,text,int,boolean) to service_role;
grant execute on function public.pod_history_status() to authenticated;
