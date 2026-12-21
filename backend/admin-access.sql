do $$
declare def text:=pg_get_functiondef('public.pod_api(jsonb)'::regprocedure);
fragment text:='''players'',(select jsonb_agg(jsonb_build_object(''id'',id,''name'',n,''slug'',slug,';
begin
 if strpos(def,fragment)=0 then raise exception 'Unexpected player query';end if;
 execute replace(def,fragment,'''isAdmin'',exists(select from pod.people where uid=auth.uid() and id=''00000000-0000-0000-0000-000000000000''),'||fragment);
end $$;
