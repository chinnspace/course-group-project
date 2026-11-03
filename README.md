# course-group-project
# 🏫 SmartSchedule : Hybrid Automated Timetable Generator

**SmartSchedule** คือระบบจัดตารางสอนและตารางเรียนอัตโนมัติ ที่ผสมผสานการทำงานระหว่าง **ระบบจัดอัตโนมัติ (Automate)** และ **ระบบจัดการด้วยมือ (Manual/Hybrid)** โดยออกแบบสถาปัตยกรรมโครงสร้างข้อมูล (Data Structures) และอัลกอริทึมให้มีประสิทธิภาพสูงสุด ประหยัดหน่วยความจำ และสามารถจัดการปัญหา "ตารางชน" ได้แบบ Real-time

---

## ✨ Features (คุณสมบัติเด่น)

- **🚀 High-Speed Collision Detection:** ตรวจสอบการทับซ้อนของตารางเรียนอาจารย์และห้องเรียนในระดับ O(1) ด้วยเทคนิค **Bitmasking** 
- **🧠 MRV Heuristics:** จัดเรียงความสำคัญของวิชาอัตโนมัติ ระบบจะเลือกจัดวิชาที่มีเงื่อนไขซับซ้อนที่สุดก่อน (Fail-first principle)
- **⚙️ Hybrid Scheduling:** 
  - **Pre-Assignment:** ผู้ใช้สามารถล็อคเวลา/อาจารย์ให้รายวิชาที่ต้องการได้ล่วงหน้า
  - **Auto-Fill:** ระบบจัดตารางส่วนที่เหลืออัตโนมัติโดยหลบหลีกเวลาที่ถูกล็อคไว้
  - **Post-Tuning:** ปรับแก้สลับวิชา (Swap) ภายหลังระบบจัดเสร็จ พร้อมระบบแจ้งเตือนเมื่อเวลาชนกัน
- **🔍 O(log N) Fast Search:** ค้นหารายวิชาและดึงตารางสอนได้อย่างรวดเร็ว

---

## 🏗️ System Architecture & Workflow

ระบบทำงานผ่าน 6 ขั้นตอนหลัก โดยใช้โครงสร้างข้อมูลที่เหมาะสม (Right Tool for the Right Job) ในแต่ละช่วงเวลา ดังนี้:

### 1. 📥 Import Data (นำเข้าข้อมูล)
- **Data Structure:** `Singly Linked List`
- **การทำงาน:** อ่านข้อมูลรายวิชา อาจารย์ และเงื่อนไขจากไฟล์ (เช่น CSV) แล้วสร้าง Node ต่อท้ายไปเรื่อยๆ (O(1) Insertion) ทำให้รองรับข้อมูลขนาดใหญ่ได้โดยไม่ต้องจองหน่วยความจำล่วงหน้า
- **Hybrid Support:** Node จะมี Flag `is_locked` สำหรับวิชาที่ผู้ใช้ต้องการจัดด้วยมือ

### 2. 🔒 Manual Pre-Assignment (จัดการเงื่อนไขพิเศษ)
- **Data Structure:** `Bitmask` (64-bit Integer) หรือ `Hash Map`
- **การทำงาน:** ผู้ใช้เลือกล็อคเวลาสำหรับบางวิชา ระบบจะทำการเซ็ตบิตสถานะของอาจารย์และห้องเรียนในเวลานั้นให้เป็น `1` (จองแล้ว) ทันที และเปลี่ยนสถานะวิชานั้นเป็น `is_locked = true`

### 3. 🗂️ Sort & Prepare (เตรียมข้อมูลสำหรับระบบออโต้)
- **Data Structure:** `Array` (หรือ `std::vector`)
- **การทำงาน:** โอนย้ายข้อมูลวิชาที่ยังไม่ถูกล็อค (Unassigned) จาก Linked List ลง Array เพื่อให้รองรับ Random Access (O(1)) จากนั้นใช้ **Quick Sort** (O(N log N)) เรียงลำดับวิชาตามหลักการ Minimum Remaining Values (MRV) เพื่อดันวิชาที่จัดยากขึ้นมาทำก่อน

### 4. 🤖 Auto-Scheduling (จัดตารางอัตโนมัติ)
- **Algorithm:** `Backtracking` (Depth-First Search)
- **การทำงาน:** 
  - **Forward:** ระบบหยิบวิชาจาก Array มาลองวางในช่องเวลา โดยใช้ Bitwise `AND` เช็คการชน ถ้าระบบเจอช่องที่ผู้ใช้ล็อคไว้ (บิตเป็น `1`) ระบบจะข้ามไปหาช่องว่างถัดไปเอง
  - **Backtrack:** หากรันไปจนเจอทางตัน (ไม่มีช่องลง) ระบบจะถอยหลังกลับไปแก้บิตวิชาก่อนหน้าให้เป็น `0` แล้วลองสลับไปลงช่องทางเลือกอื่น

### 5. 🛠️ Post-Tuning (ปรับแก้ตารางหลังจัดเสร็จ)
- **การทำงาน:** แสดงผลตารางที่จัดเสร็จสมบูรณ์ หากผู้ใช้ต้องการลากเปลี่ยนเวลา (Drag & Drop) ระบบจะใช้ Bitwise ตรวจสอบสถานะ หากช่องใหม่ซ้อนทับ ระบบจะแจ้งเตือนและเสนอให้สลับวิชา (Swap) 

### 6. 🔍 Indexing & Search (สร้างดัชนีและค้นหา)
- **Data Structure:** `Binary Search Tree (BST)`
- **การทำงาน:** เมื่อตารางถูกยืนยัน (Save) ข้อมูลทั้งหมดจะถูกนำไปสร้าง BST โดยใช้ "รหัสวิชา" เป็น Key
  - ค้นหาตารางของวิชาได้อย่างรวดเร็วในระดับ O(log N)
  - พิมพ์รายงานตารางสอนเรียงตามรหัสวิชาได้ทันทีผ่าน In-order Traversal

---

## 💻 Tech Stack
- **Language:** C / C++ (แนะนำสำหรับการจัดการ Memory และ Bitmasking)
- **Core Algorithms:** Backtracking, Quick Sort, Binary Tree Traversal, MRV Heuristics

---

## 🚀 Getting Started (การติดตั้งและใช้งาน)

*(รออัปเดตคำสั่งการ Compile และ Run โปรแกรม หลังจากเขียน Source Code เสร็จสิ้น)*

```bash
# Example
git clone https://github.com/your-username/SmartSchedule.git
cd SmartSchedule
make build
./smart_schedule input_data.csv
```

## 🤝 Contributing
โปรเจกต์นี้เปิดรับการมีส่วนร่วม หากคุณมีไอเดียในการปรับปรุง Heuristics สำหรับการจัดตาราง หรือเพิ่มประสิทธิภาพ UI สามารถ Pull Request ได้เลย!
