# NTS ELECTRIC — ระบบจัดการงานช่าง

## ขั้นตอน Deploy

### 1. รัน Schema ใน Supabase
- ไปที่ supabase.com → โปรเจกต์ NTS
- คลิก **SQL Editor** → New Query
- วางโค้ดจากไฟล์ `schema.sql` → กด **RUN**

### 2. ติดตั้งบนเครื่อง
```bash
npm install
npm run dev
```
เปิด http://localhost:3000

### 3. Deploy บน Vercel
1. สร้าง repo บน GitHub แล้ว push โค้ดขึ้นไป
2. ไปที่ vercel.com → New Project → Import จาก GitHub
3. เพิ่ม Environment Variables:
   - NEXT_PUBLIC_SUPABASE_URL
   - NEXT_PUBLIC_SUPABASE_ANON_KEY
4. กด Deploy

### PIN เริ่มต้น
- แอดมิน: **1234**
- ช่างแต่ละคน: **0000** (เปลี่ยนได้ในหน้าตั้งค่า)

### ฟีเจอร์
- ✅ ข้อมูล sync real-time ทุกเครื่อง
- ✅ Login แยก Admin / ช่าง
- ✅ คิวงานในร้าน / ส่งงานนอกร้าน
- ✅ สแกนป้ายเครื่อง AI อัตโนมัติ
- ✅ LINE Notify แจ้งเตือนจริง
- ✅ ลายเซ็นลูกค้าดิจิทัล
- ✅ ระบบมัดจำ / ค้างจ่าย
- ✅ รายได้ / กำไร / สถิติช่าง
- ✅ Export CSV
- ✅ QR Code ต่อ Job
