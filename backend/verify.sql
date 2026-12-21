create function public.pod_verify_td(account uuid,external_id text,alias_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
select id into strict target from pod.people where uid=account for update;
if external_id is null or external_id !~ '^[A-Za-z0-9_-]{4,120}$' or exists(select from pod.seats s where s.td_id=external_id and ((s.player is not null and s.player<>target) or exists(select from pod.seats r where r.game=s.game and r.player=target and r.pos<>s.pos))) then raise exception 'Identity conflict';end if;
insert into pod.topdeck(pid,handle,tid) values(target,alias_name,external_id) on conflict(pid) do update set tid=external_id,handle=alias_name where pod.topdeck.tid is null or pod.topdeck.tid=external_id;
if not found then raise exception 'Already linked';end if;
update pod.seats set player=target,n=(select n from pod.people where id=target),invite=null,expires=null where td_id=external_id and player is null;
return target;
end $$;
revoke all on function public.pod_verify_td(uuid,text,text) from public,anon,authenticated;
grant execute on function public.pod_verify_td(uuid,text,text) to service_role;
