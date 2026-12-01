-- TVK Ward Complaint Portal — 0006_harden_internal_tables
-- Internal migration tracking table should not be exposed through PostgREST.

alter table if exists public._applied_migrations enable row level security;
