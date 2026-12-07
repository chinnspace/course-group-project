# AI Implementation Blueprint: Automated Timetable Scheduler (JavaScript Edition)

**Tech Stack:** Node.js (ES Modules), Express, Electron, Jest (Unit & API Testing)  
**Core Concepts:** Singly Linked List, 2D `BigInt` Bitmasking (Teacher & Year Level), QuickSort + MRV Heuristics, Soft-Constraint Scoring, Recursive Backtracking, Binary Search Tree (BST) + Secondary Indexes, Desktop Packaging (`electron-builder`)

---

## 📂 Project Structure
```text
group-project/
├── package.json                  # ES Module config, scripts (start, server, test, electron:dev, build:exe) & electron-builder config
├── electron-main.js              # Electron main process (sets USER_DATA_PATH, calls startServer(0), opens BrowserWindow)
├── README.md                     # Project overview, architecture, install/run modes, CSV format
├── docs/
│   ├── ARCHITECTURE.md           # Deep dive into models, 2D BigInt bitmasks, MRV, soft constraints, backtracking
│   ├── API_DOCS.md               # Complete REST API specification for src/server.js
│   └── USER_GUIDE.md             # End-user desktop manual (CSV workflow, drag-and-drop, troubleshooting)
├── public/
│   ├── index.html                # Data Import Bar, Teacher Filter, Timetable Grid, Constraints Modal
│   ├── style.css                 # Responsive styling, locked/unlocked cards, Landscape A4 @media print
│   └── app.js                    # Empty-state UX, CSV upload, templates, Drag & Drop, workspace persistence
├── src/
│   ├── index.js                  # CLI pipeline entry point & public library exports
│   ├── server.js                 # Express REST API server, empty startup state, strict CSV validation, startServer()
│   ├── models/                   # Data Structures (Subject, LinkedList, BST)
│   └── core/                     # Core Engine (bitmaskHelper, scheduler, csvParser, exportHelper)
├── data/                         # Local sample CSVs for CLI testing (NOT bundled into Electron .exe)
└── tests/                        # Jest Test Suites (7 suites)
    ├── models.test.js
    ├── bitmask.test.js
    ├── scheduler.test.js
    ├── bst.test.js
    ├── export.test.js
    ├── preassign.test.js
    └── server.test.js
```

---

## 🚀 Implemented Phases & Specifications

### 🟦 Phase 1: Data Models, LinkedList, and CSV Parser
- **`src/models/Subject.js`**:
  - Properties: `courseId`, `courseName`, `teacherId`, `section`, `hours`, `yearLevel`, `courseType` (`'Compulsory'` or `'Department'`), `isLocked`, `reqDay`, `reqStartTime`, `assignedDay`, `assignedTime`, `isJointSession` (default `false`), `coTeachers` (`string[]`, default `[]`).
  - Methods: `getAllTeachers()` (deduplicated union of `teacherId` and `coTeachers`), `clone(overrides)` (deep-copies `coTeachers`).
  - Normalizes `courseId`, `courseName`, and `teacherId` via `.trim()`.
- **`src/models/LinkedList.js`**:
  - `Node` and `LinkedList` (`head`, `tail`, `size`) with $O(1)$ `append`, `prepend`, `find`, `toArray`, `clear`, and `[Symbol.iterator]`.
- **`src/core/csvParser.js`**:
  - `parseCSVText(csvText)`
  - `parseSubjectsCSVText(fileContent, { strict })` & `parseSubjectsCSV(filePath)`: clones `Sections > 1` into independent `new Subject(...)` instances (`section: 1..N`), sets `isLocked = lockDay !== -1`, parses `IsJointSession` and semicolon-separated `CoTeachers`, and enforces strict bounds/header validation when `strict: true`.
  - `parseTeachersCSVText(fileContent, { strict })` & `parseTeachersCSV(filePath)`: parses teacher unavailability rows and validates day (`0..4`) and slot (`0..15`, `start + hours <= 16`) bounds when `strict: true`.

---

### 🟦 Phase 2: 2D `BigInt` Bitmasking & Pre-Assignment Validation
- **`src/core/bitmaskHelper.js`**:
  - Constants: `SLOTS_PER_DAY = 16` (30-minute slots from `08:00` to `16:00`), `TOTAL_DAYS = 5` (80 weekly bits).
  - 2D State Trackers (no room bitmasks):
    - `teacherTimetable`: `{ [teacherId: string]: BigInt }`
    - `yearTimetable`: `BigInt[5]` (indices `1..4` for year levels `1..4`)
  - Key Functions:
    - `normalizeTeacherId(teacherId)` & `findTeacherKey(teacherId)`
    - `getSubjectTeachers(input)` (returns primary `teacherId` + `coTeachers`)
    - `createSlotMask(day, startTime, hours = 1, slotsPerDay = SLOTS_PER_DAY)` using strict `BigInt` shifts (`1n << BigInt(bitPos)`) to prevent 32-bit overflow past bit 31.
    - `preBlockTeacherUnavailability(unavailabilityList)`
    - `preBlockConstraints(subjectsOrConstraints, maybeTeachersOrSubjects)`: blocks teacher unavailabilities and reserves `isLocked === true` subjects; runs collision checks **before** `assignSlot` and throws `Pre-assignment conflict for <courseId> Sec <section>: Teacher or Year collision` on conflicts, while allowing `isJointSession === true` sections of the same `courseId` to share their exact `(LockDay, LockStartTime)` without throwing.
    - `checkCollision(teacherIdOrSubject, yearLevelOrSlotMask, slotMask)`
    - `getCollisionDetails(teacherIdOrSubject, yearLevelOrSlotMask, slotMask)` (`'Teacher Collision'`, `'Year Collision'`, or `null`)
    - `assignSlot(teacherIdOrSubject, yearLevelOrSlotMask, slotMask)`
    - `removeSlot(teacherIdOrSubject, yearLevelOrSlotMask, slotMask)`

---

### 🟦 Phase 3: Sorting, Filtering, and Preparation (MRV Heuristics)
- **`src/core/scheduler.js`**:
  - `getRemainingValidSlotsCount(subject, slotsPerDay, totalDays)`: counts collision-free slots across `teacherTimetable` (including `coTeachers`) and `yearTimetable`.
  - `compareMRV(a, b)` & `quickSort(arr, comparator)`: orders longer `hours` first, then fewest valid remaining slots, then deterministic `courseId`/`section` tie-break.
  - `prepareSubjects(linkedList, targetTeacherIds = [], comparator = compareMRV)`: reserves `isLocked` subjects, preserves & re-reserves already-assigned subjects from previous batches, filters by `targetTeacherIds` (checking both `teacherId` and `coTeachers`), and sorts remaining subjects by MRV.

---

### 🟦 Phase 4: Soft-Constraint Scoring & Recursive Backtracking
- **`src/core/scheduler.js`**:
  - `scoreCandidateSlot(subject, day, startTime, options)`: scores valid `(day, startTime)` slots using:
    1. **Lunch Break Protection:** Penalizes slots overlapping `12:00–13:00` (slots `8, 9` in 30-min grid) and `12:30–13:30` (slot `10` / UI slot `4`), falling back to lunch only if no other slots exist.
    2. **Consecutive Hours Limit:** Uses `getMaxConsecutiveBits` to penalize schedules exceeding 4 consecutive slots without a break for teachers or year levels.
    3. **Weekly Distribution:** Uses `countSetBits` to penalize already-loaded days, spreading courses evenly across Monday–Friday.
  - `solveSchedule(subjectsArray, index = 0, options = {})`: invokes `preBlockConstraints` at `index === 0`, gathers collision-free candidates, sorts descending by `scoreCandidateSlot`, assigns via `assignSlot(subject, slotMask)`, recurses, and backtracks via `removeSlot(subject, slotMask)`.

---

### 🟦 Phase 5: Post-Tuning Validation (Drag-and-Drop & Swap)
- **`src/core/scheduler.js`**:
  - `validateMove(subject, newDay, newStartTime, options)`: enforces hard-lock guard (`if (subject.isLocked) return { valid: false, success: false, error: 'Cannot move a locked compulsory subject.' }`), validates bounds, temporarily clears the old slot mask, checks 2D collisions across `teacherId`, `coTeachers`, and `yearLevel` via `getCollisionDetails`, and either commits or reverts.
  - `swapSubjects(subjectA, subjectB, options)`: atomically swaps two subjects' slots and reverts both if either collides.

---

### 🟦 Phase 6: Indexing (`BST`) & Secondary Indexes
- **`src/models/BST.js`**:
  - `BST` keyed by `courseId` ($O(\log C)$ `search` / `find`, $O(N)$ `inOrderTraversal`).
  - Dual $O(1)$ Secondary Indexes updated on `insert(subject)`:
    - `scheduleByYear[yearLevel]`
    - `scheduleByTeacher[teacherId]` (indexes both primary `teacherId` and `coTeachers`)
  - Console formatters: `printTimetableByYear(year)` and `printTimetableByTeacher(teacherId)`.

---

### 🟦 Phase 7–9: Express REST API, Empty-State CSV Upload, Templates, Export & Persistence
- **`src/server.js`**:
  - Starts with an **empty state** (does **not** auto-load `data/sample_*.csv` on startup or in `startServer()`).
  - Resolves `public/` via `fileURLToPath(import.meta.url)` (`app.asar`-safe) and stores optional uploaded/saved files under `getWritableDataDir()` (`process.env.USER_DATA_PATH/data` in Electron).
  - Exports `startServer(port = 0)` returning `Promise<{ server, port }>` for dynamic OS port binding.
  - REST Endpoints:
    - `GET /api/templates/:type` (`teachers` | `subjects`) — downloadable CSV starter templates.
    - `POST /api/upload` — unified multipart/JSON/CSV upload (`teachers.csv` and/or `subjects.csv` together or sequentially), strict `csvParser` + `preBlockConstraints` validation, rollback on `400` error, and immediate schedule/BST reload.
    - `POST /api/upload/subjects`, `POST /api/upload/teachers`, `GET /api/upload/status`
    - `POST /api/schedule/auto` (returns `400` if no dataset is loaded)
    - `GET /api/schedule/year/:year`, `GET /api/schedule/teacher/:teacherId`, `GET /api/teachers` (cleanly return `[]` when empty)
    - `POST /api/schedule/move`, `GET /api/search/:courseId`
    - `POST /api/preassign/lock`, `GET /api/preassign/locks`, `POST /api/preassign/clear`
    - `GET /api/export/csv/:year`, `GET /api/export/csv/teacher/:teacherId`
    - `GET /api/workspace/export`, `POST /api/workspace/load`, `POST /api/schedule/save`, `POST /api/schedule/load`
- **`public/` (`index.html`, `style.css`, `app.js`)**:
  - Prominent **CSV Dataset Import & Templates** bar + Empty State banner with template links and `Teachers: Loaded (N)` / `Subjects: Loaded (M)` status badges.
  - Teacher Filter Panel, Year/Teacher View Mode toggle, HTML5 Drag-and-Drop (locked cards `draggable="false"` with 🔒), Landscape A4 `@media print` PDF support, CSV Export (Year or Teacher), and `workspace.json` + `localStorage` Save/Load.

---

### 🟦 Phase 10: Electron Desktop App & Windows Installer Packaging
- **`electron-main.js`**:
  - ES Module Electron entry (`import { app, BrowserWindow } from 'electron'`).
  - Sets `process.env.USER_DATA_PATH = app.getPath('userData')`, calls `await startServer(0)`, opens a `1280x800` `BrowserWindow` (`autoHideMenuBar: true`) at `http://127.0.0.1:${port}`, and gracefully closes Express on `window-all-closed` / `before-quit`.
- **`package.json`**:
  - `"main": "electron-main.js"`
  - Scripts: `"electron:dev": "electron ."`, `"build:exe": "electron-builder --win nsis"`
  - `"build"` block with `appId: "com.smartschedule.app"`, `productName: "SmartSchedule"`, `files: ["src/**/*", "public/**/*", "electron-main.js", "package.json"]`, `win: { target: "nsis" }`, `nsis: { oneClick: false, allowToChangeInstallationDirectory: true }`, and **no** `extraResources` sample database bundling.
