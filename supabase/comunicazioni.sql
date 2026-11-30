-- Comunicazioni ai volontari: tracciamento di invio (mail / posta ordinaria), lettura e risposta.
-- Idempotente: si può rieseguire. Non cancella né modifica dati esistenti.
--
-- 1. comunicazioni: una riga per comunicazione (oggetto, data, descrizione).
-- 2. comunicazione_destinatari: una riga per volontario e comunicazione, creata alla prima spunta.
--    Spunte: mail, posta, letta (+ data), risposta (+ data e testo), note.
-- Permesso 'comunicazioni' (i master lo hanno di default). Nessuna policy di delete: lo storico resta.

-- 1. COMUNICAZIONI
create table if not exists public.comunicazioni (
  id            bigint generated always as identity primary key,
  oggetto       text not null,
  data          date not null default current_date,
  descrizione   text,
  archiviata    boolean not null default false,
  creato_il     timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);

alter table public.comunicazioni enable row level security;

drop policy if exists lettura on public.comunicazioni;
create policy lettura on public.comunicazioni for select to authenticated
  using ((select public.ho_permesso('comunicazioni')));

drop policy if exists inserimento on public.comunicazioni;
create policy inserimento on public.comunicazioni for insert to authenticated
  with check ((select public.ho_permesso('comunicazioni')));

drop policy if exists modifica on public.comunicazioni;
create policy modifica on public.comunicazioni for update to authenticated
  using ((select public.ho_permesso('comunicazioni')))
  with check ((select public.ho_permesso('comunicazioni')));

grant select, insert, update on public.comunicazioni to authenticated;
revoke all on public.comunicazioni from anon;

-- 2. DESTINATARI
create table if not exists public.comunicazione_destinatari (
  id               bigint generated always as identity primary key,
  comunicazione_id bigint not null references public.comunicazioni(id),
  volontario_id    bigint not null references public.volontari(id),
  mail             boolean not null default false,
  posta            boolean not null default false,
  letta            boolean not null default false,
  letta_il         date,
  risposta         boolean not null default false,
  risposta_il      date,
  risposta_testo   text,
  note             text,
  aggiornato_il    timestamptz not null default now(),
  constraint comunicazione_destinatari_unico unique (comunicazione_id, volontario_id)
);

create index if not exists comunicazione_destinatari_vol on public.comunicazione_destinatari (volontario_id);

alter table public.comunicazione_destinatari enable row level security;

drop policy if exists lettura on public.comunicazione_destinatari;
create policy lettura on public.comunicazione_destinatari for select to authenticated
  using ((select public.ho_permesso('comunicazioni')));

drop policy if exists inserimento on public.comunicazione_destinatari;
create policy inserimento on public.comunicazione_destinatari for insert to authenticated
  with check ((select public.ho_permesso('comunicazioni')));

drop policy if exists modifica on public.comunicazione_destinatari;
create policy modifica on public.comunicazione_destinatari for update to authenticated
  using ((select public.ho_permesso('comunicazioni')))
  with check ((select public.ho_permesso('comunicazioni')));

grant select, insert, update on public.comunicazione_destinatari to authenticated;
revoke all on public.comunicazione_destinatari from anon;
