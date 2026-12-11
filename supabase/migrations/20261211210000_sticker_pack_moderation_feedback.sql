-- Persist sticker pack moderation feedback and reviewer audit fields.
alter table public.sticker_packs
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.sticker_packs'::regclass
      and conname = 'sticker_packs_review_note_length_check'
  ) then
    alter table public.sticker_packs
      add constraint sticker_packs_review_note_length_check
      check (review_note is null or char_length(review_note) <= 1200);
  end if;
end $$;
