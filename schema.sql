-- NTS ELECTRIC - Supabase Schema
-- รันใน Supabase → SQL Editor

-- ตารางช่าง
create table if not exists technicians (
  id uuid default gen_random_uuid() primary key,
  name text not null unique,
  pin text not null,
  role text default 'tech', -- 'admin' | 'tech'
  active boolean default true,
  created_at timestamptz default now()
);

-- ตารางงาน (jobs)
create table if not exists jobs (
  id serial primary key,
  customer_name text not null,
  phone text not null,
  address text,
  appliance text not null,
  brand text,
  model text,
  serial_number text,
  warranty text, -- 'in' | 'out'
  job_type text default 'inshop', -- 'inshop' | 'onsite'
  symptom text,
  notes text,
  status text default 'queue', -- queue|pending|assigned|accepted|checking|waitingParts|returned|done
  assigned_to text,
  closed_by text,
  issue text,
  parts_text text,
  labor_cost numeric default 0,
  parts_cost numeric default 0,
  cost_price numeric default 0,
  deposit numeric default 0,
  payment_method text default 'cash', -- 'cash' | 'transfer'
  return_reason text,
  customer_signature text,
  received_at timestamptz,
  appointment_date timestamptz,
  appointment_note text,
  photos text[], -- array of base64/urls
  done_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ตารางประวัติการดำเนินงาน
create table if not exists job_history (
  id uuid default gen_random_uuid() primary key,
  job_id integer references jobs(id) on delete cascade,
  action text not null,
  actor text,
  created_at timestamptz default now()
);

-- ตารางอะไหล่
create table if not exists parts (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  stock integer default 0,
  unit text default 'ชิ้น',
  price numeric default 0,
  cost numeric default 0,
  active boolean default true,
  created_at timestamptz default now()
);

-- ตารางการแจ้งเตือน LINE
create table if not exists notifications (
  id uuid default gen_random_uuid() primary key,
  job_id integer references jobs(id),
  message text not null,
  sent_at timestamptz default now()
);

-- Auto update updated_at
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger jobs_updated_at
  before update on jobs
  for each row execute function update_updated_at();

-- Row Level Security (ป้องกันข้อมูลรั่ว)
alter table jobs enable row level security;
alter table technicians enable row level security;
alter table parts enable row level security;
alter table job_history enable row level security;
alter table notifications enable row level security;

-- Policy: ให้ anon key อ่าน/เขียนได้ (ระบบ login จัดการเอง)
create policy "allow_all_jobs" on jobs for all using (true) with check (true);
create policy "allow_all_techs" on technicians for all using (true) with check (true);
create policy "allow_all_parts" on parts for all using (true) with check (true);
create policy "allow_all_history" on job_history for all using (true) with check (true);
create policy "allow_all_notifs" on notifications for all using (true) with check (true);

-- ข้อมูลตัวอย่าง
insert into technicians (name, pin, role) values
  ('แอดมิน', '1234', 'admin'),
  ('ช่างสมชาย', '1111', 'tech'),
  ('ช่างวิชัย', '2222', 'tech'),
  ('ช่างนภา', '3333', 'tech')
on conflict (name) do nothing;

insert into parts (name, stock, unit, price, cost) values
  ('คอมเพรสเซอร์', 3, 'ชิ้น', 2500, 1800),
  ('แผงวงจร', 5, 'ชิ้น', 1200, 700),
  ('มอเตอร์พัดลม', 4, 'ชิ้น', 800, 450),
  ('รีโมทคอนโทรล', 10, 'ชิ้น', 350, 180)
on conflict do nothing;
