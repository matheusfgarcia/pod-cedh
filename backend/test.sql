begin;
do $$
declare z uuid; t uuid; arr uuid[]; x jsonb; h uuid; i int;
begin
for i in 1..5 loop
insert into auth.users(id) values(gen_random_uuid()) returning id into z;
insert into pod.people(n,uid,slug) values(left(gen_random_uuid()::text,20),z,left(z::text,20));
if i=1 then h:=z;end if;
perform set_config('request.jwt.claim.sub',z::text,true);
if i=5 then begin perform public.pod_live(jsonb_build_object('action','join','ticket',t));raise exception 'Fifth admitted';exception when others then assert sqlerrm='Table full or locked';end;exit;end if;
x:=public.pod_live(jsonb_build_object('action',case when i=1 then 'create' else 'join' end,'ticket',t));
t:=(x->>'ticket')::uuid;
perform public.pod_live(jsonb_build_object('action','pick','cmd','Test','ticket',t));
end loop;
perform set_config('request.jwt.claim.sub',h::text,true);
perform public.pod_live(jsonb_build_object('action','rotate','ticket',t));
perform public.pod_live(jsonb_build_object('action','undo','ticket',t));
perform public.pod_live(jsonb_build_object('action','begin','ticket',t));
select members into arr from pod.rooms where ticket=t;
for i in 1..2 loop
x:=public.pod_live(jsonb_build_object('action','finish','ticket',t,'winner',0,'order',arr));
end loop;
assert (select count(*) from pod.seats where game=(x->>'game')::uuid)=4;
perform public.pod_live(jsonb_build_object('action','dispute','ticket',t));
perform public.pod_live('{"action":"info"}');
end $$;
rollback;

-- Run in an isolated test project after room.sql and three-seats.sql.
begin;
do $$
declare z uuid; h uuid; t uuid; arr uuid[]; x jsonb; i int; g uuid;
begin
for i in 1..4 loop
 insert into auth.users(id) values(gen_random_uuid()) returning id into z;
 insert into pod.people(n,uid,slug) values(left(gen_random_uuid()::text,20),z,left(z::text,20));
 if i=1 then h:=z;end if;
 perform set_config('request.jwt.claim.sub',z::text,true);
 x:=public.pod_live(jsonb_build_object('action',case when i=1 then 'create' else 'join' end,'ticket',t));
 t:=(x->>'ticket')::uuid;
 perform public.pod_live(jsonb_build_object('action','pick','cmd','Test','ticket',t));
end loop;
select members into arr from pod.rooms where ticket=t;
begin
 perform public.pod_live(jsonb_build_object('action','remove','player',arr[3],'ticket',t));
 raise exception 'Guest removed a player';
exception when others then assert sqlerrm='Action unavailable';end;
perform set_config('request.jwt.claim.sub',h::text,true);
perform public.pod_live(jsonb_build_object('action','remove','player',arr[2],'ticket',t));
assert not exists(select from pod.chairs where ticket=t and pid=arr[2]);
select members into arr from pod.rooms where ticket=t;
assert cardinality(arr)=3;
perform public.pod_live(jsonb_build_object('action','begin','ticket',t,'order',arr));
begin
 perform public.pod_live(jsonb_build_object('action','finish','ticket',t,'winner',3,'order',arr));
 raise exception 'Vacant seat won';
exception when others then assert sqlerrm='Check winner';end;
x:=public.pod_live(jsonb_build_object('action','finish','ticket',t,'winner',2,'order',arr,'keep',1,'turn',5));
g:=(x->>'game')::uuid;
assert (select count(*) from pod.seats where game=g)=3;
assert (select m from pod.seats where game=g and player=arr[1])=1;
assert (select details->>'turn' from pod.games where id=g)='5';
x:=public.pod_save(jsonb_build_object('action','save','date',12345678,'nonce',gen_random_uuid(),'w',-1,'p',
 jsonb_build_array(jsonb_build_object('id',arr[1],'n','Host','d','Test'),jsonb_build_object('n','B','d','Test'),jsonb_build_object('n','C','d','Test'))));
assert (select count(*) from pod.seats where game=(x->>'game')::uuid)=3;
end $$;
do $ declare u uuid; g uuid; x jsonb;begin
select id into strict u from pod.people where uid=auth.uid();
insert into pod.games(creator,t,w,details) values(u,123123,0,'{"topdeck":"fixture"}') returning id into g;
insert into pod.seats(game,pos,player,n,d) values(g,0,u,'Host','Test');
perform set_config('request.jwt.claim.sub',(select uid::text from pod.people where id<>u limit 1),true);
x:=public.pod_profile_period(jsonb_build_object('id',u));
assert (select sum((v->>'wins')::int) from jsonb_array_elements(x->'rows') v where (v->>'tournament')::boolean)=1;
assert (select sum((v->>'total')::int) from jsonb_array_elements(x->'rows') v where not (v->>'tournament')::boolean)=2;
begin perform public.pod_api('{"action":"save","p":[{},{},{}],"w":3}');raise exception 'bad winner accepted';exception when others then assert sqlerrm='Confira os lugares';end;
end $;
rollback;
