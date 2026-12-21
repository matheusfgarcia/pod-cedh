create table pod.clubs(id uuid primary key default gen_random_uuid(),owner uuid references pod.people on delete cascade,title text not null check(length(title) between 1 and 60),invite uuid unique default gen_random_uuid(),expires timestamptz default now()+interval '7 days');
create table pod.members(club uuid references pod.clubs on delete cascade,pid uuid references pod.people on delete cascade,joined timestamptz default now(),primary key(club,pid));
create table pod.badges(pid uuid primary key references pod.people on delete cascade,pins text[] default '{}',share uuid unique);
alter table pod.clubs enable row level security;
alter table pod.members enable row level security;
alter table pod.badges enable row level security;
create function public.pod_social(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; k uuid:=(q->>'club')::uuid; a text:=q->>'action'; b text[]; r jsonb; target uuid;
begin
select id into strict u from pod.people where uid=auth.uid();
if a='create' then
perform 1 from pod.people where id=u for update;
if (select count(*) from pod.clubs where owner=u)>=10 then raise exception 'Group limit reached';end if;
insert into pod.clubs(owner,title) values(u,trim(q->>'title')) returning id into k;
insert into pod.members(club,pid) values(k,u);
elsif a='join' then
select id into strict k from pod.clubs where invite=(q->>'invite')::uuid and expires>now() for update;
insert into pod.members(club,pid) values(k,u) on conflict do nothing;
elsif a='preview' then
return (select jsonb_build_object('name',title) from pod.clubs where invite=(q->>'invite')::uuid and expires>now());
elsif a='leave' then
delete from pod.members where pid=u and club=k and exists(select from pod.clubs where id=k and owner<>u);
elsif a='renew' then
update pod.clubs set invite=gen_random_uuid(),expires=now()+interval '7 days' where id=k and owner=u;
elsif a='revoke' then
update pod.clubs set invite=null,expires=now() where id=k and owner=u;
elsif a='remove' then
delete from pod.members where club=k and pid=(q->>'pid')::uuid and pid<>u and exists(select from pod.clubs where id=k and owner=u);
elsif a='share' then
insert into pod.badges(pid,share) values(u,case when (q->>'enabled')::boolean then gen_random_uuid() end) on conflict(pid) do update set share=excluded.share;
elsif a='resolve' then
return (select jsonb_build_object('id',pid) from pod.badges where share=(q->>'token')::uuid);
elsif a='pins' then
r:=public.pod_pulse('{"window":0}')->'achievements';
select array_agg(distinct val) into b from jsonb_array_elements_text(q->'pins') val where case val when 'firstWin' then (r->>'firstWin')::boolean when 'winStreak' then (r->>'winStreak')::int>=3 when 'games100' then (r->>'games100')::int>=100 when 'wins50' then (r->>'wins50')::int>=50 when 'events10' then (r->>'events10')::int>=10 when 'commanders10' then (r->>'commanders10')::int>=10 when 'fourCardWin' then (r->>'fourCardWin')::boolean when 'opponents50' then (r->>'opponents50')::int>=50 else false end;
if cardinality(b)>3 then raise exception 'Choose up to three achievements';end if;
insert into pod.badges(pid,pins) values(u,coalesce(b,'{}')) on conflict(pid) do update set pins=excluded.pins;
end if;
return jsonb_build_object('share',(select share from pod.badges where pid=u),'pins',coalesce((select jsonb_object_agg(pid,pins) from pod.badges where cardinality(pins)>0),'{}'),
'groups',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'admin',c.owner=u,'invite',case when c.owner=u and c.expires>now() then c.invite end,
'players',(select jsonb_agg(to_jsonb(y) order by y.points desc,y.games desc,y.name) from (
select m.pid,p.n as name,count(g.id) games,coalesce(sum(case when g.w=s.pos then 7 when g.w=-1 then 1 else 0 end),0) points
from pod.members m join pod.people p on p.id=m.pid
left join pod.seats s on s.player=m.pid left join pod.games g on s.game=g.id and exists(select from pod.members t join pod.seats z on z.player=t.pid where t.club=c.id and z.game=s.game and t.pid<>m.pid)
where m.club=c.id group by m.pid,p.n)y))) from pod.clubs c where exists(select from pod.members x where x.club=c.id and x.pid=u)),'[]'));
end $$;
revoke all on function public.pod_social(jsonb) from public,anon;
grant execute on function public.pod_social(jsonb) to authenticated;
