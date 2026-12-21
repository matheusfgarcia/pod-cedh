-- Apply before deploying the Table client. Preserve unrelated pod_api changes.
do $migration$
declare
 def text:=pg_get_functiondef('public.pod_api(jsonb)'::regprocedure);
 old_guard text:=$old$jsonb_array_length(payload->'p') is distinct from 4 or payload->>'w' is null$old$;
 new_guard text:=$new$coalesce(jsonb_array_length(payload->'p'),0) not in (3,4) or payload->>'w' is null or (payload->>'w')::int not between -1 and jsonb_array_length(payload->'p')-1$new$;
begin
 if strpos(def,new_guard)>0 then return;end if;
 if strpos(def,old_guard)=0 then raise exception 'Unexpected pod_api save validation';end if;
 execute replace(def,old_guard,new_guard);
end $migration$;
