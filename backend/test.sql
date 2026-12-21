begin;
do $$
declare z uuid; t uuid; arr uuid[]; x jsonb; h uuid; i int;
begin
for i in 1..5 loop
insert into auth.users(id) values(gen_random_uuid()) returning id into z;
insert into pod.people(n,uid) values(left(gen_random_uuid()::text,20),z);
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
