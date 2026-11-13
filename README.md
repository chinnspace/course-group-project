# 🏫 SmartSchedule : Hybrid Automated Timetable Generator

**SmartSchedule** คือระบบจัดตารางสอนและตารางเรียนอัตโนมัติ (Automated Timetable Scheduler) พัฒนาด้วย **Node.js (ES Modules)** ที่ผสมผสานการทำงานระหว่าง **ระบบจัดอัตโนมัติ (Automate)** และ **ระบบจัดการด้วยมือ (Manual/Hybrid Drag & Drop)** โดยออกแบบโครงสร้างข้อมูล (Data Structures) และอัลกอริทึม (Algorithms) ให้มีประสิทธิภาพสูงสุดในระดับ $O(1)$ และ $O(\log N)$

---

## ✨ Features (คุณสมบัติเด่น)

- **🚀 High-Speed Collision Detection ($O(1)$):** ตรวจสอบการทับซ้อนของตารางเรียนอาจารย์, ห้องเรียน, และชั้นปีพร้อมกันในระดับ $O(1)$ ด้วยเทคนิค **64-bit Bitmasking (`BigInt`)**
- **🧠 MRV Heuristics:** จัดเรียงความสำคัญของวิชาอัตโนมัติด้วยหลักการ Minimum Remaining Values / Fail-First ดันวิชาที่จัดยาก (ชั่วโมงยาว/ห้องแล็บเฉพาะ) ขึ้นมาจัดก่อน
- **⚙️ Hybrid Scheduling:**
  - **Pre-Assignment:** ล็อคเวลาและห้องเรียนสำหรับวิชาบังคับล่วงหน้า
  - **Auto-Fill:** ระบบ Backtracking จัดตารางส่วนที่เหลืออัตโนมัติโดยหลบหลีกเวลาที่ถูกล็อคและเวลาไม่ว่างของอาจารย์
  - **Post-Tuning (Drag & Drop):** ผู้ใช้สามารถลากสลับวิชาบนหน้าเว็บได้แบบ Real-time พร้อมระบบแจ้งเตือนและ Rollback อัตโนมัติหากเกิดการชน (Teacher/Room/Year Collision)
- **🔍 O(log N) Fast BST Search:** ค้นหารายวิชาและดึงข้อมูลทุกเซกชันได้อย่างรวดเร็วด้วย **Binary Search Tree**
- **⚡ O(1) Dual Secondary Indexing:** ดึงตารางเรียนเฉพาะชั้นปี (ปี 1–4) ผ่าน `scheduleByYear` และดึงตารางสอนเฉพาะรายอาจารย์ผ่าน `scheduleByTeacher` ในเวลา $O(1)$ ทันที
- **🌐 Interactive Web UI & View Mode Toggle:** แสดงตารางเรียนจันทร์–ศุกร์ สลับมุมมองได้ทั้งแบบรายชั้นปี (ปี 1–4) หรือรายอาจารย์ผู้สอน พร้อมแผงคัดกรองอาจารย์ (Teacher Filter Panel) และรองรับการลากวาง (HTML5 Drag & Drop) ตรวจจับการชนแบบ Real-time
- **💾 State Persistence & CSV Export:** บันทึกและโหลดสถานะตารางสอนด้วย `BigInt` serialization (`data/saved_schedule.json`) พร้อมส่งออกตารางเรียนเป็นไฟล์ CSV รายปีหรือรวมทุกชั้นปี
- **🎛️ Advanced Input & Pre-Assignment Controls:** อัปโหลดไฟล์ CSV รายวิชา/อาจารย์ (`subjects.csv` / `teachers.csv`) จากหน้าเว็บโดยตรง พร้อมแผงตั้งค่าล็อควิชาบังคับและบล็อคเวลาอาจารย์ล่วงหน้าเข้าสู่ Bitmask ก่อนกด Auto-Schedule

---

## 🏗️ System Architecture & Workflow

ระบบทำงานผ่าน 7 ขั้นตอนหลัก โดยเลือกใช้โครงสร้างข้อมูลที่เหมาะสมที่สุด (Right Tool for the Right Job) ในแต่ละช่วงเวลา:

```mermaid
flowchart TD
    A["1. นำเข้าข้อมูล CSV (Subjects & Teachers)"] -->|"สร้าง Node ต่อท้าย O(1)"| B["Singly Linked List"]
    B -->|"วิชาบังคับ isLocked = true"| C["2. Pre-Assignment & Teacher Blocks"]
    C -->|"เซ็ตบิต 64-bit BigInt"| D["Bitmask Timetables (Teacher/Room/Year)"]
    B -->|"วิชาที่เหลือ isLocked = false"| E["3. ย้ายลง Array & MRV QuickSort"]
    E -->|"เรียงลำดับ Fail-first"| F["4. Recursive Backtracking Solver"]
    D <-->|"Bitwise AND เช็คการชน O(1)"| F
    F -->|"ได้ตารางสมบูรณ์"| G["5. สร้างดัชนี BST & Secondary Indexes"]
    G -->|"ค้นหารายวิชา O(log N)"| H["BST.search(courseId)"]
    G -->|"ดึงตารางรายชั้นปี O(1)"| I["scheduleByYear[yearLevel]"]
    G -->|"ดึงตารางรายอาจารย์ O(1)"| I2["scheduleByTeacher[teacherId]"]
    G -->|"Express REST API"| J["6. Web Server (src/server.js)"]
    J <-->|"HTML5 Drag & Drop + Post-Tuning"| K["7. Interactive Web UI (public/)"]
```

| ขั้นตอน | โครงสร้างข้อมูล / อัลกอริทึม | ความซับซ้อน (Time Complexity) | หน้าที่ |
| :--- | :--- | :--- | :--- |
| **Phase 1: Import** | Singly Linked List | $O(1)$ Insertion | แตก Section และรองรับข้อมูลขนาดใหญ่โดยไม่ต้องจองหน่วยความจำล่วงหน้า |
| **Phase 2: Bitmask** | 64-bit Bitmask (`BigInt`) | $O(1)$ Collision Check | ตรวจสอบการชนของอาจารย์, ห้องเรียน, และชั้นปีพร้อมกัน |
| **Phase 3: Sort & Filter** | QuickSort + MRV Heuristics + Teacher Filter | $O(N \log N)$ | กรองวิชาตามอาจารย์/วิชาที่จัดแล้ว และจัดเรียงวิชายากขึ้นมาทำก่อน |
| **Phase 4: Solve** | Recursive Backtracking | $O(S^N)$ (Pruned) | ลองวางเวลา หากชนจะ Backtrack ย้อนกลับและล้างบิต |
| **Phase 5: Tuning** | Drag-and-Drop Validation | $O(1)$ | ตรวจสอบความถูกต้องของการย้าย/สลับคาบเรียน พร้อม Rollback |
| **Phase 6: Index** | Binary Search Tree + 2 Secondary Indexes | ค้นหา $O(\log N)$, ดึงชั้นปี/อาจารย์ $O(1)$ | สร้างดัชนีสืบค้นรหัสวิชา และดึงข้อมูลตารางแยกตามชั้นปีและรายอาจารย์ |
| **Phase 7: Web UI** | Express.js + HTML5 Drag & Drop | Real-time | ให้บริการ REST API และหน้าเว็บอินเตอร์แอคทีฟ |
| **Phase 8: Persistence & Export** | JSON BigInt Serialization + CSV Exporter | $O(N)$ Serialization | บันทึก/กู้คืนสถานะตารางสอน (`BigInt` Safe) และ Export CSV |
| **Phase 9: Input & Pre-Assign** | CSV Uploader + Pre-Assignment Constraints | $O(1)$ Constraint Check | อัปโหลดฐานข้อมูล CSV ใหม่ และล็อควิชา/อาจารย์ก่อนรันจัดตาราง |

---

## 📂 โครงสร้างโฟลเดอร์โปรเจกต์ (Project Structure)

```text
timetable-scheduler-js/
├── package.json                          # กำหนดค่าโปรเจกต์ (Type: module, scripts: start, server, test)
├── README.md                             # ภาพรวมโปรเจกต์และคำแนะนำเบื้องต้น
├── USAGE_GUIDE.md                        # คู่มือการใช้งานฉบับสมบูรณ์ (ภาษาไทย)
├── GITHUB_SETUP.md                       # คำแนะนำการอัปโหลดโค้ดขึ้น GitHub
├── push_to_github.bat                    # สคริปต์อัตโนมัติสำหรับอัปโหลดขึ้น GitHub (Windows Batch)
├── push_to_github.ps1                    # สคริปต์อัตโนมัติสำหรับอัปโหลดขึ้น GitHub (PowerShell)
├── ai_implementation_blueprint_js.md     # แผนแม่บทการพัฒนา Phase 1 ถึง Phase 10
├── data/
│   ├── sample_subjects_input_database.csv  # ฐานข้อมูลรายวิชา, ชั้นปี, เซกชัน, และการล็อคเวลา
│   └── sample_teachers_input_database.csv  # ฐานข้อมูลเงื่อนไขเวลาที่อาจารย์ไม่ว่าง
├── public/                               # ไฟล์ส่วนหน้าเว็บ (Frontend UI)
│   ├── index.html                        # หน้าต่างตารางเรียน, แถบสลับชั้นปี, ช่องค้นหา BST, โมดัล Constraints
│   ├── style.css                         # รูปแบบหน้าเว็บ Responsive & Modern Grid & Modal UI
│   └── app.js                            # ตรรกะ Frontend: Drag & Drop, API Fetching, File Upload & Locks
├── src/
│   ├── index.js                          # Core Entry Point / API Export และ CLI Runner
│   ├── server.js                         # Express.js REST API Web Server (Upload & Pre-assign endpoints)
│   ├── models/
│   │   ├── Subject.js                    # คลาสโมเดล Subject (พร้อมเมธอด .clone())
│   │   ├── LinkedList.js                 # Singly Linked List และ Node สำหรับการแตก Section
│   │   └── BST.js                        # Binary Search Tree (O(log n)) และ Secondary Index (O(1))
│   └── core/
│       ├── bitmaskHelper.js              # ตรรกะบิตมาสก์ BigInt (อาจารย์, ห้อง, ชั้นปี)
│       ├── scheduler.js                  # MRV Sorting, Backtracking Solver, และ validateMove
│       ├── csvParser.js                  # Parser อ่านและแปลงไฟล์ CSV รองรับการแตก Section
│       └── exportHelper.js               # CSV Exporter และ State Persistence (BigInt Safe)
└── tests/                                # ชุดทดสอบ Jest (73 Unit Tests ผ่าน 100%)
    ├── models.test.js                    # ทดสอบ Subject, LinkedList, CSV Parser
    ├── bitmask.test.js                   # ทดสอบ Bitmask, Collision, Pre-blocking
    ├── scheduler.test.js                 # ทดสอบ MRV, Backtracking Solver, validateMove
    ├── bst.test.js                       # ทดสอบ BST Invariant, Search O(log n), Output
    ├── server.test.js                    # ทดสอบ Express REST API Endpoints
    ├── export.test.js                    # ทดสอบ CSV Export และ BigInt Save/Load State
    └── preassign.test.js                 # ทดสอบ Upload CSV, Pre-assign Locks & Conflict Detection
```

---

## 💻 Tech Stack
- **Language & Runtime:** JavaScript / Node.js (ES Modules, Node v18+)
- **Web Framework:** Express.js
- **Data Structures:** Singly Linked List, 64-bit Bitmask (`BigInt`), Dynamic Array, Binary Search Tree (BST), Secondary Index Array
- **Core Algorithms:** Recursive Backtracking (DFS), QuickSort ($O(N \log N)$), Minimum Remaining Values (MRV) Heuristics, In-order Traversal
- **Testing Framework:** Jest (`--experimental-vm-modules`)

---

## 🚀 Getting Started (การติดตั้งและใช้งาน)

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. เปิดใช้งานหน้าเว็บ Interactive Web UI (แนะนำ)
```bash
npm run server
```
เปิดเบราว์เซอร์ไปที่: **`http://localhost:3000`**
- สามารถสลับแท็บดูตารางเรียนของชั้นปีที่ 1, 2, 3, 4 ได้ทันที
- ทดลองลากและวางการ์ดรายวิชา (Drag & Drop) เพื่อทดสอบระบบตรวจจับเวลาชนแบบ Real-time
- ทดลองพิมพ์ค้นหารหัสวิชาในช่อง Search เพื่อทดสอบ $O(\log N)$ BST Search

### 3. รันระบบจัดตารางสอนผ่าน Console (CLI Pipeline)
```bash
npm start
```
หรือรันผ่าน Node.js:
```bash
node src/index.js
```

### 4. รัน Unit Tests ทั้งหมด (ครอบคลุม 75 การทดสอบ)
```bash
npm test
```

---

## 🧪 ผลลัพธ์การรัน Unit Tests

```text
PASS tests/server.test.js
PASS tests/export.test.js
PASS tests/preassign.test.js
PASS tests/bst.test.js
PASS tests/models.test.js
PASS tests/scheduler.test.js
PASS tests/bitmask.test.js

Test Suites: 7 passed, 7 total
Tests:       83 passed, 83 total
Snapshots:   0 total
Time:        1.74 s
Ran all test suites.
```

---

## 📖 เอกสารอ่านเพิ่มเติม
- **[USAGE_GUIDE.md](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/USAGE_GUIDE.md)**: คู่มือการใช้งานอย่างละเอียด สเปกไฟล์ CSV, คู่มือ REST API, และตัวอย่างโค้ด
- **[GITHUB_SETUP.md](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/GITHUB_SETUP.md)**: ขั้นตอนการอัปโหลดโค้ดขึ้น GitHub Repository
- **[ai_implementation_blueprint_js.md](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/ai_implementation_blueprint_js.md)**: แผนแม่บทการพัฒนาโครงงาน

---

## 👥 ข้อมูลโครงงาน
- **วิชา:** ENE230 Data Structures and Algorithms
- **ภาควิชา:** วิศวกรรมอิเล็กทรอนิกส์และโทรคมนาคม (ENE)
- **คณะ:** วิศวกรรมศาสตร์
- **สถาบัน:** มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าธนบุรี (KMUTT)
