-- Accesso all'Area Riservata anche per i volontari in stato OP_RIDOTTA.
-- Lo stato OP_RIDOTTA (stato_op_ridotta.sql) vale "in forza come gli attivi", ma
-- mio_volontario_id() riconosceva solo ATTIVO e SOSPESO: chi era in Op. ridotta
-- entrava con Google/codice ma risultava "mail non registrata".
-- Idempotente: si può rieseguire. Non modifica nessun dato.

create or replace function public.mio_volontario_id()
 returns bigint
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select v.id
  from (select lower(trim(auth.jwt() ->> 'email')) as em) x
  join volontari v on v.stato in ('ATTIVO','OP_RIDOTTA','SOSPESO')
  where x.em is not null and x.em <> ''
    and ( lower(trim(v.email)) = x.em
          or exists (select 1 from email_accesso e
                     where e.volontario_id = v.id and lower(trim(e.email)) = x.em) )
  limit 1
$function$;
