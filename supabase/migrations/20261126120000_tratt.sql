-- Tratten: dagliga räknare per mall och steg i köpflödet (/api/tratt), samt
-- bevakningens tillstånd (/api/cron/bevakning).
--
-- Inga personuppgifter: bara datum (svensk tid), mallens slug, steg, om det var
-- våra egna tester, och ett antal. Ingen IP, inget besökar-id, inga formulärvärden.
-- Tabellerna har RLS utan policyer: bara servern (service role) når dem.

create table public.tratt_dag (
  dag    date    not null,
  mall   text    not null check (char_length(mall) between 1 and 120),
  steg   text    not null check (steg in (
           'mallsida', 'skapa_klick', 'steg1', 'steg2', 'steg3', 'steg4',
           'betala_klick', 'betala_fel', 'betalt')),
  intern boolean not null default false,
  antal  integer not null default 0 check (antal >= 0),
  primary key (dag, mall, steg, intern)
);
alter table public.tratt_dag enable row level security;

-- Spärr mot spam: totalt antal anrop per minut, utan något om avsändaren.
-- Raderna äldre än en timme tas bort löpande.
create table public.tratt_minut (
  minut timestamptz primary key,
  antal integer not null default 0
);
alter table public.tratt_minut enable row level security;

-- Räknar upp ett steg. Returnerar false (och räknar inget) om fler än p_grans
-- anrop redan har kommit in den här minuten.
create function public.tratt_rakna(p_dag date, p_mall text, p_steg text, p_intern boolean, p_grans integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  insert into tratt_minut (minut, antal) values (date_trunc('minute', now()), 1)
  on conflict (minut) do update set antal = tratt_minut.antal + 1
  returning antal into n;

  delete from tratt_minut where minut < now() - interval '1 hour';

  if n > p_grans then
    return false;
  end if;

  insert into tratt_dag (dag, mall, steg, intern, antal) values (p_dag, p_mall, p_steg, p_intern, 1)
  on conflict (dag, mall, steg, intern) do update set antal = tratt_dag.antal + 1;
  return true;
end;
$$;

-- Bevakningen skriver betalda köp per dag och mall från Stripe. Sätter värdet
-- (räknar inte upp), så att en körning kan upprepas utan att räkna dubbelt.
create function public.tratt_satt(p_dag date, p_mall text, p_steg text, p_intern boolean, p_antal integer)
returns void
language sql
security definer
set search_path = public
as $$
  insert into tratt_dag (dag, mall, steg, intern, antal) values (p_dag, p_mall, p_steg, p_intern, p_antal)
  on conflict (dag, mall, steg, intern) do update set antal = excluded.antal;
$$;

-- Bevakningens tillstånd per regel, så att larmet kan säga "pågår sedan" och
-- skicka ett återställt-besked när villkoret upphör.
create table public.bevakning_status (
  regel  text        primary key check (regel in ('inga_sessioner_48h', 'inget_kop_7d')),
  aktiv  boolean     not null default false,
  sedan  timestamptz,
  andrad timestamptz not null default now()
);
alter table public.bevakning_status enable row level security;

revoke all on function public.tratt_rakna(date, text, text, boolean, integer) from public, anon, authenticated;
revoke all on function public.tratt_satt(date, text, text, boolean, integer) from public, anon, authenticated;
grant execute on function public.tratt_rakna(date, text, text, boolean, integer) to service_role;
grant execute on function public.tratt_satt(date, text, text, boolean, integer) to service_role;
revoke all on table public.tratt_dag, public.tratt_minut, public.bevakning_status from anon, authenticated;
grant select, insert, update, delete on table public.tratt_dag, public.tratt_minut, public.bevakning_status to service_role;
