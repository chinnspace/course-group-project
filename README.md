# SmartSchedule — Automated Timetable Scheduler

**SmartSchedule** is a hybrid automated and manual timetable scheduling application built with **Node.js (ES Modules)**, **Express**, and **Electron**. It combines $O(1)$ 2D `BigInt` bitmask collision detection, Minimum Remaining Values (MRV) heuristics, soft-constraint-aware recursive backtracking, and Binary Search Tree (BST) + secondary index lookups, packaged as both a local web app and a standalone Windows desktop installer (`.exe`).

---

## 1. Project Overview & Key Features

- **2D `BigInt` Bitmasking Engine ($O(1)$ Collision Detection):** Tracks weekly occupancy across **Teacher** (`teacherTimetable`) and **Year Level** (`yearTimetable`) dimensions only—no room constraints or room scheduling. Arbitrary-precision `BigInt` bitmasks (`1n << BigInt(day * SLOTS_PER_DAY + slot)`) represent 5 days × 16 slots/day (80 bits/week) without 32-bit integer overflow.
- **Recursive Backtracking with MRV & Soft-Constraint Scoring:**
  - Sorts unlocked courses using `compareMRV` (longer hours first, fewest remaining valid slots first) via QuickSort (`src/core/scheduler.js`).
  - Scores candidate `(day, startTime)` placements via `scoreCandidateSlot` to protect lunch breaks (`12:00–13:00` / `12:30–13:30`), limit consecutive hours without a break (`> 4` consecutive slots), and distribute courses evenly across Monday–Friday.
- **Pre-Assignment Conflict Validation & Joint Sessions:** `preBlockConstraints` (`src/core/bitmaskHelper.js`) validates hard-locked compulsory subjects and teacher unavailabilities before backtracking, throwing descriptive `Pre-assignment conflict` errors on overlaps while allowing `isJointSession: true` sections of the same `courseId` and co-teachers (`coTeachers`) to share a locked slot.
- **Binary Search Tree (BST) & $O(1)$ Secondary Indexes:** `src/models/BST.js` indexes scheduled subjects by `courseId` for $O(\log N)$ course lookups and maintains `scheduleByYear[yearLevel]` and `scheduleByTeacher[teacherId]` for $O(1)$ timetable retrieval.
- **Empty-State Startup, Dynamic CSV Upload & Template Downloads:** The server (`src/server.js`) starts with an empty state (no bundled or auto-loaded sample CSV databases). Users upload their own `teachers.csv` and `subjects.csv` via the UI Data Import Bar (`POST /api/upload`) or download starter formats from `GET /api/templates/:type`.
- **Drag-and-Drop Post-Tuning & Export/Persistence:** Interactive HTML5 drag-and-drop (`POST /api/schedule/move` + `validateMove`) validates moves in real time with automatic rollback on collision (and blocks locked compulsory cards). Supports CSV export (by Year or Teacher), Landscape A4 Print/PDF (`@media print`), and full Workspace save/load (`workspace.json` + browser `localStorage`).
- **Standalone Windows Desktop App (`.exe`):** Packaged via **Electron** (`electron-main.js`) and **electron-builder** (NSIS installer), binding Express on a dynamic OS port (`startServer(0)`) and storing user data in `app.getPath('userData')` (`USER_DATA_PATH`).

---

## 2. Tech Stack & System Architecture

- **Runtime & Language:** Node.js (ES Modules, `"type": "module"`)
- **Desktop Shell & Packaging:** Electron + `electron-builder` (NSIS Windows target)
- **Web Server & REST API:** Express (`^5.3.0`)
- **Frontend:** Vanilla HTML5, CSS3 (Grid/Flexbox + `@media print`), JavaScript (HTML5 Drag-and-Drop, Fetch API, `localStorage`)
- **Data Structures & Algorithms:** `BigInt` 2D Bitmasks, Singly `LinkedList`, `BST` + Secondary Indexes, QuickSort with MRV Heuristics, Soft-Constraint Scoring, Recursive Backtracking
- **Testing:** Jest (`^29.7.0` with `--experimental-vm-modules`)

### Architecture Diagram

```mermaid
flowchart TB
    Electron["electron-main.js<br/>(Electron Main Process & BrowserWindow)"]
    UI["public/ UI<br/>(index.html, style.css, app.js)"]
    Server["src/server.js<br/>(Express REST API & startServer)"]
    Core["src/core/<br/>(csvParser, bitmaskHelper, scheduler, exportHelper)"]
    Models["src/models/<br/>(Subject, LinkedList, BST)"]
    UserData["USER_DATA_PATH/data/<br/>(Cached CSVs & saved_schedule.json)"]

    Electron -->|"Sets USER_DATA_PATH & calls startServer(0)"| Server
    Electron -->|"Loads http://127.0.0.1:port"| UI
    UI <-->|"REST API (Upload, Auto-Schedule, Move, Export, Workspace)"| Server
    Server -->|"Parses, Pre-blocks, Solves, Exports"| Core
    Server -->|"Builds & Queries"| Models
    Core -->|"Instantiates & Updates"| Models
    Server <-->|"Reads/Writes User Data"| UserData
```

### Repository Structure

```text
group-project/
├── package.json                  # Scripts, dependencies, and electron-builder config
├── electron-main.js              # Electron main process (starts Express on dynamic port 0)
├── public/
│   ├── index.html                # Data Import Bar, Teacher Filter, Grid, Constraints Modal
│   ├── style.css                 # Responsive layout, cards, modal, and Landscape A4 @media print
│   └── app.js                    # Drag-and-drop, CSV upload, template links, workspace save/load
├── src/
│   ├── index.js                  # Standalone CLI pipeline entry point & module exports
│   ├── server.js                 # Express server, empty-state init, REST endpoints, startServer()
│   ├── models/
│   │   ├── Subject.js            # Subject model (2D fields, isJointSession, coTeachers, clone)
│   │   ├── LinkedList.js         # Singly Linked List for imported course sections
│   │   └── BST.js                # BST by courseId + scheduleByYear & scheduleByTeacher indexes
│   └── core/
│       ├── bitmaskHelper.js      # 2D BigInt bitmasks (teacherTimetable, yearTimetable), preBlockConstraints
│       ├── scheduler.js          # MRV QuickSort, scoreCandidateSlot, solveSchedule, validateMove
│       ├── csvParser.js          # Strict & standard CSV parsers (parseSubjectsCSVText, parseTeachersCSVText)
│       └── exportHelper.js       # CSV exporter and JSON BigInt state persistence
├── data/                         # Local sample CSV files for CLI / manual testing (not bundled in .exe)
└── tests/                        # Jest unit & integration test suites (7 suites, 100 tests)
```

---

## 3. Installation & Running Modes

### Prerequisites
- **Node.js** v18+ (tested with Node.js ESM)
- **npm**

### Install Dependencies
```bash
npm install
```

### 1. Development Web Mode
Starts the Express server (defaults to `PORT=3000` unless `PORT` is set) with an empty initial state:
```bash
node src/server.js
```
Open `http://localhost:3000` in your browser, then upload `teachers.csv` and `subjects.csv` from the top **CSV Dataset Import & Templates** bar.

### 2. CLI Pipeline Mode
Runs the standalone console pipeline (`src/index.js`) against `data/sample_teachers_input_database.csv` and `data/sample_subjects_input_database.csv` and prints timetables by Year Level and Teacher:
```bash
npm start
```

### 3. Electron Desktop Dev Mode
Launches the Express backend on an OS-assigned dynamic port (`startServer(0)`) inside an Electron `BrowserWindow` (`1280×800`):
```bash
npm run electron:dev
```

### 4. Building Windows Installer (`.exe`)
Builds the NSIS Windows installer without bundling hardcoded `data/` sample CSVs:
```bash
npm run build:exe
```
Output installer location:
```text
dist/SmartSchedule Setup 1.0.0.exe
```

### 5. Running Unit Tests
Runs all 7 Jest test suites (`models`, `bitmask`, `scheduler`, `bst`, `export`, `preassign`, `server`):
```bash
npm test
```

---

## 4. User Guide & CSV Data Format

### Empty-State Upload Workflow
1. On startup, SmartSchedule initializes with an **empty schedule** (`0` teachers, `0` subjects, `0n` bitmasks, empty BST). Querying `GET /api/schedule/year/:year` or `GET /api/schedule/teacher/:teacherId` returns `[]`, and `POST /api/schedule/auto` returns `400` (`"Please upload teachers and subjects CSV files first."`) until datasets are uploaded.
2. In the UI **CSV Dataset Import & Templates** bar (or empty-state banner):
   - Optionally click **Download Sample CSV Templates** (`GET /api/templates/teachers` or `GET /api/templates/subjects`) to obtain valid starter files.
   - Select your `teachers.csv` and `subjects.csv` files and click **Upload & Load Data** (uploads to `POST /api/upload` together or sequentially).
   - The server strictly validates headers, field ranges, and locked pre-assignment conflicts (`preBlockConstraints`), returning descriptive `400` errors on invalid files without crashing.
   - Once loaded, status badges update (e.g., `Teachers: Loaded (N)` / `Subjects: Loaded (M)`), and the timetable grid renders automatically.
3. From the toolbar, you can:
   - Filter teachers and click **Run Auto-Schedule** (`POST /api/schedule/auto`).
   - Switch between **By Year Level (1–4)** and **By Individual Teacher**, or search courses via BST (`GET /api/search/:courseId`).
   - Drag and drop unlocked (blue) course cards to move slots; locked compulsory (yellow) cards cannot be moved.
   - Export **CSV** (current Year or Teacher view), **Print / Save PDF** (Landscape A4), or **Save / Load Workspace** (`workspace.json` + browser `localStorage`).

### Time Slot Mapping (30-Minute Backend Bitmask Grid)
- **Days (`0–4`):** `0` = Monday, `1` = Tuesday, `2` = Wednesday, `3` = Thursday, `4` = Friday.
- **Slots (`0–15`):** Each day has **16 consecutive 30-minute slots** starting at `08:00`:

| Slot Index | Start Time | Slot Index | Start Time |
| :---: | :---: | :---: | :---: |
| `0` | `08:00` | `8` | `12:00` |
| `1` | `08:30` | `9` | `12:30` |
| `2` | `09:00` | `10` | `13:00` |
| `3` | `09:30` | `11` | `13:30` |
| `4` | `10:00` | `12` | `14:00` |
| `5` | `10:30` | `13` | `14:30` |
| `6` | `11:00` | `14` | `15:00` |
| `7` | `11:30` | `15` | `15:30` |

### `teachers.csv` Format

Required header:
```csv
TeacherID,TeacherName,UnavailableDay,UnavailableStartTime,UnavailableHours
```

| Column | Type | Valid Values / Notes |
| :--- | :--- | :--- |
| `TeacherID` | `string` | Required, trimmed identifier (e.g. `T_Smith`) |
| `TeacherName` | `string` | Display name of the instructor (e.g. `Dr. Smith`) |
| `UnavailableDay` | `integer` | Day index `0` (Mon) to `4` (Fri) |
| `UnavailableStartTime` | `integer` | Starting slot index `0` to `15` |
| `UnavailableHours` | `integer` | Duration in slots (`>= 0`, `UnavailableStartTime + UnavailableHours <= 16`) |

Example:
```csv
TeacherID,TeacherName,UnavailableDay,UnavailableStartTime,UnavailableHours
T_Smith,Dr. Smith,0,0,4
T_Lee,Prof. Lee,2,8,2
```

### `subjects.csv` Format

Required header:
```csv
CourseID,CourseName,TeacherID,Hours,Sections,YearLevel,CourseType,LockDay,LockStartTime
```
Optional columns supported at the end: `IsJointSession,CoTeachers`.

| Column | Type | Valid Values / Notes |
| :--- | :--- | :--- |
| `CourseID` | `string` | Required course code (e.g. `MTH101`) |
| `CourseName` | `string` | Course title (e.g. `Calculus I`) |
| `TeacherID` | `string` | Required primary instructor ID (must match `teachers.csv` if unavailable blocks exist) |
| `Hours` | `integer` | Duration in slots, `1` to `16` (e.g. `3` = 1 hr 30 min on 30-min grid) |
| `Sections` | `integer` | Number of sections (`>= 1`); each section is instantiated as an independent `Subject` node |
| `YearLevel` | `integer` | Student cohort year `1` to `4` |
| `CourseType` | `string` | `Compulsory` or `Department` |
| `LockDay` | `integer` | `-1` for auto-scheduled, or `0–4` to hard-lock day (`isLocked = true`) |
| `LockStartTime` | `integer` | `-1` for auto-scheduled, or `0–15` (`LockStartTime + Hours <= 16` when locked) |
| `IsJointSession` *(optional)* | `boolean` | `true` / `false` (default `false`); allows multiple sections of the same `CourseID` to share a locked slot |
| `CoTeachers` *(optional)* | `string` | Semicolon-separated additional teacher IDs (e.g. `T_A;T_B`, default `[]`) |

Example:
```csv
CourseID,CourseName,TeacherID,Hours,Sections,YearLevel,CourseType,LockDay,LockStartTime,IsJointSession,CoTeachers
MTH101,Calculus I,T_Smith,3,1,1,Compulsory,0,4,false,
CS201,Data Structures,T_Lee,3,2,2,Department,-1,-1,false,T_Smith
```

---

## 5. Documentation

- **[User Guide (docs/USER_GUIDE.md)](docs/USER_GUIDE.md)** — End-user manual for the desktop app (CSV preparation, uploading, Teacher Filter batch scheduling, Drag-and-Drop, export, and troubleshooting).
- **[Architecture & Algorithms (docs/ARCHITECTURE.md)](docs/ARCHITECTURE.md)** — Deep dive into `Subject`, `LinkedList`, `BST` + secondary indexes, 2D `BigInt` bitmasking, `preBlockConstraints`, MRV heuristics, and recursive backtracking.
- **[REST API Reference (docs/API_DOCS.md)](docs/API_DOCS.md)** — Complete specification of all Express endpoints, request payloads, success responses, and `400`/`404`/`409` error handling.
