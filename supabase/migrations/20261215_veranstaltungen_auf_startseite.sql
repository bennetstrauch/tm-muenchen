-- Hervorgehobene Veranstaltung: one Veranstaltung per tenant may be shown on the
-- landing page ("Auf Startseite anzeigen"). See CONTEXT.md.

alter table veranstaltungen
  add column if not exists auf_startseite boolean not null default false;

create unique index if not exists veranstaltungen_one_auf_startseite
  on veranstaltungen (tenant)
  where auf_startseite;
