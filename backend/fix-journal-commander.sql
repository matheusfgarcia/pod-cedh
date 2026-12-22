do $migration$
declare
 src text:=pg_get_functiondef('public.pod_journal(jsonb)'::regprocedure);
begin
 if strpos(src,'pod.pairkey(journal_commander)')>0 then return;end if;
 if strpos(src,';d text;')=0 or strpos(src,'into strict d from pod.decks')=0 or strpos(src,'pod.pairkey(d)')=0 then
  raise exception 'Unexpected journal definition';
 end if;
 src:=replace(src,';d text;',';journal_commander text;');
 src:=replace(src,'into strict d from pod.decks','into strict journal_commander from pod.decks');
 execute replace(src,'pod.pairkey(d)','pod.pairkey(journal_commander)');
end $migration$;
