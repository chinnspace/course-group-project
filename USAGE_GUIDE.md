# 📖 คู่มือการใช้งานระบบจัดตารางสอนอัตโนมัติ (SmartSchedule User Guide)

**SmartSchedule** คือระบบจัดตารางสอนและตารางเรียนอัตโนมัติที่พัฒนาด้วย **Node.js (ES Modules)** โดยออกแบบสถาปัตยกรรมโครงสร้างข้อมูล (Data Structures) และอัลกอริทึม (Algorithms) เพื่อประสิทธิภาพสูงสุดในความซับซ้อนเชิงเวลาและพื้นที่ (Time & Space Complexity) ตามเนื้อหาวิชา **ENE230 Data Structures and Algorithms**

---

## 📑 สารบัญ
1. [โครงสร้างระบบและสถาปัตยกรรม (System Architecture)](#-โครงสร้างระบบและสถาปัตยกรรม)
2. [โครงสร้างไฟล์ในโปรเจกต์ (Project Structure)](#-โครงสร้างไฟล์ในโปรเจกต์)
3. [ความต้องการของระบบและการติดตั้ง (Installation)](#-ความต้องการของระบบและการติดตั้ง)
4. [คำสั่งเริ่มต้นใช้งานอย่างรวดเร็ว (Quick Start)](#-คำสั่งเริ่มต้นใช้งานอย่างรวดเร็ว)
5. [รูปแบบไฟล์ข้อมูลนำเข้า (Input CSV Format)](#-รูปแบบไฟล์ข้อมูลนำเข้า-csv)
6. [คู่มือการใช้งาน REST API Endpoints (API Reference)](#-คู่มือการใช้งาน-rest-api-endpoints)
7. [คู่มือการใช้งานหน้าเว็บ Interactive Web UI (Frontend Guide)](#-คู่มือการใช้งานหน้าเว็บ-interactive-web-ui)
8. [ตัวอย่างการเรียกใช้งาน API ในโค้ด (Code Examples)](#-ตัวอย่างการเรียกใช้งาน-api-ในโค้ด)
9. [การทำงานของแต่ละโมดูลใน `src/` (Module Explanations)](#-การทำงานของแต่ละโมดูลใน-src)
10. [การทดสอบระบบ (Running Unit Tests)](#-การทดสอบระบบ-unit-tests)

---

## 🏗️ โครงสร้างระบบและสถาปัตยกรรม

ระบบแบ่งกระบวนการทำงานออกเป็น 7 ลำดับขั้นหลักตามหลักสูตรวิชา **Data Structures & Algorithms**:

```mermaid
flowchart TD
    A["1. นำเข้าข้อมูล CSV (Subjects & Teachers)"] -->|"สร้าง Node ต่อท้าย O(1)"| B["Singly Linked List"]
    B -->|"วิชาบังคับ isLocked = true"| C["2. Pre-Assignment & Teacher Blocks"]
    C -->|"เซ็ตบิต 64-bit BigInt"| D["Bitmask Timetables (Teacher/Room/Year)"]
    B -->|"วิชาที่เหลือ isLocked = false"| E["3. ย้ายลง Array & MRV QuickSort"]
    E -->|"เรียงลำดับ Fail-first"| F["4. Recursive Backtracking Solver"]
    D <-->|"Bitwise AND เช็คการชน O(1)"| F
    F -->|"ได้ตารางสมบูรณ์"| G["5. สร้างดัชนี BST & Secondary Index"]
    G -->|"ค้นหารายวิชา O(log N)"| H["BST.search(courseId)"]
    G -->|"ดึงตารางรายชั้นปี O(1)"| I["scheduleByYear[yearLevel]"]
    G -->|"Express REST API"| J["6. Web Server (src/server.js)"]
    J <-->|"HTML5 Drag & Drop + Post-Tuning"| K["7. Interactive Web UI (public/)"]
```

| ขั้นตอน | โครงสร้างข้อมูล / อัลกอริทึม | ความซับซ้อนเชิงเวลา (Time Complexity) | หน้าที่ |
| :--- | :--- | :--- | :--- |
| **Phase 1: Import** | Singly Linked List | $O(1)$ ต่อการ Append | รองรับการแตก Section และข้อมูลขนาดใหญ่โดยไม่ต้องจองพื้นที่ล่วงหน้า |
| **Phase 2: Bitmask** | 64-bit Bitmask (`BigInt`) | $O(1)$ ต่อการเช็คและเซ็ตบิต | ตรวจสอบการทับซ้อนของตารางอาจารย์, ห้องเรียน, และชั้นปีพร้อมกัน |
| **Phase 3: Sort & Filter** | QuickSort + MRV Heuristics + Teacher Filter | $O(N \log N)$ | กรองวิชาตามอาจารย์/วิชาที่จัดแล้ว และดันวิชายากขึ้นมาจัดก่อน |
| **Phase 4: Solve** | Recursive Backtracking | $O(S^N)$ (Pruned ด้วย Bitmask) | ลองวางเวลา หากชนหรือตันจะ Backtrack ถอยกลับและล้างบิต |
| **Phase 5: Tuning** | Drag-and-Drop Validation | $O(1)$ | ตรวจสอบความถูกต้องของการย้าย/สลับคาบเรียน พร้อมรายงานสาเหตุที่ชน |
| **Phase 6: Index** | Binary Search Tree + Secondary Index | ค้นหาวิชา $O(\log N)$, ดึงรายชั้นปี $O(1)$ | สร้างดัชนีค้นหาและรายงานผลตารางเรียนทางหน้าจอ |
| **Phase 7: Web UI** | Express.js + HTML5 Drag & Drop | Real-time Web Interface | ให้บริการ REST API และหน้าเว็บโต้ตอบแบบลากวาง |
| **Phase 8: Persistence & Export** | JSON BigInt Serialization + CSV Exporter | $O(N)$ Serialization | บันทึก/กู้คืนสถานะตารางสอน (`BigInt` Safe) และ Export CSV |
| **Phase 9: Input Controls** | CSV Uploader + Pre-Assignment Constraints | $O(1)$ Pre-blocking | อัปโหลด CSV และล็อควิชา/อาจารย์ก่อนรันจัดตาราง |

---

## 📂 โครงสร้างไฟล์ในโปรเจกต์

```text
timetable-scheduler-js/
├── package.json                          # กำหนดค่าโปรเจกต์ (Type: module, scripts: start, server, test)
├── README.md                             # ภาพรวมโปรเจกต์เบื้องต้น
├── USAGE_GUIDE.md                        # คู่มือการใช้งานฉบับสมบูรณ์นี้
├── GITHUB_SETUP.md                       # คู่มือการอัปโหลดโค้ดขึ้น GitHub
├── push_to_github.bat                    # สคริปต์อัตโนมัติอัปโหลดขึ้น GitHub (Windows Batch)
├── push_to_github.ps1                    # สคริปต์อัตโนมัติอัปโหลดขึ้น GitHub (PowerShell)
├── ai_implementation_blueprint_js.md     # แผนแม่บทการพัฒนา Phase 1-10
├── data/
│   ├── sample_subjects_input_database.csv  # ฐานข้อมูลรายวิชา, ชั้นปี, เซกชัน, และการล็อคเวลา
│   └── sample_teachers_input_database.csv  # ฐานข้อมูลเงื่อนไขเวลาที่อาจารย์ไม่ว่าง
├── public/                               # ไฟล์หน้าเว็บ Frontend
│   ├── index.html                        # โครงสร้างหน้าเว็บ แท็บชั้นปี ช่องค้นหา BST, โมดัล Constraints
│   ├── style.css                         # ดีไซน์ตารางเรียน Responsive Grid & Modal UI
│   └── app.js                            # ตรรกะ Frontend: Drag & Drop, API Fetching, Upload & Constraints
├── src/
│   ├── index.js                          # Core Entry Point / API Export และ CLI Runner
│   ├── server.js                         # Express.js REST API Web Server (Upload & Pre-assign endpoints)
│   ├── models/
│   │   ├── Subject.js                    # คลาสโมเดล Subject
│   │   ├── LinkedList.js                 # โครงสร้าง Singly Linked List และ Node
│   │   └── BST.js                        # โครงสร้าง Binary Search Tree และ Secondary Index
│   └── core/
│       ├── bitmaskHelper.js              # ตรรกะบิตมาสก์ BigInt (อาจารย์, ห้อง, ชั้นปี)
│       ├── scheduler.js                  # MRV Sorting, Backtracking, และ validateMove
│       ├── csvParser.js                  # ตัวอ่านและแปลงไฟล์ CSV รองรับการแตกเซกชัน
│       └── exportHelper.js               # ตัวส่งออกไฟล์ CSV และบันทึก/โหลด State (BigInt Safe)
└── tests/                                # ชุดทดสอบ Jest (73 Unit Tests)
    ├── models.test.js                    # Unit Tests สำหรับ Subject, LinkedList, CSV Parser
    ├── bitmask.test.js                   # Unit Tests สำหรับ Bitmask, Collision, Pre-blocking
    ├── scheduler.test.js                 # Unit Tests สำหรับ MRV, Backtracking, validateMove
    ├── bst.test.js                       # Unit Tests สำหรับ BST, Secondary Index, Output
    ├── server.test.js                    # Unit Tests สำหรับ Express REST API
    ├── export.test.js                    # Unit Tests สำหรับ CSV Export และ BigInt Save/Load State
    └── preassign.test.js                 # Unit Tests สำหรับ Upload CSV, Pre-assign Locks & Conflict Detection
```

---

## 💻 ความต้องการของระบบและการติดตั้ง

### สิ่งที่ต้องมีในเครื่อง (Prerequisites)
- **Node.js**: เวอร์ชัน 18.0.0 หรือใหม่กว่า (รองรับ ES Modules)
- **npm**: เวอร์ชัน 9.0.0 หรือใหม่กว่า

### ขั้นตอนการติดตั้ง
1. เปิด Terminal / PowerShell แล้วเข้าไปยังโฟลเดอร์โปรเจกต์:
   ```bash
   cd group-project
   ```
2. ติดตั้ง Dependencies:
   ```bash
   npm install
   ```

---

## ⚡ คำสั่งเริ่มต้นใช้งานอย่างรวดเร็ว (Quick Start)

### 1. เปิดเว็บแอปพลิเคชัน (Interactive Web UI)
```bash
npm run server
```
เปิดเบราว์เซอร์ไปที่: **`http://localhost:3000`**

### 2. สั่งรันระบบจัดตารางสอนผ่าน Console (CLI Pipeline)
พิมพ์คำสั่งเดียว ระบบจะอ่านข้อมูล CSV จัดตารางทั้งหมด และพิมพ์ตารางสอนของชั้นปีที่ 1-4 ออกมา:
```bash
npm start
```
หรือรันผ่าน Node.js โดยตรง:
```bash
node src/index.js
```

### 3. รัน Unit Tests ตรวจสอบความถูกต้องทั้งหมด (60 การทดสอบ)
```bash
npm test
```

---

## 📄 รูปแบบไฟล์ข้อมูลนำเข้า (CSV)

ไฟล์ข้อมูลอยู่ในโฟลเดอร์ `data/` โดยรองรับทั้งการมีเครื่องหมายคำพูด (Quotes) และการตัดช่องว่าง (Whitespace trimming) อัตโนมัติ:

### 1. ไฟล์รายวิชา `data/sample_subjects_input_database.csv`

| ชื่อคอลัมน์ | ชนิดข้อมูล | คำอธิบาย | ตัวอย่าง |
| :--- | :--- | :--- | :--- |
| `CourseID` | String | รหัสวิชา | `ENE210` |
| `CourseName` | String | ชื่อวิชา | `Discrete Mathematics` |
| `TeacherID` | String | รหัสอาจารย์ผู้สอน | `T_Wichai` |
| `Hours` | Integer | จำนวนชั่วโมงเรียนต่อสัปดาห์ (ความยาวคาบ) | `3` |
| `Sections` | Integer | จำนวนเซกชันที่เปิดสอน (**ระบบจะแตก Node ตามจำนวนนี้อัตโนมัติ**) | `2` |
| `YearLevel` | Integer | ระดับชั้นปีของนักศึกษา (1, 2, 3, 4) | `2` |
| `CourseType` | String | ประเภทวิชา (`Compulsory` = วิชาบังคับ, `Department` = วิชาภาค/วิชาเลือก) | `Department` |
| `LockDay` | Integer | วันที่ต้องการล็อคเวลา (0=จันทร์..4=ศุกร์, หากไม่ล็อคให้ใส่ `-1`) | `-1` หรือ `2` |
| `LockStartTime`| Integer | คาบเวลาเริ่มต้นที่ล็อค (0, 4, 8, 12 หรือ `-1` หากไม่ล็อค) | `-1` หรือ `0` |
| `ReqRoom` | String | ห้องเรียนที่กำหนด (เช่น `N18_Room1`, `ComputerLab`, `Field`) | `N18_Room1` |

> [!IMPORTANT]
> **กฎสำคัญ (Crucial Rules):**
> 1. หาก `Sections > 1` (เช่น 2) ตัว Parser จะ Clone วิชาออกมาเป็น Node แยกกัน (`section: 1`, `section: 2`, ...) และเพิ่มลงใน Singly Linked List แต่ละตัว
> 2. หาก `LockDay !== -1` ระบบจะตั้งสถานะ `isLocked = true` ให้อัตโนมัติ

### 2. ไฟล์เวลาไม่ว่างของอาจารย์ `data/sample_teachers_input_database.csv`

| ชื่อคอลัมน์ | ชนิดข้อมูล | คำอธิบาย | ตัวอย่าง |
| :--- | :--- | :--- | :--- |
| `TeacherID` | String | รหัสอาจารย์ | `T_Wichai` |
| `TeacherName`| String | ชื่ออาจารย์ | `Dr. Wichai` |
| `UnavailableDay` | Integer | วันที่ไม่สะดวกสอน (0=จันทร์, 1=อังคาร, 2=พุธ, 3=พฤหัส, 4=ศุกร์) | `4` |
| `UnavailableStartTime` | Integer | คาบเวลาเริ่มต้นที่ไม่ว่าง (เช่น 0, 4, 8, 12) | `0` |
| `UnavailableHours` | Integer | จำนวนชั่วโมงที่ไม่สะดวกสอนติดต่อกัน | `4` |

---

## 🌐 คู่มือการใช้งาน REST API Endpoints

เซิร์ฟเวอร์ Express ให้บริการ REST API ที่พอร์ต `3000`:

| Method | Endpoint | Request Body / Params | คำอธิบาย | ตัวอย่าง Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/schedule/auto` | `{"teacherIds": ["T_Wichai"]}` (Optional) | สั่งรัน Pipeline จัดตารางอัตโนมัติ กรองเฉพาะอาจารย์ที่เลือก (หรือทั้งหมด) พร้อมคง Bitmask จากรอบก่อนหน้า | `{"success": true, "totalSubjects": 11, "scheduledCount": 11, "subjects": [...]}` |
| `GET` | `/api/schedule/year/:year` | `:year` (1–4) | ดึงตารางเรียนของชั้นปีที่ระบุในระดับ $O(1)$ จาก `scheduleByYear` | `{"success": true, "year": 2, "count": 5, "subjects": [...]}` |
| `GET` | `/api/schedule/teacher/:teacherId` | `:teacherId` (เช่น `T_Wichai`) | ดึงตารางสอนของอาจารย์ที่ระบุในระดับ $O(1)$ จาก `scheduleByTeacher` | `{"success": true, "teacherId": "T_Wichai", "count": 3, "subjects": [...]}` |
| `GET` | `/api/teachers` | - | ดึงรายชื่ออาจารย์ทั้งหมดที่มีในระบบพร้อมสถิติคาบไม่ว่าง | `{"success": true, "count": 3, "teachers": [...]}` |
| `POST` | `/api/schedule/move` | `{"courseId": "ENE210", "section": 1, "newDay": 3, "newStartTime": 0, "newRoom": "N18_Room1"}` | ตรวจสอบและย้ายวิชา (Drag & Drop) หากชนจะคืน Error | `{"success": true, "valid": true}` หรือ `{"success": false, "error": "Teacher Collision"}` |
| `GET` | `/api/search/:courseId` | `:courseId` (เช่น `ENE210`) | ค้นหาวิชาและทุกเซกชันผ่าน BST ใน $O(\log N)$ | `{"success": true, "found": true, "courseId": "ENE210", "sections": [...]}` |
| `GET` | `/api/export/csv/:year` | `:year` (1–4 หรือ `all`) | ดาวน์โหลดตารางเรียนเป็นไฟล์ CSV รายปีหรือรวมทุกปี | คืนค่าเป็น Content-Type: `text/csv` และ Attachment Header |
| `POST` | `/api/schedule/save` | - | บันทึกสถานะปัจจุบัน (วิชา + Bitmask strings) ลงไฟล์ JSON | `{"success": true, "message": "Saved", "path": "..."}` |
| `POST` | `/api/schedule/load` | - | กู้คืนสถานะจาก JSON แปลง Bitmask กลับเป็น `BigInt` | `{"success": true, "message": "Loaded", "count": 11}` |
| `POST` | `/api/upload/subjects` | ไฟล์ CSV (`text/csv`, `json`, multipart) | อัปโหลดฐานข้อมูลรายวิชาใหม่ เขียนทับลง `data/subjects.csv` | `{"success": true, "filename": "subjects.csv", "recordsCount": 11}` |
| `POST` | `/api/upload/teachers` | ไฟล์ CSV (`text/csv`, `json`, multipart) | อัปโหลดฐานข้อมูลอาจารย์ใหม่ เขียนทับลง `data/teachers.csv` | `{"success": true, "filename": "teachers.csv", "recordsCount": 4}` |
| `POST` | `/api/preassign/lock` | `{"type": "subject", "courseId": "ENE230", "day": 0, "startTime": 0, "room": "ComputerLab"}` หรือ `{"type": "teacher", "teacherId": "T_Wichai", "day": 1, "startTime": 0, "hours": 4}` | ล็อควิชาบังคับหรือบล็อคเวลาอาจารย์ล่วงหน้าเข้าสู่ Bitmask | `{"success": true, "message": "Course pre-assigned successfully"}` หรือ `{"success": false, "error": "Pre-assignment conflict"}` (409) |
| `GET` | `/api/preassign/locks` | - | ดูรายการเงื่อนไขล็อควิชาและบล็อคเวลาอาจารย์ที่ลงทะเบียนไว้ | `{"success": true, "subjectLocks": [...], "teacherBlocks": [...]}` |
| `POST` | `/api/preassign/clear` | - | ล้างเงื่อนไขการล็อคและบล็อคเวลาทั้งหมด | `{"success": true, "message": "All constraints cleared"}` |

---

## 🖥️ คู่มือการใช้งานหน้าเว็บ Interactive Web UI

เมื่อเปิดหน้าเว็บที่ **`http://localhost:3000`**:

1. **แผงกรองอาจารย์ผู้สอน (Teacher Scheduling Filter):**
   - มีกล่อง Checkbox ให้เลือกอาจารย์แต่ละท่าน พร้อมปุ่ม **"Select All"** และ **"Deselect All"**
   - สามารถเลือกจัดตารางเฉพาะอาจารย์บางท่านได้ โดยระบบจะคงการจองเวลาของวิชาและอาจารย์จากรอบก่อนหน้าไว้ (Incremental Scheduling with Preserved Bitmasks) ก่อนกด **"Run Auto-Schedule"**
2. **การสลับมุมมองตาราง (View Mode Switcher):**
   - **"🎓 By Year Level"**: สลับดูตารางเรียนตามชั้นปี (ปี 1–4) ดึงข้อมูลผ่าน Secondary Index ในระดับ $O(1)$
   - **"👨‍🏫 By Individual Teacher"**: สลับดูตารางสอนรายอาจารย์ผ่านดรอปดาวน์ ดึงข้อมูลจาก `scheduleByTeacher` ในระดับ $O(1)$
3. **การลากและวางเพื่อเปลี่ยนเวลา (HTML5 Drag & Drop):**
   - คลิกค้างที่การ์ดวิชา แล้วลากไปยังช่องวันและเวลาใหม่ที่ต้องการ (ใช้งานได้ทั้งในมุมมองชั้นปีและมุมมองอาจารย์)
   - หากช่องใหม่ **ว่างและไม่ชน**: การ์ดจะย้ายไปยังตำแหน่งใหม่ และมีแจ้งเตือนสีเขียว ✅
   - หากช่องใหม่ **ชนกับเงื่อนไข** (อาจารย์ไม่ว่าง, ห้องซ้ำ, หรือชั้นปีเดียวกันมีเรียน): การ์ดจะดีดกลับที่เดิมทันที พร้อมแบนเนอร์แจ้งเตือนสีแดง ⚠️ ระบุสาเหตุที่ชัดเจน เช่น `'Move Rejected: Teacher Collision'`
4. **การค้นหารายวิชาด่วน ($O(\log N)$ BST Search):**
   - พิมพ์รหัสวิชาในช่อง Search (เช่น `ENE210` หรือ `GEN101`) แล้วกด Enter หรือคลิกปุ่มค้นหา
   - ผลลัพธ์จะแสดงจำนวนเซกชัน วันเวลาที่เรียน อาจารย์ผู้สอน และห้องเรียน พร้อมปุ่ม **"Go to Year X"** เพื่อพาไปยังตารางของชั้นปีนั้นทันที
5. **ปุ่มควบคุมบนแถบ Toolbar:**
   - **"Run Auto-Schedule"**: สั่ง Backtracking จัดตารางอัตโนมัติตามตัวกรองอาจารย์ที่เลือก
   - **"📥 Export CSV"**: ดาวน์โหลดตารางเรียนของชั้นปีที่กำลังดูอยู่เป็นไฟล์ `.csv` ทันที
   - **"💾 Save State"**: บันทึกการจัดตารางปัจจุบัน (รวมทั้งการลากย้ายล่าสุด) เก็บไว้ใน `data/saved_schedule.json`
   - **"📂 Load State"**: โหลดตารางที่เคยบันทึกไว้กลับมาใช้งาน พร้อมกู้คืนโครงสร้าง Bitmask และ BST ทันที
   - **"⚙️ Data & Constraints"**: เปิดหน้าต่างจัดการฐานข้อมูลและข้อจำกัดล่วงหน้า:
     - **อัปโหลด CSV**: อัปโหลดไฟล์ `subjects.csv` และ `teachers.csv` ใหม่เข้าสู่เซิร์ฟเวอร์
     - **Pre-Assign & Block Time**: ล็อควิชาบังคับ (ระบุวัน เวลา ห้อง) หรือบล็อคช่วงเวลาอาจารย์ที่ไม่สะดวกสอนก่อนสั่ง Auto-Schedule

---

## 🛠️ ตัวอย่างการเรียกใช้งาน API ในโค้ด

### ตัวอย่างที่ 1: การจัดตารางอัตโนมัติแบบครบวงจร
```javascript
import {
  parseTeachersCSV,
  parseSubjectsCSV,
  preBlockTeacherUnavailability,
  prepareSubjects,
  solveSchedule,
  BST,
  printTimetableByYear
} from './src/index.js';

// 1. นำเข้าเงื่อนไขอาจารย์และลงบิตมาสก์
const teachers = parseTeachersCSV('data/sample_teachers_input_database.csv');
preBlockTeacherUnavailability(teachers);

// 2. นำเข้ารายวิชาและเตรียมข้อมูล (ล็อควิชาบังคับ + จัดลำดับ MRV)
const subjectsList = parseSubjectsCSV('data/sample_subjects_input_database.csv');
const remainingSubjects = prepareSubjects(subjectsList);

// 3. รันอัลกอริทึมจัดตารางอัตโนมัติ (Recursive Backtracking)
const isSolved = solveSchedule(remainingSubjects);

if (isSolved) {
  // 4. บันทึกลง BST และ Secondary Index
  const bst = new BST();
  for (const subject of subjectsList) {
    bst.insert(subject);
  }

  // 5. แสดงผลตารางเรียนของชั้นปีที่ 2
  printTimetableByYear(2, bst);
}
```

---

### ตัวอย่างที่ 2: การค้นหารายวิชาในระดับ $O(\log N)$ ด้วย BST
```javascript
import { BST } from './src/index.js';

const bst = new BST();
// ... หลังแทรกวิชาทั้งหมดลงใน bst ...

// ค้นหาวิชาด้วยรหัสวิชา (CourseID)
const node = bst.search('ENE230');

if (node) {
  console.log(`พบวิชา: ${node.key}`);
  console.log(`จำนวน Section ทั้งหมด: ${node.subjects.length}`);
  node.subjects.forEach(sec => {
    console.log(`Section ${sec.section}: วันที่ ${sec.assignedDay} คาบที่ ${sec.assignedTime} ห้อง ${sec.reqRoom}`);
  });
} else {
  console.log('ไม่พบรหัสวิชานี้ในระบบ');
}
```

---

### ตัวอย่างที่ 3: การดึงตารางเรียนเฉพาะชั้นปีในระดับ $O(1)$ ผ่าน Secondary Index
```javascript
// ดึง Array ของวิชาของนักศึกษาชั้นปีที่ 2 ได้ทันที ไม่ต้อง Loop วนหา
const year2Subjects = bst.getScheduleByYear(2);

console.log(`ชั้นปีที่ 2 มีวิชาเรียนทั้งหมด ${year2Subjects.length} วิชา`);
year2Subjects.forEach(s => {
  console.log(`- ${s.courseId} (Sec ${s.section}) เรียนวัน ${s.assignedDay} เวลา ${s.assignedTime}`);
});
```

---

### ตัวอย่างที่ 4: การจำลองการลากสลับเวลา (Drag-and-Drop) ด้วย `validateMove`
```javascript
import { validateMove } from './src/index.js';

// ดึงวิชา ENE210 Section 1 ออกมา
const subject = bst.search('ENE210').subjects[0];

// ลองลากไปที่ วันศุกร์ (Day 4) เวลา 00:00
const moveResult = validateMove(subject, 4, 0);

if (!moveResult.success) {
  console.warn(`⚠️ ย้ายวิชาไม่สำเร็จ สาเหตุ: ${moveResult.error}`);
  // บิตมาสก์และสถานะของวิชาจะถูกย้อนกลับ (Revert) เป็นค่าเดิม 100% ป้องกันข้อมูลพัง
} else {
  console.log('✅ ย้ายวิชาสำเร็จ ตารางถูกอัปเดตเรียบร้อย');
}
```

---

### ตัวอย่างที่ 5: การสลับคาบเรียนระหว่าง 2 วิชา (Post-Tuning Swap)
```javascript
import { swapSubjects } from './src/index.js';

const sub1 = bst.search('ENE210').subjects[0];
const sub2 = bst.search('ENE230').subjects[0];

const swapResult = swapSubjects(sub1, sub2);
if (swapResult.success) {
  console.log('✅ สลับเวลาเรียนของทั้ง 2 วิชาเรียบร้อย');
} else {
  console.log(`❌ สลับไม่ได้: ${swapResult.error}`);
}
```

---

## 🔍 การทำงานของแต่ละโมดูลใน `src/`

### 1. `src/models/Subject.js`
เก็บข้อมูลรายละเอียดของวิชา 1 รายการ (หรือ 1 Section) ประกอบด้วย:
- `courseId`, `courseName`, `teacherId`, `section`, `hours`, `yearLevel`, `courseType`
- `isLocked`, `reqDay`, `reqStartTime`, `reqRoom` (ข้อมูลเงื่อนไขที่กำหนดมา)
- `assignedDay`, `assignedTime` (ผลลัพธ์วันที่และเวลาที่ระบบจัดให้)
- เมธอด `.clone(overrides)` สำหรับโคลนเพื่อสร้าง Section ใหม่

### 2. `src/models/LinkedList.js`
Singly Linked List พร้อม Node:
- รองรับการ `.append(data)` ที่ท้ายลิสต์ในระดับ $O(1)$ โดยจำลองพอยน์เตอร์ `tail`
- รองรับการวนลูปแบบ `for...of` ด้วย Generator `[Symbol.iterator]`
- เมธอด `.toArray()`, `.prepend()`, `.find()`, `.clear()`

### 3. `src/core/bitmaskHelper.js`
แกนกลางของการตรวจสอบการชนด้วยเทคนิค Bitmasking:
- **ขนาดตาราง 64 บิตขึ้นไปด้วย `BigInt`**: แต่ละสัปดาห์แบ่งเป็น 5 วัน (วันละ 16 ช่องเวลา) โดยช่องเวลาที่ตำแหน่ง `(day, slot)` จะตรงกับบิต `day * 16 + slot`
- **ตารางสถานะ 3 ชุด**:
  - `teacherTimetable`: Hash Map บันทึกเวลาที่อาจารย์แต่ละท่านไม่ว่างหรือติดสอน
  - `roomTimetable`: Hash Map บันทึกเวลาที่ห้องแต่ละห้องถูกใช้งาน
  - `yearTimetable`: Array ขนาด 5 ช่อง (Index 1-4) บันทึกเวลาที่นักศึกษาชั้นปีนั้นๆ มีเรียน
- **`checkCollision(teacherId, roomId, yearLevel, slotMask)`**: รวมบิต `(tMask | rMask | yMask) & slotMask !== 0n` ใน $O(1)$ เพื่อเช็คว่าชนหรือไม่
- **`assignSlot` & `removeSlot`**: ใช้ Bitwise OR (`|`) ในการจอง และ Bitwise AND NOT (`& ~`) ในการปลดล็อคย้อนสถานะตอน Backtrack

### 4. `src/core/scheduler.js`
- **`prepareSubjects(linkedList, targetTeacherIds = [])`**: วนลูป Singly Linked List ถ้าเป็นวิชาบังคับที่ล็อคเวลาไว้ (`isLocked === true`) จะทำการจองบิตทันที กรองวิชาที่เคยถูกจัดไปแล้วในรอบก่อนหน้าออก (`assignedDay !== -1`) และกรองเฉพาะอาจารย์ตาม `targetTeacherIds` (ถ้ามีการระบุ) ส่วนวิชาที่เหลือจะโอนย้ายลง Array แล้วจัดเรียงด้วย MRV QuickSort
- **`compareMRV(a, b)`**: เรียงวิชาที่จัดยากที่สุดก่อน (Fail-First Principle):
  1. วิชาที่ชั่วโมงยาวกว่าจัดก่อน (`b.hours - a.hours`)
  2. วิชาที่ต้องใช้ห้องแล็บเฉพาะ (`ComputerLab`, `MicroLab`, `Field`) จัดก่อนห้องบรรยายทั่วไป
  3. วิชาที่มีจำนวนช่องเวลาว่างเหลืออยู่น้อยกว่า (MRV) จัดก่อน
- **`solveSchedule(subjectsArray)`**: Recursive Backtracking Algorithm ทดลองวางทีละวิชา หากเจอทางตันจะถอยกลับ (Backtrack) ลบการจองบิต และลองช่องเวลาถัดไป
- **`validateMove` & `swapSubjects`**: สำหรับระบบ Manual UI Drag & Drop ตรวจสอบการชนล่วงหน้าและ Rollback ทันทีหากชน

### 5. `src/models/BST.js`
- **Binary Search Tree**: โครงสร้างต้นไม้ค้นหาทวิภาคที่ใช้ `courseId` เป็น Key ในการจัดเรียง ช่วยให้ค้นหาวิชาและทุก Section ได้ในเวลา $O(\log N)$
- **Secondary Index 1 (`scheduleByYear`)**: อาร์เรย์ที่เก็บการอ้างอิง (Reference) ไปยังออบเจกต์รายวิชาตามชั้นปี (ปี 1–4) ช่วยให้การดึงตารางเรียนเฉพาะปีทำได้ในเวลา $O(1)$ ทันที
- **Secondary Index 2 (`scheduleByTeacher`)**: Hash Map ที่จัดกลุ่มรายวิชาตาม `teacherId` ช่วยให้การดึงตารางสอนของอาจารย์แต่ละท่านทำได้ในเวลา $O(1)$ ทันที
- **`printTimetableByYear(year)`**: จัดรูปแบบและพิมพ์ตารางเรียนแยกตามชั้นปีออกทางคอนโซลอย่างสวยงาม
- **`printTimetableByTeacher(teacherId)`**: จัดรูปแบบและพิมพ์ตารางสอนแยกตามรายอาจารย์ออกทางคอนโซลอย่างสวยงาม

### 6. `src/server.js`
- Express.js HTTP Server ให้บริการ REST API endpoints และโฮสต์ไฟล์หน้าเว็บ `public/`
- จัดการ State ในหน่วยความจำ และเชื่อมโยงการทำงานทุกส่วนผ่าน HTTP

### 7. `src/core/exportHelper.js`
- **`exportScheduleToCSV(yearLevel)`**: แปลงข้อมูลรายวิชาจาก `scheduleByYear` เป็นไฟล์ CSV พร้อมดาวน์โหลด
- **`saveScheduleState(filePath, subjectsList, bitmaskStates)`**: แปลง `BigInt` bitmasks ให้เป็นสตริง (`.toString()`) ป้องกันปัญหา JSON BigInt Serialization และบันทึกลงดิสก์
- **`loadScheduleState(filePath)`**: อ่านไฟล์ JSON และแปลงสตริงบิตมาสก์กลับเป็น `BigInt` พร้อม Rebuild ต้นไม้ BST และ Secondary Index

---

## 🧪 การทดสอบระบบ (Unit Tests)

โปรเจกต์มาพร้อมกับชุดการทดสอบครอบคลุมด้วย Jest จำนวน **83 การทดสอบ** ครอบคลุม 7 ชุดทดสอบ:

```bash
npm test
```

ผลลัพธ์การทดสอบ:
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

## 👥 ข้อมูลโครงงาน
- **วิชา:** ENE230 Data Structures and Algorithms
- **ภาควิชา:** วิศวกรรมอิเล็กทรอนิกส์และโทรคมนาคม (ENE)
- **สถาบัน:** มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าธนบุรี (KMUTT)
- **ระบบ:** SmartSchedule : Hybrid Automated Timetable Generator
