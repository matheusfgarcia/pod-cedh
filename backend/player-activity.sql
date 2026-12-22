-- Apply once after stat-profiles.sql in an isolated database first.
begin;
create table pod.profile_follows(
 viewer uuid references pod.people(id) on delete cascade, profile text not null,
 primary key(viewer,profile), check(profile<>viewer::text));
create index profile_follow_total on pod.profile_follows(profile);
create table pod.profile_visits(
 viewer uuid references pod.people(id) on delete cascade, profile text not null,
 day_utc date not null, primary key(profile,viewer,day_utc), check(profile<>viewer::text));
create table pod.inbox(
 id uuid primary key default gen_random_uuid(), recipient uuid not null references pod.people(id) on delete cascade,
 actor uuid references pod.people(id) on delete set null, game uuid references pod.games(id) on delete cascade,
 kind text not null check(kind in ('game','follow')), created timestamptz not null default now(),
 unique(recipient,game));
create unique index inbox_follow on pod.inbox(recipient,actor) where kind='follow';
create index inbox_recency on pod.inbox(recipient,created desc);
create table pod.declined_seats(
 pid uuid references pod.people(id) on delete cascade, game uuid not null, source_key text,
 primary key(pid,game));
create index declined_source on pod.declined_seats(pid,source_key);
alter table pod.profile_follows enable row level security;
alter table pod.profile_visits enable row level security;
alter table pod.inbox enable row level security;
alter table pod.declined_seats enable row level security;
revoke all on pod.profile_follows,pod.profile_visits,pod.inbox,pod.declined_seats from public,anon,authenticated;

-- A profile without a login retains followers and visit counts upon verification.
create function pod.transfer_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare src text:='td-'||md5(new.tid);
begin
 if new.tid is null then return new; end if;
 perform pg_advisory_xact_lock(hashtext(src));
 insert into pod.profile_follows(viewer,profile)
 select viewer,new.pid::text from pod.profile_follows where profile=src and viewer<>new.pid on conflict do nothing;
 insert into pod.profile_visits(viewer,profile,day_utc)
 select viewer,new.pid::text,day_utc from pod.profile_visits where profile=src and viewer<>new.pid on conflict do nothing;
 delete from pod.profile_follows where profile=src;
 delete from pod.profile_visits where profile=src;
 return new;
end $$;
create trigger profile_link_activity after insert or update of tid on pod.topdeck
 for each row execute function pod.transfer_activity();

create function pod.activity_source(d jsonb) returns text language sql immutable set search_path='' as $$
 select case when nullif(d->>'topdeck','') is not null and d->>'round' is not null and d->>'table' is not null
 then jsonb_build_array(d->>'topdeck',d->>'round',d->>'table')::text end
$$;
create function pod.guard_decline() returns trigger language plpgsql security definer set search_path='' as $$
declare person uuid:=new.player;
begin
 if person is null and new.td_id is not null then
  select pid into person from pod.topdeck where tid=new.td_id;
 end if;
 if person is not null and exists(
  select from pod.declined_seats r join pod.games g on g.id=new.game
  where r.pid=person and (r.game=new.game or r.source_key=pod.activity_source(g.details::jsonb))
 ) then
  new.player:=null; new.td_id:=null; new.invite:=null; new.expires:=null;
 end if;
 return new;
end $$;
create trigger guard_decline before insert or update of player,td_id on pod.seats
 for each row execute function pod.guard_decline();

create function pod.seat_activity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.player is not distinct from new.player and old.game=new.game then return new; end if;
 if tg_op<>'INSERT' then
  delete from pod.inbox where recipient=old.player and game=old.game;
 end if;
 if tg_op='DELETE' then return old; end if;
 if new.player is not null then
  insert into pod.inbox(recipient,actor,game,kind)
  select new.player,g.creator,g.id,'game' from pod.games g
  where g.id=new.game and g.creator is distinct from new.player
   and not exists(select from pod.people where id=new.player and uid=auth.uid())
  on conflict do nothing;
 end if;
 return new;
end $$;
create trigger new_game_activity after insert or update of player,game or delete on pod.seats
 for each row execute function pod.seat_activity();
revoke all on function pod.transfer_activity(),pod.activity_source(jsonb),pod.guard_decline(),pod.seat_activity() from public,anon,authenticated;

create function public.pod_activity(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid; dest uuid; k text:=q->>'profile'; op text:=q->>'action'; gid uuid; seat_game pod.games%rowtype;
begin
 select id into strict u from pod.people where uid=auth.uid();
 if op in ('view','follow','unfollow') then
  if k ~ '^td-[a-f0-9]{32}$' then
   perform pg_advisory_xact_lock(hashtext(k));
   select pid into dest from pod.topdeck where 'td-'||md5(tid)=k;
   if dest is not null then k:=dest::text;
   elsif public.pod_stat_profiles(jsonb_build_object('id',k)) is null then raise exception 'Profile unavailable';
   end if;
  else
   select id into strict dest from pod.people where id=k::uuid;
   k:=dest::text;
  end if;
  if op='view' and dest is distinct from u then
   insert into pod.profile_visits values(u,k,(now() at time zone 'UTC')::date) on conflict do nothing;
  elsif op='follow' and dest is distinct from u then
   insert into pod.profile_follows values(u,k) on conflict do nothing;
   if found and dest is not null then
    insert into pod.inbox(recipient,actor,kind) values(dest,u,'follow') on conflict do nothing;
   end if;
  elsif op='unfollow' then
   delete from pod.profile_follows where viewer=u and profile=k;
   delete from pod.inbox where recipient=dest and actor=u and kind='follow';
  end if;
  return jsonb_build_object('following',exists(select from pod.profile_follows where viewer=u and profile=k),
   'followers',(select count(*) from pod.profile_follows where profile=k),
   'visits',(select count(*) from pod.profile_visits where profile=k));
 elsif op='decline' then
  gid:=(q->>'game')::uuid;
  select * into strict seat_game from pod.games where id=gid for update;
  if seat_game.creator=u then raise exception 'Cannot decline your own game'; end if;
  perform 1 from pod.seats where game=gid and player=u for update;
  if not found then raise exception 'Seat no longer assigned'; end if;
  insert into pod.declined_seats values(u,gid,pod.activity_source(seat_game.details::jsonb)) on conflict do nothing;
  update pod.seats set player=null,td_id=null,invite=null,expires=null,
   n=coalesce(nullif(n,''),(select n from pod.people where id=u)) where game=gid and player=u;
  return jsonb_build_object('removed',true);
 elsif op='read' then
  delete from pod.inbox where recipient=u and id in (select value::uuid from jsonb_array_elements_text(q->'ids') limit 30);
 elsif op is null or op not in ('inbox','count') then raise exception 'Unknown operation';
 end if;
 return jsonb_build_object('count',(select count(*) from pod.inbox where recipient=u),
  'items',case when op<>'count' then coalesce((select jsonb_agg(to_jsonb(x) order by x.created desc,x.id) from (
   select i.id,i.kind,i.actor,p.n as name,i.game,i.created,g.t,g.details->>'event' as event,s.d as deck
   from pod.inbox i left join pod.people p on p.id=i.actor left join pod.games g on g.id=i.game
   left join pod.seats s on s.game=i.game and s.player=u
   where i.recipient=u order by i.created desc,i.id limit 30
  ) x),'[]'::jsonb) end);
end $$;
revoke all on function public.pod_activity(jsonb) from public,anon;
grant execute on function public.pod_activity(jsonb) to authenticated;
commit;
