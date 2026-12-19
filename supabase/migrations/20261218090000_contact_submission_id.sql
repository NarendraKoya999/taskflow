-- Existing inquiries keep NULL. Apply before releasing the new contact handler.
alter table public.contact_inquiries
  add column submission_id uuid,
  add constraint contact_inquiries_submission_id_key unique (submission_id);
