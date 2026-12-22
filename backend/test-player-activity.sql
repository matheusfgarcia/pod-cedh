-- Only for a fresh disposable local cluster. Run psql -X -v ON_ERROR_STOP=1 -f backend/test-player-activity.sql
-- No application data. Stop immediately if these schemas already exist.
create schema pod;
create schema auth;
create role anon;
create role authenticated;
create role service_role;
create function auth.uid() returns uuid language sql as
 $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table pod.people(id uuid primary key,uid uuid,n text);
create table pod.topdeck(pid uuid primary key,tid text unique,handle text);
create table pod.games(id uuid primary key,creator uuid,w int,t bigint,details jsonb);
create table pod.seats(game uuid,pos int,td_id text,player uuid,n text,d text,invite text,expires timestamptz,primary key(game,pos));
\ir verify.sql
\ir stat-profiles.sql
\ir player-activity.sql
begin;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); h uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 source jsonb:='{"topdeck":"T1","round":"2","table":"1"}';
 p jsonb:=jsonb_build_object('profile',b); unclaimed jsonb:=jsonb_build_object('profile','td-'||md5('Pilot1'));
 alert_id uuid; r jsonb;
begin
 insert into pod.people values(a,a,'Ana'),(b,b,'Ben'),(c,c,'Cy');
 perform set_config('test.uid',a::text,true);
 insert into pod.games values(g,a,1,100,source),(h,a,1,100,source),(other,a,0,110,'{}');
 insert into pod.seats(game,pos,player,n,d,td_id) values(g,0,a,'Ana','X',null),(g,1,null,'Ben','Y','Pilot1'),(g,2,c,'Cy','Z',null);
 assert public.pod_activity('{"action":"count"}')->>'count'='0';
 perform public.pod_activity(unclaimed||'{"action":"follow"}'::jsonb);
 perform public.pod_activity(unclaimed||'{"action":"view"}'::jsonb);
 perform public.pod_verify_td(b,'Pilot1','Ben');
 assert public.pod_activity(p||'{"action":"view"}'::jsonb) @> '{"visits":1,"followers":1,"following":true}';
 perform public.pod_activity(p||'{"action":"unfollow"}'::jsonb);
 perform public.pod_activity(p||'{"action":"follow"}'::jsonb);
 perform public.pod_activity(p||'{"action":"follow"}'::jsonb);
 select id into strict alert_id from pod.inbox where recipient=b and kind='follow';
 perform public.pod_activity(jsonb_build_object('action','read','ids',jsonb_build_array(alert_id)));
 assert exists(select from pod.inbox where id=alert_id);
 perform set_config('test.uid',b::text,true);
 assert public.pod_activity(p||'{"action":"view"}'::jsonb) @> '{"visits":1,"followers":1,"following":false}';
 assert public.pod_activity('{"action":"inbox"}')->>'count'='2';
 perform public.pod_activity(jsonb_build_object('action','read','ids',jsonb_build_array(alert_id)));
 assert public.pod_activity('{"action":"count"}')->>'count'='1';
 begin
  perform public.pod_activity(jsonb_build_object('action','decline','game',other));
  raise exception 'Should reject nonparticipant';
 exception when raise_exception then
  if sqlerrm<>'Seat no longer assigned' then raise; end if;
 end;
 perform public.pod_activity(jsonb_build_object('action','decline','game',g));
 assert public.pod_activity('{"action":"count"}')->>'count'='0';
 assert (select n='Ben' and d='Y' and player is null and td_id is null from pod.seats where game=g and pos=1);
 assert (select w=1 from pod.games where id=g);
 assert (select count(*)=2 from pod.seats where game=g and player in (a,c));
 update pod.seats set player=b,td_id='Pilot1' where game=g and pos=1;
 insert into pod.seats(game,pos,player,n,td_id) values(h,1,b,'Ben','Pilot1');
 assert not exists(select from pod.seats where player=b or td_id='Pilot1');
 assert (select count(*)=1 from pod.inbox where recipient=c);
end $$;
rollback;
