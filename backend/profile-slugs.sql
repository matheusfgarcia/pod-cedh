alter table pod.people add column slug text unique;
create function pod.assign_player_slug() returns trigger language plpgsql security definer set search_path='' as $$
declare stem text; seq int:=1;
begin
 if tg_op='UPDATE' and old.slug is not null then new.slug:=old.slug; return new; end if;
 stem:=trim(both '-' from regexp_replace(lower(regexp_replace(normalize(new.n,NFD),'[̀-ͯ]','','g')),'[^a-z0-9]+','-','g'));
 if coalesce(stem,'')='' then stem:='player'; end if;
 if stem ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then stem:='player-'||stem; end if;
 perform pg_advisory_xact_lock(797354225);
 new.slug:=stem;
 while exists(select from pod.people p where p.slug=new.slug) loop
 seq:=seq+1; new.slug:=stem||'-'||seq;
 end loop;
 return new;
end $$;
revoke all on function pod.assign_player_slug() from public,anon,authenticated;
create trigger profile_slug before insert or update of slug on pod.people for each row execute function pod.assign_player_slug();
do $$
declare r record; f regprocedure; def text; fragment text:='jsonb_build_object(''id'',id,''name'',n) order by n) from pod.people';
begin
 for r in select id from pod.people order by (n ~ '^[A-Za-z0-9-]+$') desc,id loop
 update pod.people set slug=null where id=r.id;
 end loop;
 foreach f in array array['public.pod_api(jsonb)'::regprocedure,'public.pod_community(integer,text)'::regprocedure] loop
 def:=pg_get_functiondef(f);
 if strpos(def,fragment)=0 then raise exception 'Unexpected player query'; end if;
 execute replace(def,fragment,'jsonb_build_object(''id'',id,''name'',n,''slug'',slug) order by n) from pod.people');
 end loop;
end $$;
alter table pod.people alter column slug set not null;
