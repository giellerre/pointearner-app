-- PointEarner — mappa dei locali (02/12/2026)
-- Coordinate del locale (ricavate dall'indirizzo sul telefono dell'esercente) e
-- elenco pubblico dei locali attivi per la mappa nell'app del consumatore.

alter table public.merchants
  add column lat double precision check (lat is null or lat between -90 and 90),
  add column lng double precision check (lng is null or lng between -180 and 180),
  add column listed boolean not null default true;
grant update (lat, lng) on public.merchants to authenticated;

-- I locali dimostrativi non compaiono sulla mappa
update public.merchants set listed = false where name ilike '%Demo PointEarner%';

create or replace function public.map_merchants()
returns table (id uuid, name text, category text, address text, lat double precision, lng double precision)
language sql stable security definer set search_path = public
as $$
  select m.id, m.name, m.category, m.address, m.lat, m.lng
  from public.merchants m
  where m.listed and m.address is not null and public.merchant_can_operate(m.id)
  order by m.name;
$$;
revoke execute on function public.map_merchants() from anon, public;
grant execute on function public.map_merchants() to authenticated;
