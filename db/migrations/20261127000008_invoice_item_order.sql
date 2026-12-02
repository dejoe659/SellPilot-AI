-- Keep invoice line items in the order they were entered (needed for the invoice page and PDF).
alter table public.invoice_items add column position bigint generated always as identity;
create index invoice_items_position_idx on public.invoice_items (invoice_id, position);
