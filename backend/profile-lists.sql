do $$
declare def text:=pg_get_functiondef('public.pod_api(jsonb)'::regprocedure);
fragment text:='jsonb_build_object(''owner'',owner,''commander'',commander)) from pod.decks';
begin
 if strpos(def,fragment)=0 then raise exception 'Unexpected deck query'; end if;
 execute replace(def,fragment,$q$jsonb_build_object('owner',owner,'commander',commander,
 'mox',case when left(code,7)<>'manual_' and code ~ '^[A-Za-z0-9_-]{5,80}$' then code end)) from pod.decks$q$);
end $$;
