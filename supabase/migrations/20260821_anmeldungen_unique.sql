-- Prevent duplicate event registrations: one row per (tenant, event_id, email).
--
-- Background: register-event had no uniqueness guard, so a double-submitted form
-- produced two rows — which then doubled confirmation + reminder emails.
-- appendEventRegistration now normalizes email to trimmed lowercase and relies on
-- the unique index below to detect duplicates (Postgres error 23505).

-- 1. Normalize existing emails so the unique index matches the app's write path.
update anmeldungen
set email = lower(trim(email))
where email <> lower(trim(email));

-- 2. Remove existing duplicates, keeping the earliest registration per key.
delete from anmeldungen a
using (
  select id from (
    select id,
           row_number() over (
             partition by tenant, event_id, email
             order by timestamp asc, id asc
           ) as rn
    from anmeldungen
  ) ranked
  where ranked.rn > 1
) dupes
where a.id = dupes.id;

-- 3. Enforce uniqueness going forward.
create unique index if not exists anmeldungen_unique_reg
  on anmeldungen (tenant, event_id, email);
