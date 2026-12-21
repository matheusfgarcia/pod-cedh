create table pod.receipts(owner uuid references pod.people on delete cascade,nonce uuid,game uuid,primary key(owner,nonce));
alter table pod.receipts enable row level security;
create function public.pod_save(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; k uuid:=(q->>'nonce')::uuid;g uuid;c text:=q->>'code';v uuid:=(q->>'version')::uuid;dt bigint:=(q->>'date')::bigint;res jsonb;
begin
select id into strict u from pod.people where uid=auth.uid() for update;
select game into g from pod.receipts where owner=u and nonce=k;
if found then return jsonb_build_object('game',g,'repeat',true);end if;
if k is null or dt is null or q->>'action' is distinct from 'save' or (q->>'w')::int not between -1 and 3 then raise exception 'Check game details';end if;
if exists(select from pod.games where creator=u and t=dt) then raise exception 'A game already exists at that time. Check History.';end if;
res:=public.pod_api(q);
if res?'error' then raise exception 'Unable to save';end if;
select id into strict g from pod.games where creator=u and t=dt;
if c is not null and not exists(select from pod.decks y join pod.seats s on s.player=y.owner where s.game=g and y.owner=u and y.code=c and pod.pairkey(y.commander)=pod.pairkey(s.d)) then raise exception 'Select your list again';end if;
if v is not null and not exists(select from pod.versions where owner=u and code=c and id=v) then raise exception 'Select your version again';end if;
insert into pod.journal values(u,g,c,v,coalesce(q->'meta','{}'));
insert into pod.receipts values(u,k,g);
return jsonb_build_object('game',g);
end $$;
revoke all on function public.pod_save(jsonb) from public,anon;
grant execute on function public.pod_save(jsonb) to authenticated;
