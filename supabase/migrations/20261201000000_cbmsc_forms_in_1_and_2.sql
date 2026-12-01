-- The app offers only the annexes of IN 1 and IN 2. The other rows stay in the
-- table, hidden, so an admin can bring them back with the "Ativo" switch.
update public.cbmsc_forms set active = false where normative not in (1, 2);
