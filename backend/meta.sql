do $$
declare def text:=pg_get_functiondef('public.pod_community(integer,text)'::regprocedure);
begin
 if strpos(def,'select id,w from pod.games')=0 or strpos(def,'''games'',')=0 then raise exception 'Unexpected community query';end if;
 def:=replace(def,'select id,w from pod.games',$q$select id,w,case when details->>'turn' ~ '^[1-9][0-9]{0,2}$' then (details->>'turn')::int end as turn_no from pod.games$q$);
 execute replace(def,'''games'',',$q$'turns',coalesce((select jsonb_agg(to_jsonb(v) order by v.turn_no) from (select turn_no,count(*) wins from events where turn_no is not null and w>=0 group by turn_no) v),'[]'),
 'splits',coalesce((select jsonb_agg(to_jsonb(v)) from (select s.deck,s.pos,count(*) total,count(*) filter(where s.pos=s.w) wins from seats s where s.deck<>'' group by s.deck,s.pos) v),'[]'),
 'games',$q$);
end $$;
do $$
declare def text:=pg_get_functiondef('public.pod_admin_games(jsonb)'::regprocedure);
begin
 if strpos(def,'select a.id,a.t,a.w,')=0 or strpos(def,'update pod.games set w=winner')=0 then raise exception 'Unexpected pod management query';end if;
 def:=replace(def,'select a.id,a.t,a.w,',$q$select a.id,a.t,a.w,a.details->>'turn' as turn_no,$q$);
 execute replace(def,'update pod.games set w=winner where id=gid;', $q$
 if q?'turn' and coalesce(q->>'turn','')<>'' and q->>'turn' !~ '^[1-9][0-9]{0,2}$' then raise exception 'Invalid turn';end if;
 update pod.games set w=winner,details=case when not (q?'turn') then details when coalesce(q->>'turn','')='' then details-'turn' else jsonb_set(coalesce(details,'{}'),'{turn}',to_jsonb(q->>'turn')) end where id=gid;$q$);
end $$;
