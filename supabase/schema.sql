-- Balchand P P Public School - Stage 1 schema (Supabase / PostgreSQL)
-- Run in Supabase SQL editor. Idempotent where practical.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin', 'principal', 'teacher');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notice_category as enum ('exam', 'holiday', 'event', 'admission');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.enquiry_status as enum ('new', 'contacted', 'admitted');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  full_name      text not null default '',
  role           public.app_role not null default 'teacher',
  phone          text,
  assigned_class text,
  public_title   text not null default '',
  qualification  text not null default '',
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- Single-row site configuration. Enforced by id = 1.
create table if not exists public.site_settings (
  id                int primary key default 1 check (id = 1),
  hero_title        text not null default '',
  hero_subtitle     text not null default '',
  admission_open    boolean not null default true,
  phone             text not null default '',
  whatsapp          text not null default '',
  email             text not null default '',
  address           text not null default '',
  timings           text not null default '',
  principal_name    text not null default '',
  principal_message text not null default '',
  principal_photo   text not null default '',
  about_text        text not null default '',
  hero_image        text not null default '',
  highlights        jsonb not null default '[]'::jsonb,   -- [{ "title": "", "description": "", "icon": "" }]
  academics         jsonb not null default '[]'::jsonb,   -- [{ "level": "", "classes": "", "description": "" }]
  gallery_images    jsonb not null default '[]'::jsonb,   -- [{ "url": "", "caption": "" }]
  public_content    jsonb not null default '{}'::jsonb,
  updated_at        timestamptz not null default now()
);

create table if not exists public.notices (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  category    public.notice_category not null default 'event',
  content     text not null default '',
  is_pinned   boolean not null default false,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.admission_enquiries (
  id              uuid primary key default gen_random_uuid(),
  student_name    text not null check (char_length(student_name) between 2 and 120),
  applying_class  text not null,
  parent_name     text not null check (char_length(parent_name) between 2 and 120),
  phone           text not null check (phone ~ '^[0-9+\- ]{10,15}$'),
  village_address text not null check (char_length(village_address) between 3 and 300),
  email           text,
  academic_year   text,
  message         text,
  status          public.enquiry_status not null default 'new',
  created_at      timestamptz not null default now()
);

create index if not exists notices_active_idx on public.notices (is_active, is_pinned, created_at desc);
create index if not exists enquiries_status_idx on public.admission_enquiries (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Private helpers keep SECURITY DEFINER logic out of the exposed RPC schema.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_role_name()
returns public.app_role
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function private.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(private.current_role_name() in ('admin', 'principal'), false)
$$;

revoke all on function private.current_role_name(), private.is_staff() from public, anon;
grant execute on function private.current_role_name(), private.is_staff() to authenticated;

create or replace function public.current_role_name()
returns public.app_role
language sql stable security invoker set search_path = public
as $$
  select private.current_role_name()
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security invoker set search_path = public
as $$
  select private.is_staff()
$$;

-- ---------------------------------------------------------------------------
-- Auto-create profile on signup (role defaults to teacher; promote later)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-admins from changing their own role / active flag (privilege escalation guard)
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and public.current_role_name() is distinct from 'admin' then
    raise exception 'Only admin can change role or active status';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- Keep site_settings.updated_at fresh
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists site_settings_touch on public.site_settings;
create trigger site_settings_touch
  before update on public.site_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.site_settings       enable row level security;
alter table public.notices             enable row level security;
alter table public.admission_enquiries enable row level security;

-- profiles: users read own row; staff (admin/principal) read & manage all
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_staff());

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_staff())
  with check (id = (select auth.uid()) or public.is_staff());

drop policy if exists profiles_staff_insert on public.profiles;
create policy profiles_staff_insert on public.profiles
  for insert to authenticated
  with check (
    public.current_role_name() = 'admin'
    or (public.current_role_name() = 'principal' and role in ('teacher', 'principal'))
  );

drop policy if exists profiles_staff_delete on public.profiles;
create policy profiles_staff_delete on public.profiles
  for delete to authenticated
  using (public.current_role_name() = 'admin');

-- site_settings: public read; admin & principal write
drop policy if exists site_settings_public_read on public.site_settings;
create policy site_settings_public_read on public.site_settings
  for select to anon, authenticated
  using (true);

drop policy if exists site_settings_staff_write on public.site_settings;
create policy site_settings_staff_write on public.site_settings
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- notices: public reads active only; staff reads all and writes
drop policy if exists notices_public_read on public.notices;
create policy notices_public_read on public.notices
  for select to anon, authenticated
  using (is_active or public.is_staff());

drop policy if exists notices_staff_insert on public.notices;
create policy notices_staff_insert on public.notices
  for insert to authenticated
  with check (public.is_staff());

drop policy if exists notices_staff_update on public.notices;
create policy notices_staff_update on public.notices
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists notices_staff_delete on public.notices;
create policy notices_staff_delete on public.notices
  for delete to authenticated
  using (public.is_staff());

-- admission_enquiries: anyone may submit; only staff read & manage
drop policy if exists enquiries_public_insert on public.admission_enquiries;
create policy enquiries_public_insert on public.admission_enquiries
  for insert to anon, authenticated
  with check (status = 'new');

drop policy if exists enquiries_staff_read on public.admission_enquiries;
create policy enquiries_staff_read on public.admission_enquiries
  for select to authenticated
  using (public.is_staff());

drop policy if exists enquiries_staff_update on public.admission_enquiries;
create policy enquiries_staff_update on public.admission_enquiries
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists enquiries_staff_delete on public.admission_enquiries;
create policy enquiries_staff_delete on public.admission_enquiries
  for delete to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- Grants (RLS still applies; these only expose the tables to the API roles)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.site_settings, public.notices to anon, authenticated;
grant insert on public.admission_enquiries to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.notices,
  public.admission_enquiries to authenticated;
grant update on public.site_settings to authenticated;
grant execute on function public.current_role_name(), public.is_staff() to authenticated;

-- ---------------------------------------------------------------------------
-- Seed data: Balchand P P Public School
-- ---------------------------------------------------------------------------
insert into public.site_settings (
  id, hero_title, hero_subtitle, admission_open, phone, whatsapp, email, address,
  timings, principal_name, principal_message, principal_photo, about_text, hero_image,
  highlights, academics, gallery_images
) values (
  1,
  'Balchand P P Public School',
  'Classes from Nursery to Class 8 in Kukuripur, Muhammadabad Gohna.',
  true,
  '',
  '',
  '',
  '392Q+XH9, Kukuripur, Bhatpara, Muhammadabad Gohna, Uttar Pradesh 276405',
  'Monday–Saturday, 8:00 AM–1:30 PM',
  '',
  '',
  '',
  'Balchand P P Public School is located in Kukuripur, Bhatpara, Muhammadabad Gohna, and offers classes from Nursery to Class 8.',
  '',
  '[
    {"title":"Nursery to Class 8","description":"A learning journey from early years through middle school.","icon":"GraduationCap"},
    {"title":"Disciplined campus","description":"A structured school day supports regular learning.","icon":"ShieldCheck"},
    {"title":"Affordable rural education","description":"Learning opportunities close to home in the local community.","icon":"HeartHandshake"}
  ]'::jsonb,
  '[
    {"level":"Pre-Primary","classes":"Nursery, LKG, UKG","description":"Early learning across Nursery, LKG and UKG."},
    {"level":"Primary","classes":"Class 1 – Class 5","description":"Primary classes from Class 1 to Class 5."},
    {"level":"Middle","classes":"Class 6 – Class 8","description":"Middle-school classes from Class 6 to Class 8."}
  ]'::jsonb,
  '[]'::jsonb
)
on conflict (id) do nothing;

insert into public.notices (title, category, content, is_pinned, is_active) values
  ('Admissions Open', 'admission',
   'Enquiries are welcome for Nursery to Class 8. Submit the website enquiry form or contact the school office for current class availability.', true, true);

-- ===========================================================================
-- STAGE 2: Classes, students, attendance
-- ===========================================================================

-- Staff may toggle is_active; principals can provision teachers/principals, admins can assign any role.
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.role is distinct from old.role and not (
    public.current_role_name() = 'admin'
    or (
      public.current_role_name() = 'principal'
      and old.role in ('teacher', 'principal')
      and new.role in ('teacher', 'principal')
    )
  ) then
    raise exception 'Only admin can assign admin role';
  end if;
  if new.is_active is distinct from old.is_active and not public.is_staff() then
    raise exception 'Only staff can change active status';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.classes (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (name in ('Nursery','LKG','UKG','Class 1','Class 2','Class 3',
                                                    'Class 4','Class 5','Class 6','Class 7','Class 8')),
  section             text not null default 'A' check (char_length(section) between 1 and 5),
  class_teacher_id    uuid references public.profiles (id) on delete set null,
  monthly_tuition_fee numeric(10,2) not null default 0 check (monthly_tuition_fee >= 0),
  created_at          timestamptz not null default now(),
  unique (name, section)
);

-- True when the caller is the class teacher of the given class
create or replace function private.is_class_teacher(p_class_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.classes c
    where c.id = p_class_id and c.class_teacher_id = auth.uid()
  ) and private.current_role_name() = 'teacher'
$$;

revoke all on function private.is_class_teacher(uuid) from public, anon;
grant execute on function private.is_class_teacher(uuid) to authenticated;

create or replace function public.is_class_teacher(p_class_id uuid)
returns boolean
language sql stable security invoker set search_path = public
as $$
  select private.is_class_teacher(p_class_id)
$$;

create sequence if not exists public.admission_seq;

create table if not exists public.students (
  id              uuid primary key default gen_random_uuid(),
  admission_no    text unique,
  full_name       text not null check (char_length(full_name) between 2 and 120),
  father_name     text not null default '',
  mother_name     text not null default '',
  dob             date,
  gender          text check (gender in ('male','female','other')),
  class_id        uuid references public.classes (id) on delete set null,
  roll_no         integer check (roll_no > 0),
  parent_phone    text not null default '' check (parent_phone ~ '^[0-9+\- ]{0,15}$'),
  village_address text not null default '',
  status          text not null default 'active' check (status in ('active','inactive')),
  admission_date  date not null default current_date,
  created_at      timestamptz not null default now()
);

create table if not exists public.student_attendance (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  class_id    uuid not null references public.classes (id) on delete cascade,
  date        date not null default current_date,
  status      text not null check (status in ('present','absent','late','leave')),
  marked_by   uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (student_id, date)
);

create table if not exists public.teacher_attendance (
  id            uuid primary key default gen_random_uuid(),
  teacher_id    uuid not null references public.profiles (id) on delete cascade,
  date          date not null default current_date,
  check_in_time timestamptz,
  status        text not null default 'present' check (status in ('present','absent','half_day','leave')),
  remarks       text not null default '',
  created_at    timestamptz not null default now(),
  unique (teacher_id, date)
);

create index if not exists students_class_idx on public.students (class_id, status);
create index if not exists classes_class_teacher_idx on public.classes (class_teacher_id);
create index if not exists student_att_class_date_idx on public.student_attendance (class_id, date);
create index if not exists student_att_marked_by_idx on public.student_attendance (marked_by);
create index if not exists teacher_att_date_idx on public.teacher_attendance (date);

-- Auto-generate admission numbers like BPPS/2026/0001 when not supplied
create or replace function public.assign_admission_no()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.admission_no is null or new.admission_no = '' then
    new.admission_no := 'BPPS/' || extract(year from current_date)::int || '/' ||
                        lpad(nextval('public.admission_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists students_admission_no on public.students;
create trigger students_admission_no
  before insert on public.students
  for each row execute function public.assign_admission_no();

-- Stamp marked_by / teacher_id from the caller when omitted
create or replace function public.stamp_actor()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_table_name = 'student_attendance' then
    new.marked_by := coalesce(auth.uid(), new.marked_by);
  else
    new.teacher_id := coalesce(new.teacher_id, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists student_att_stamp on public.student_attendance;
create trigger student_att_stamp before insert on public.student_attendance
  for each row execute function public.stamp_actor();

drop trigger if exists teacher_att_stamp on public.teacher_attendance;
create trigger teacher_att_stamp before insert on public.teacher_attendance
  for each row execute function public.stamp_actor();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.classes            enable row level security;
alter table public.students           enable row level security;
alter table public.student_attendance enable row level security;
alter table public.teacher_attendance enable row level security;

-- classes: any active user reads; staff manages
drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (public.current_role_name() is not null);
drop policy if exists classes_staff_write on public.classes;
drop policy if exists classes_staff_insert on public.classes;
create policy classes_staff_insert on public.classes for insert to authenticated
  with check (public.is_staff());
drop policy if exists classes_staff_update on public.classes;
create policy classes_staff_update on public.classes for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists classes_staff_delete on public.classes;
create policy classes_staff_delete on public.classes for delete to authenticated
  using (public.is_staff());

-- Students are readable by active staff; admin and principal manage the directory.
drop policy if exists students_read on public.students;
create policy students_read on public.students for select to authenticated
  using (public.current_role_name() is not null);
drop policy if exists students_insert on public.students;
create policy students_insert on public.students for insert to authenticated
  with check (public.is_staff());
drop policy if exists students_update on public.students;
create policy students_update on public.students for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());
drop policy if exists students_staff_delete on public.students;
create policy students_staff_delete on public.students for delete to authenticated
  using (public.is_staff());

-- Staff manage all attendance; teachers can read and write attendance for their class.
drop policy if exists stu_att_staff_all on public.student_attendance;
drop policy if exists stu_att_teacher_read on public.student_attendance;
create policy stu_att_teacher_read on public.student_attendance for select to authenticated
  using (public.is_staff() or public.is_class_teacher(class_id));
drop policy if exists stu_att_teacher_insert on public.student_attendance;
create policy stu_att_teacher_insert on public.student_attendance for insert to authenticated
  with check (public.is_staff() or public.is_class_teacher(class_id));
drop policy if exists stu_att_teacher_update on public.student_attendance;
create policy stu_att_teacher_update on public.student_attendance for update to authenticated
  using (public.is_staff() or public.is_class_teacher(class_id))
  with check (public.is_staff() or public.is_class_teacher(class_id));
drop policy if exists stu_att_staff_delete on public.student_attendance;
create policy stu_att_staff_delete on public.student_attendance for delete to authenticated
  using (public.is_staff());

-- Staff manage all attendance; each teacher can read and insert their own row.
drop policy if exists tch_att_staff_all on public.teacher_attendance;
drop policy if exists tch_att_self_read on public.teacher_attendance;
create policy tch_att_self_read on public.teacher_attendance for select to authenticated
  using (public.is_staff() or teacher_id = (select auth.uid()));
drop policy if exists tch_att_self_insert on public.teacher_attendance;
create policy tch_att_self_insert on public.teacher_attendance for insert to authenticated
  with check (public.is_staff() or teacher_id = (select auth.uid()));
drop policy if exists tch_att_staff_update on public.teacher_attendance;
create policy tch_att_staff_update on public.teacher_attendance for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists tch_att_staff_delete on public.teacher_attendance;
create policy tch_att_staff_delete on public.teacher_attendance for delete to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.classes, public.students,
  public.student_attendance, public.teacher_attendance to authenticated;
grant usage, select on sequence public.admission_seq to authenticated;
grant execute on function public.is_class_teacher(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Seed classes (section A; fee placeholder 0 - edit in the admin UI)
-- ---------------------------------------------------------------------------
insert into public.classes (name, section) values
  ('Nursery','A'),('LKG','A'),('UKG','A'),('Class 1','A'),('Class 2','A'),('Class 3','A'),
  ('Class 4','A'),('Class 5','A'),('Class 6','A'),('Class 7','A'),('Class 8','A')
on conflict (name, section) do nothing;

-- ===========================================================================
-- STAGE 3: Fee management and receipts
-- ===========================================================================
create sequence if not exists public.fee_invoice_seq;
create sequence if not exists public.fee_receipt_seq;

create table if not exists public.fee_structures (
  id            uuid primary key default gen_random_uuid(),
  class_id      uuid not null references public.classes (id) on delete cascade,
  fee_head      text not null check (char_length(btrim(fee_head)) between 2 and 80),
  amount        numeric(10,2) not null check (amount > 0),
  frequency     text not null check (frequency in ('monthly','quarterly','annual','one_time')),
  academic_year text not null check (academic_year ~ '^[0-9]{4}-[0-9]{2}$'),
  created_at    timestamptz not null default now(),
  unique (class_id, fee_head, frequency, academic_year)
);

create table if not exists public.fee_invoices (
  id              uuid primary key default gen_random_uuid(),
  invoice_no      text not null unique,
  student_id      uuid not null references public.students (id) on delete restrict,
  billing_month   date not null check (extract(day from billing_month) = 1),
  fee_items       jsonb not null default '[]'::jsonb check (jsonb_typeof(fee_items) = 'array'),
  total_amount    numeric(10,2) not null check (total_amount >= 0),
  discount_amount numeric(10,2) not null default 0 check (discount_amount >= 0),
  paid_amount     numeric(10,2) not null default 0 check (paid_amount >= 0),
  due_amount      numeric(10,2) not null check (due_amount >= 0),
  status          text not null default 'unpaid' check (status in ('paid','partial','unpaid')),
  due_date        date not null,
  created_at      timestamptz not null default now(),
  unique (student_id, billing_month),
  check (discount_amount + paid_amount <= total_amount),
  check (due_amount = total_amount - discount_amount - paid_amount),
  check (
    (due_amount = 0 and status = 'paid')
    or (due_amount > 0 and paid_amount > 0 and status = 'partial')
    or (due_amount > 0 and paid_amount = 0 and status = 'unpaid')
  )
);

create table if not exists public.fee_payments (
  id              uuid primary key default gen_random_uuid(),
  receipt_no      text not null unique,
  invoice_id      uuid not null references public.fee_invoices (id) on delete restrict,
  student_id      uuid not null references public.students (id) on delete restrict,
  amount_paid     numeric(10,2) not null check (amount_paid > 0),
  payment_mode    text not null check (payment_mode in ('cash','upi','bank_transfer')),
  transaction_ref text not null default '',
  payment_date    date not null default current_date,
  collected_by    uuid not null references public.profiles (id) on delete restrict,
  created_at      timestamptz not null default now()
);

create index if not exists fee_structures_class_year_idx on public.fee_structures (class_id, academic_year);
create index if not exists fee_invoices_student_month_idx on public.fee_invoices (student_id, billing_month desc);
create index if not exists fee_invoices_due_status_idx on public.fee_invoices (due_date, status);
create index if not exists fee_payments_date_idx on public.fee_payments (payment_date desc);
create index if not exists fee_payments_invoice_idx on public.fee_payments (invoice_id, payment_date desc);
create index if not exists fee_payments_student_idx on public.fee_payments (student_id);
create index if not exists fee_payments_collector_idx on public.fee_payments (collected_by);

create or replace function public.assign_fee_invoice_no()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.invoice_no is null or btrim(new.invoice_no) = '' then
    new.invoice_no := 'BPP-' || extract(year from new.billing_month)::int || '-' ||
                      lpad(nextval('public.fee_invoice_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists fee_invoice_number on public.fee_invoices;
create trigger fee_invoice_number before insert on public.fee_invoices
  for each row execute function public.assign_fee_invoice_no();

create or replace function public.assign_fee_receipt_no()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.receipt_no is null or btrim(new.receipt_no) = '' then
    new.receipt_no := 'BPR-' || extract(year from new.payment_date)::int || '-' ||
                      lpad(nextval('public.fee_receipt_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists fee_receipt_number on public.fee_payments;
create trigger fee_receipt_number before insert on public.fee_payments
  for each row execute function public.assign_fee_receipt_no();

-- Serialize payment posting per invoice so balances cannot be overpaid or drift.
create or replace function public.record_fee_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_mode text,
  p_transaction_ref text default '',
  p_payment_date date default current_date
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  invoice_row public.fee_invoices%rowtype;
  payment_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Only admin or principal can record fee payments';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;
  if p_amount <> round(p_amount, 2) then
    raise exception 'Payment amount can have at most two decimal places';
  end if;

  select * into invoice_row
  from public.fee_invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found';
  end if;
  if p_amount > invoice_row.due_amount then
    raise exception 'Payment exceeds the invoice balance';
  end if;

  insert into public.fee_payments (
    invoice_id, student_id, amount_paid, payment_mode, transaction_ref, payment_date, collected_by
  ) values (
    invoice_row.id, invoice_row.student_id, p_amount, p_payment_mode,
    coalesce(p_transaction_ref, ''), coalesce(p_payment_date, current_date), auth.uid()
  ) returning id into payment_id;

  update public.fee_invoices
  set paid_amount = invoice_row.paid_amount + p_amount,
      due_amount = invoice_row.due_amount - p_amount,
      status = case
        when invoice_row.due_amount - p_amount = 0 then 'paid'
        when invoice_row.paid_amount + p_amount > 0 then 'partial'
        else 'unpaid'
      end
  where id = invoice_row.id;

  return payment_id;
end;
$$;

alter table public.fee_structures enable row level security;
alter table public.fee_invoices enable row level security;
alter table public.fee_payments enable row level security;

drop policy if exists fee_structures_staff_all on public.fee_structures;
create policy fee_structures_staff_all on public.fee_structures for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists fee_invoices_staff_all on public.fee_invoices;
create policy fee_invoices_staff_all on public.fee_invoices for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists fee_payments_staff_read on public.fee_payments;
create policy fee_payments_staff_read on public.fee_payments for select to authenticated
  using (public.is_staff());
drop policy if exists fee_payments_staff_insert on public.fee_payments;
create policy fee_payments_staff_insert on public.fee_payments for insert to authenticated
  with check (public.is_staff());

grant select, insert, update, delete on public.fee_structures, public.fee_invoices to authenticated;
grant select on public.fee_payments to authenticated;
revoke insert, update, delete on public.fee_payments from anon, authenticated;
grant usage, select on sequence public.fee_invoice_seq, public.fee_receipt_seq to authenticated;
revoke all on function public.record_fee_payment(uuid, numeric, text, text, date) from public;
grant execute on function public.record_fee_payment(uuid, numeric, text, text, date) to authenticated;

-- ===========================================================================
-- PUBLIC WEBSITE: Supabase-backed faculty, settings and admission enquiries
-- ===========================================================================
alter table public.profiles
  add column if not exists public_title text not null default '',
  add column if not exists qualification text not null default '';

alter table public.site_settings
  add column if not exists public_content jsonb not null default '{}'::jsonb;

alter table public.admission_enquiries
  add column if not exists email text,
  add column if not exists academic_year text,
  add column if not exists message text;

drop policy if exists profiles_public_faculty_read on public.profiles;
create policy profiles_public_faculty_read on public.profiles
  for select to anon
  using (is_active and role in ('teacher', 'principal'));

revoke all on public.profiles from anon;
grant select (id, full_name, role, assigned_class, public_title, qualification, is_active)
  on public.profiles to anon;
grant insert on public.admission_enquiries to anon, authenticated;

-- Replace only the original example values; leave staff-entered settings intact.
update public.site_settings
set hero_subtitle = 'Classes from Nursery to Class 8 in Kukuripur, Muhammadabad Gohna.',
    phone = '',
    whatsapp = '',
    email = '',
    address = '392Q+XH9, Kukuripur, Bhatpara, Muhammadabad Gohna, Uttar Pradesh 276405',
    timings = 'Monday–Saturday, 8:00 AM–1:30 PM',
    principal_name = '',
    principal_message = '',
    about_text = 'Balchand P P Public School is located in Kukuripur, Bhatpara, Muhammadabad Gohna, and offers classes from Nursery to Class 8.',
    highlights = '[
      {"title":"Nursery to Class 8","description":"A learning journey from early years through middle school."},
      {"title":"Disciplined campus","description":"A structured school day supports regular learning."},
      {"title":"Affordable rural education","description":"Learning opportunities close to home in the local community."}
    ]'::jsonb,
    academics = '[
      {"level":"Pre-Primary","classes":"Nursery, LKG, UKG","description":"Early learning across Nursery, LKG and UKG."},
      {"level":"Primary","classes":"Class 1 – Class 5","description":"Primary classes from Class 1 to Class 5."},
      {"level":"Middle","classes":"Class 6 – Class 8","description":"Middle-school classes from Class 6 to Class 8."}
    ]'::jsonb,
    gallery_images = '[]'::jsonb
where id = 1 and phone = '+91 90000 00000' and whatsapp = '919000000000';

-- ===========================================================================
-- LEAST-PRIVILEGE HARDENING AND FOREIGN-KEY INDEXES
-- ===========================================================================
create index if not exists classes_class_teacher_idx on public.classes (class_teacher_id);
create index if not exists student_att_marked_by_idx on public.student_attendance (marked_by);
create index if not exists fee_payments_student_idx on public.fee_payments (student_id);
create index if not exists fee_payments_collector_idx on public.fee_payments (collected_by);

alter function public.touch_updated_at() set search_path = public;

revoke all on function public.assign_admission_no() from public, anon, authenticated;
revoke all on function public.assign_fee_invoice_no() from public, anon, authenticated;
revoke all on function public.assign_fee_receipt_no() from public, anon, authenticated;
revoke all on function public.guard_profile_changes() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.stamp_actor() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.current_role_name() from public, anon;
revoke all on function public.is_staff() from public, anon;
revoke all on function public.is_class_teacher(uuid) from public, anon;
revoke all on function public.record_fee_payment(uuid, numeric, text, text, date) from public, anon;
grant execute on function public.current_role_name(), public.is_staff(),
  public.is_class_teacher(uuid), public.record_fee_payment(uuid, numeric, text, text, date)
  to authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
