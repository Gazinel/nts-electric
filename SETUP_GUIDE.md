# NTS ELECTRIC — คู่มือติดตั้ง

## ขั้นตอนที่ 1: ตั้งค่า Supabase

1. ไปที่ **supabase.com** → โปรเจกต์ NTS ของคุณ
2. คลิก **SQL Editor** (ไอคอนฐานข้อมูลซ้ายมือ)
3. New Query → วาง code จากไฟล์ `schema.sql` → กด **RUN**
4. ไปที่ **Settings → API** → copy:
   - `Project URL`
   - `anon public` key

## ขั้นตอนที่ 2: สร้างโปรเจกต์ Next.js

รันบนเครื่องตัวเอง:
```bash
npx create-next-app@latest nts-electric --typescript --tailwind --app
cd nts-electric
npm install @supabase/supabase-js
```

## ขั้นตอนที่ 3: ตั้งค่า Environment

สร้างไฟล์ `.env.local`:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## ขั้นตอนที่ 4: Deploy บน Vercel

1. Push code ขึ้น GitHub
2. ไปที่ vercel.com → New Project → เลือก repo
3. เพิ่ม Environment Variables เดียวกับ `.env.local`
4. Deploy!

## URL สุดท้าย

เว็บจะได้ URL แบบ: `https://nts-electric.vercel.app`
