create table pod.moderation(
 seq bigint generated always as identity primary key,
 actor uuid not null, game uuid not null, action text not null, removed_source text unique, at timestamptz not null default now());
alter table pod.moderation enable row level security;
revoke all on pod.moderation from anon,authenticated,public;
do $$
declare def text:=pg_get_functiondef('public.pod_td_load(uuid,jsonb)'::regprocedure);
fragment text:='if jsonb_array_length(x->''seats'') not between';
begin
 if strpos(def,fragment)=0 then raise exception 'Unexpected loader';end if;
 execute replace(def,fragment,$q$perform pg_advisory_xact_lock(hashtextextended(k,0));
 if exists(select from pod.moderation where removed_source=k) then continue;end if;
 $q$||fragment);
end $$;
create function public.pod_admin_games(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid; op text:=q->>'action'; gid uuid; g pod.games; rev text; item jsonb; winner int;
 term text:=left(trim(coalesce(q->>'term','')),100); start_at int:=greatest(0,(q->>'offset')::int);
begin
 select id into actor_id from pod.people where uid=auth.uid() and id='00000000-0000-0000-0000-000000000000';
 if actor_id is null then raise exception 'Administrator access required' using errcode='42501';end if;
 if op='list' then
 return (select coalesce(jsonb_agg(to_jsonb(z) order by z.t desc,z.id),'[]'::jsonb) from (
 select a.id,a.t,a.w,a.details->>'event' as event,a.details->>'round' as round,a.details->>'table' as table_no,
 a.xmin::text||':'||s.versions as rev,s.seats
 from pod.games a cross join lateral (
 select jsonb_agg(jsonb_build_object('pos',b.pos,'name',b.n,'deck',b.d,'keep',b.m,'guest',b.player is null and b.td_id is null) order by b.pos) seats,
 string_agg(b.xmin::text,',' order by b.pos) versions,bool_or(strpos(lower(b.n),lower(term))>0 or strpos(lower(b.d),lower(term))>0) found
 from pod.seats b where b.game=a.id) s
 where term='' or starts_with(a.id::text,lower(term)) or strpos(lower(a.details->>'event'),lower(term))>0 or s.found
 order by a.t desc,a.id limit 21 offset start_at) z);
 end if;
 gid:=(q->>'id')::uuid;
 select * into strict g from pod.games where id=gid;
 if g.source_key is not null then perform pg_advisory_xact_lock(hashtextextended(g.source_key,0));end if;
 select * into strict g from pod.games where id=gid for update;
 perform 1 from pod.seats where game=gid order by pos for update;
 select a.xmin::text||':'||(select string_agg(b.xmin::text,',' order by b.pos) from pod.seats b where b.game=gid) into rev from pod.games a where a.id=gid;
 if rev is null or rev is distinct from q->>'rev' then raise exception 'Pod changed. Refresh and try again.';end if;
 if op='delete' and q->>'confirm'=gid::text then
  insert into pod.moderation(actor,game,action,removed_source) values(actor_id,gid,op,g.source_key);
  delete from pod.games where id=gid;
 elsif op='edit' then
  winner:=(q->>'winner')::int;
  if winner is null or (winner<>-1 and not exists(select from pod.seats where game=gid and pos=winner)) then raise exception 'Invalid winner';end if;
  if jsonb_array_length(q->'seats') is distinct from (select count(*)::int from pod.seats where game=gid)
  or (select count(distinct (j->>'pos')::int) from jsonb_array_elements(q->'seats') j)<>jsonb_array_length(q->'seats') then raise exception 'Invalid seats';end if;
  for item in select value from jsonb_array_elements(q->'seats') loop
   if item->>'deck' is null or length(item->>'deck')>180 or (item->>'keep')::int not between 0 and 8 then raise exception 'Invalid seat data';end if;
   update pod.seats set d=trim(item->>'deck'),m=(item->>'keep')::int,
    n=case when player is null and td_id is null then coalesce(nullif(left(trim(item->>'name'),40),''),n) else n end
    where game=gid and pos=(item->>'pos')::int;
   if not found then raise exception 'Seat unavailable';end if;
  end loop;
  update pod.games set w=winner where id=gid;
  insert into pod.moderation(actor,game,action) values(actor_id,gid,op);
 else raise exception 'Invalid operation';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.pod_admin_games(jsonb) from anon,public;
grant execute on function public.pod_admin_games(jsonb) to authenticated;
