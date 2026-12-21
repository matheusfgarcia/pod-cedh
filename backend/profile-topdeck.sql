do $$
declare f regprocedure; def text;
fragment text:='jsonb_build_object(''id'',id,''name'',n,''slug'',slug) order by n) from pod.people';
replacement text:=$q$jsonb_build_object('id',id,'name',n,'slug',slug,'tdHandle',
 (select t.handle from pod.topdeck t where t.pid=people.id and t.tid is not null and t.handle<>t.tid and t.handle ~ '^[A-Za-z0-9._-]+$')) order by n) from pod.people$q$;
begin
 foreach f in array array['public.pod_api(jsonb)'::regprocedure,'public.pod_community(integer,text)'::regprocedure] loop
 def:=pg_get_functiondef(f);
 if strpos(def,fragment)=0 then raise exception 'Unexpected player query'; end if;
 execute replace(def,fragment,replacement);
 end loop;
end $$;
