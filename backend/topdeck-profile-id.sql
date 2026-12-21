do $$
declare f regprocedure; def text;
fragment text:=$q$(select t.handle from pod.topdeck t where t.pid=people.id and t.tid is not null and t.handle<>t.tid and t.handle ~ '^[A-Za-z0-9._-]+$')$q$;
replacement text:=$q$(select t.handle from pod.topdeck t where t.pid=people.id and t.tid is not null and lower(t.handle)<>lower(t.tid) and t.handle ~ '^[A-Za-z0-9._-]+$'),
'tdProfileId',(select t.tid from pod.topdeck t where t.pid=people.id and t.tid is not null and (t.handle is null or lower(t.handle)=lower(t.tid) or t.handle !~ '^[A-Za-z0-9._-]+$'))$q$;
begin
 foreach f in array array['public.pod_api(jsonb)'::regprocedure,'public.pod_community(integer,text)'::regprocedure] loop
 def:=pg_get_functiondef(f);
 if strpos(def,fragment)=0 then raise exception 'Unexpected player query'; end if;
 execute replace(def,fragment,replacement);
 end loop;
 def:=pg_get_functiondef('public.pod_td_manage(jsonb)'::regprocedure);
 if strpos(def,'h text:=lower(trim(payload->>''handle''))')=0 then raise exception 'Unexpected handle parsing'; end if;
 execute replace(replace(def,'if h is null or h !~','if h is null or lower(h) !~'),'h text:=lower(trim(payload->>''handle''))',$q$h text:=case when trim(payload->>'handle') ~ '^[A-Za-z0-9]{28}$' then trim(payload->>'handle') else lower(trim(payload->>'handle')) end$q$);
end $$;
