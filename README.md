# Flowchart Simulator

แพลตฟอร์มเขียนและจำลองการทำงานของผังงาน (Flowchart) ออนไลน์สำหรับวิชาวิทยาการคำนวณ รองรับภาษาไทย/อังกฤษ รันจำลองการทำงานทีละขั้นตอน ตรวจสอบข้อผิดพลาดอัตโนมัติ และแปลงผังงานเป็นโค้ดหลายภาษา

🌐 **ใช้งานออนไลน์:** https://ktpedu.github.io/flowchart/

## ความสามารถหลัก
- **จำลองการทำงานจริง (Run / Step-by-Step / Breakpoint / Instant Mode)** พร้อมตารางติดตามค่าตัวแปร (Watch Table) และหน้าจอคอนโซล
- **ตรวจสอบความถูกต้องก่อนรัน (Static Type & Syntax Checker)** แจ้งเตือนข้อผิดพลาดพร้อมคำแนะนำ
- **แปลงผังงานเป็นโค้ดอัตโนมัติ** รองรับ Python, รหัสเทียม (Pseudocode), C++, C#, Java, PHP และ JavaScript
- **รองรับฟังก์ชันย่อย (Subroutines), กราฟิกเต่า (Turtle Graphics) และไฟล์จำลอง (Virtual File I/O)**
- **ส่งออกและบันทึกงาน** รองรับบันทึก/เปิดไฟล์ `.json` และส่งออกรูปภาพ `.png` / `.svg`

## การรันในเครื่อง (Local Development)

โปรเจกต์ใช้ ES Modules (`type="module"`) จึงควรเปิดผ่านเซิร์ฟเวอร์จำลอง (เช่น VS Code Live Server หรือคำสั่งด้านล่าง):

```bash
# วิธีที่ 1: ใช้ Node.js (npx serve)
npx serve .

# วิธีที่ 2: ใช้ Python
python -m http.server 8000
```

จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3000` (หรือ `http://localhost:8000`)

## การรันชุดทดสอบ (Unit Tests)

ต้องมี Node.js ติดตั้งในเครื่อง จากนั้นรัน:

```bash
npm test
```

## การอัปเดตเวอร์ชันกัน Cache ก่อน Push (Cache-Busting)

ก่อนอัปเดตขึ้น GitHub Pages สามารถรันคำสั่งเดียวเพื่ออัปเลข `?v=...` ใน `package.json`, `index.html` (`style.css`, `favicon.svg`, `app.js`) และ `importmap` ของไฟล์ `js/*.js` ทุกตัวพร้อมกัน:

```bash
npm run bump
```

## ผู้พัฒนา
ครูปณิฏฐา บุญยงค์ — กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี
