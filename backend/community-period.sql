do $$
declare def text:=pg_get_functiondef('public.pod_community(integer,text)'::regprocedure);
begin
 def:=replace(def,$q$public.pod_community(period_days integer DEFAULT 0, origin text DEFAULT 'all'::text)$q$,'public.pod_meta(q jsonb)');
 def:=replace(def,$q$if period_days not in (0,30,90,365) or origin not in ('all','local','td') then raise exception 'Filtro inválido';end if;$q$,'');
 def:=replace(def,$q$(origin='all' or (source_key is not null)=(origin='td')) and (period_days=0 or t>=extract(epoch from now()-make_interval(days=>period_days))*1000)$q$,
 $q$(q->>'since' is null or t>=(q->>'since')::bigint) and (q->>'until' is null or t<(q->>'until')::bigint)$q$);
 def:=replace(def,$q$'games',(select count(*) from events)$q$,$q$'years',(select jsonb_agg(distinct extract(year from timezone(coalesce(q->>'zone','UTC'),to_timestamp(t/1000.0)))::int) from pod.games),'games',(select count(*) from events)$q$);
 if strpos(def,'period_days')>0 or strpos(def,'public.pod_meta(')=0 or strpos(def,'''years''')=0 then raise exception 'Unexpected community query';end if;
 execute def;
end $$;
revoke all on function public.pod_meta(jsonb) from public,anon;
grant execute on function public.pod_meta(jsonb) to authenticated;
