-- psql -X -v ON_ERROR_STOP=1 -f backend/test-stat-profiles.sql
-- Empty disposable PostgreSQL database only. Never run on a hosted project.
begin;
create schema pod;
create schema auth;
create role anon;
create role authenticated;
create role service_role;
create function auth.uid() returns uuid language sql as
 $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table pod.people(id uuid primary key,uid uuid,n text);
create table pod.topdeck(pid uuid primary key,tid text unique,handle text);
create table pod.games(id int primary key,w int,t bigint,details jsonb);
create table pod.seats(game int,pos int,td_id text,player uuid,n text,d text,invite text,expires timestamptz);
\ir verify.sql
\ir stat-profiles.sql
insert into pod.people values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','Owner');
insert into pod.games values (1,0,100,'{"topdeck":"A"}'),(2,-1,200,'{"topdeck":"B"}'),(3,0,300,'{}');
insert into pod.seats(game,pos,td_id,n,d) values
 (1,0,'testA','Old','A'),(2,0,'testA','Same','B'),(1,1,'testB','Same','A'),
 (1,2,null,'Guest','A'),(3,0,'local','Local','A');
do $$
declare q jsonb:=jsonb_build_object('id','td-'||md5('testA')); p jsonb; owner_id uuid;
begin
 begin
  perform public.pod_stat_profiles();
  raise exception 'Allowed non-member';
 exception when insufficient_privilege then null;
 end;
 perform set_config('test.uid','00000000-0000-4000-8000-000000000002',true);
 assert jsonb_array_length(public.pod_stat_profiles('{"term":"same"}'))=2;
 p:=public.pod_stat_profiles(q);
 assert p @> '{"total":2,"wins":1,"draws":1,"name":"Same"}' and not (p ? 'td_id');
 assert jsonb_array_length(p->'decks')=2;
 assert (select count(*) from pod.people)=1;
 owner_id:=public.pod_verify_td(auth.uid(),'testA','verified');
 assert public.pod_stat_profiles(q)->>'linked'=owner_id::text;
 assert jsonb_array_length(public.pod_stat_profiles())=0;
 assert jsonb_array_length(public.pod_stat_profiles('{"term":"same"}'))=1;
 assert (select count(*) from pod.seats where player=owner_id)=2;
 assert (select player is null from pod.seats where td_id='testB');
end $$;
rollback;
