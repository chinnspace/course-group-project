# AI Implementation Blueprint: Automated Timetable Scheduler (JavaScript Edition)

**Tech Stack:** Node.js (ES Modules), JavaScript (Vanilla), Jest (for Unit Testing)
**Core Concepts:** Linked List, Array, Binary Search Tree (BST), Backtracking Algorithm, Bitmasking (using `BigInt`)

## 📂 Project Structure
```text
timetable-scheduler-js/
├── package.json              # Node.js config (Type: module, Test: jest)
├── data/
│   ├── Sample_Subjects_Input_Database         # Subjects, Student Year, Sections, Compulsory Locks
│   └── Sample_Teachers_Input_Database.csv     # Teacher Unavailability Constraints
├── src/
│   ├── models/               # Data Structures (Subject, LinkedList, BST)
│   ├── core/                 # Algorithms (bitmaskHelper, scheduler, csvParser)
│   └── index.js              # Entry Point / API
└── tests/                    # Unit Tests (Jest)
    ├── models.test.js
    ├── bitmask.test.js
    ├── scheduler.test.js
    └── bst.test.js
```

## 🚀 Prompts for AI Development
*(Copy and paste these phases one by one to the AI to generate the code systematically)*

### 🟦 Phase 1: Data Models, LinkedList, and CSV Parser
**Prompt to AI:**
"Please implement Phase 1 for an Automated Timetable Scheduler in Node.js (ES Modules).

1. Create `src/models/Subject.js`: A class representing a subject with properties: `courseId`, `courseName`, `teacherId`, `section`, `hours`, `yearLevel`, `courseType` ('Compulsory' or 'Department'), `isLocked`, `reqDay`, `reqStartTime`, `reqRoom`, `assignedDay`, `assignedTime`.
2. Create `src/models/LinkedList.js`: A Singly Linked List class to store `Subject` objects.
3. Create `src/core/csvParser.js`: 
   - Implement `parseSubjectsCSV(filePath)` to read `data/Sample_Subjects_Input_Database.csv`. **Crucial Rule:** If `Sections` > 1 (e.g., 2), clone and create separate Subject nodes (`section: 1`, `section: 2`) and append them individually to the LinkedList. If `LockDay !== -1`, set `isLocked = true`.
   - Implement `parseTeachersCSV(filePath)` to read `data/Sample_Teachers_Input_Database.csv` and return an array of teacher unavailability objects.
4. Create `tests/models.test.js`: Write Jest unit tests to verify Subject instantiation, LinkedList insertion, section cloning, and parsing teacher unavailabilities."

### 🟦 Phase 2: Bitmask Helper (BigInt) & Pre-Assignment
**Prompt to AI:**
"Please implement Phase 2: Bitmasking Logic.

1. Create `src/core/bitmaskHelper.js`. We will use JavaScript's `BigInt` (e.g., `1n`) to represent a 64-bit timetable (days and time slots).
2. Create 3 global/module-level Hash Maps (or plain Objects) to track states: `teacherTimetable`, `roomTimetable`, and an array `yearTimetable` (size 5, for years 1-4).
3. Write a function `preBlockTeacherUnavailability(unavailabilityList)` to convert teacher unavailable days/hours into `BigInt` masks and Bitwise OR (`|`) them into `teacherTimetable`.
4. Write a function `checkCollision(teacherId, roomId, yearLevel, slotMask)`. It must perform a Bitwise AND (`&`) across all 3 timetables. It returns true if any collision occurs (`result !== 0n`).
5. Write a function `assignSlot(...)` to Bitwise OR (`|`) the slotMask into the 3 timetables (used for both locked compulsory subjects and auto-scheduling).
6. Create `tests/bitmask.test.js`: Write Jest tests to verify teacher pre-blocking, collision detection, and slot assignment."

### 🟦 Phase 3: Sort & Prepare (MRV Heuristics)
**Prompt to AI:**
"Please implement Phase 3: Sorting and Preparation.

1. In `src/core/scheduler.js`, write a function `prepareSubjects(linkedList)`.
2. Traverse the Linked List: if `isLocked === true` (Compulsory subjects with fixed times), immediately call `assignSlot` to lock their bitmasks and record their `assignedDay`/`assignedTime`.
3. Collect all remaining (`isLocked === false`) Department/Elective subjects into a standard JavaScript Array.
4. Sort the array using the MRV (Minimum Remaining Values) heuristic or a proxy metric (e.g., subjects with longer `hours` or stricter room constraints come first).
5. Create/Update `tests/scheduler.test.js`: Write a Jest test to ensure locked subjects are pre-assigned and remaining subjects are properly sorted."

### 🟦 Phase 4: Auto-Scheduling (Backtracking)
**Prompt to AI:**
"Please implement Phase 4: The Backtracking Algorithm.

1. In `src/core/scheduler.js`, write the main `solveSchedule(subjectsArray)` function using a recursive Backtracking algorithm.
2. For each subject, iterate through available time slots (convert Day/Time to a `BigInt` mask).
3. Use the `checkCollision` function from Phase 2.
4. If no collision, use `assignSlot`, record the `assignedDay` and `assignedTime` in the Subject object, and recursively call `solveSchedule` for the next subject.
5. If a dead end is reached, backtrack by removing the `BigInt` mask (using Bitwise XOR `^` or AND NOT `& ~`) and try the next slot.
6. Update `tests/scheduler.test.js`: Mock subjects (including teacher unavailabilities and locked compulsory courses) and verify `solveSchedule` assigns slots without overlapping teachers, rooms, or the same year level."

### 🟦 Phase 5: Post-Tuning Validation
**Prompt to AI:**
"Please implement Phase 5: Post-Tuning (Manual Drag-and-Drop validation).

1. Add a function `validateMove(subject, newDay, newStartTime, newRoom)` in `src/core/scheduler.js`.
2. This function simulates a UI drag-and-drop action. It must first remove the subject's current slot from the bitmasks, generate the `newSlotMask`, and run `checkCollision`.
3. If it collides, revert the bitmasks to the original state and return a detailed error (e.g., 'Teacher Collision', 'Room Collision', or 'Year Collision'). If valid, apply the new mask and return success.
4. Add tests for this function in `tests/scheduler.test.js`."

### 🟦 Phase 6: Indexing (BST) and Output
**Prompt to AI:**
"Please implement Phase 6: Indexing and Output.

1. Create `src/models/BST.js`: A Binary Search Tree class. The insertion key should be the `courseId`.
2. As we insert all scheduled Subjects (both locked and auto-scheduled) into the BST, we must also build a Secondary Index: an array `scheduleByYear[yearLevel]` that stores references to the Subject objects, so we can output timetables per year in O(1) time.
3. Write a function `printTimetableByYear(year)` that fetches data from `scheduleByYear` and prints a formatted schedule to the console.
4. Create `tests/bst.test.js`: Write Jest tests to verify BST insertion, searching by `courseId` in O(log n), and that the secondary index correctly groups subjects by year level."

### 🟦 Phase 7: Express REST API & Frontend UI (Timetable Grid + Drag & Drop)

**Prompt to AI:**
"Please implement Phase 7: Web Server and Interactive Frontend UI.

1. Create `src/server.js`: Set up an Express.js server serving the `public/` folder and providing REST API endpoints:
   - `POST /api/schedule/auto`: Runs CSV parsing, teacher pre-blocking, MRV sorting, Backtracking scheduling, and BST/Secondary Index building.
   - `GET /api/schedule/year/:year`: Returns the scheduled subjects for a specific year level (1–4) from `scheduleByYear`.
   - `POST /api/schedule/move`: Receives `{ courseId, section, newDay, newStartTime, newRoom }`, looks up the subject, calls `validateMove()`, and returns success or the collision error message.
   - `GET /api/search/:courseId`: Searches a subject using the BST in O(log n).

2. Create `public/index.html` and `public/style.css`: Build a clean, responsive timetable grid UI (Monday–Friday rows, time slot columns) with:
   - Year-level tabs (Year 1, Year 2, Year 3, Year 4).
   - An 'Auto-Schedule' button, a course search bar, and a notification banner for alerts.
   - Distinct visual badges for `Compulsory` (locked) vs. `Department` courses.

3. Create `public/app.js`: Fetch timetable data for the selected year, render course blocks spanning their `hours` duration, and implement HTML5 Drag-and-Drop (`dragstart`, `dragover`, `drop`) so users can drag courses to new slots. On drop, call `POST /api/schedule/move`; if a collision occurs, display an alert and revert the card's position."

### 🟦 Phase 8: Export & Persistence (CSV / JSON Save & Load)

**Prompt to AI:**
"Please implement Phase 8: State Persistence and File Exporting.

1. Create `src/core/exportHelper.js`:
   * Write `exportScheduleToCSV(yearLevel)`: Formats the scheduled subjects for a given year (or all years) from `scheduleByYear` into a downloadable CSV string.
   * Write `saveScheduleState(filePath, subjectsList, bitmaskStates)`: Serializes the current scheduled subjects and converts `BigInt` bitmasks to strings (`.toString()`) so they can be safely saved into `data/saved_schedule.json`.
   * Write `loadScheduleState(filePath)`: Reads `data/saved_schedule.json`, parses the bitmask strings back into `BigInt`, and rebuilds the in-memory BST and `scheduleByYear` index.
2. Update `src/server.js` to add endpoints:
   * `GET /api/export/csv/:year`: Triggers a CSV file download of the timetable.
   * `POST /api/schedule/save` and `POST /api/schedule/load`: Saves/restores the current session state.
3. Update `public/index.html` and `public/app.js` to add 'Export CSV', 'Save State', and 'Load State' buttons on the toolbar.
4. Create `tests/export.test.js`: Write Jest tests to verify `BigInt` serialization/deserialization and CSV export formatting."

### 🟦 Phase 9: Advanced UI Controls (CSV Uploader & Pre-Assignment Form)

**Prompt to AI:**
"Please implement Phase 9: Advanced UI Controls for Input & Pre-Assignment.

1. Update `src/server.js` (using `multer` or raw body parsing) to add:
   * `POST /api/upload/subjects` and `POST /api/upload/teachers`: Allows uploading new `.csv` files directly from the browser to overwrite `data/subjects.csv` and `data/teachers.csv`.
   * `POST /api/preassign/lock`: Allows locking a compulsory subject to a specific day/time/room or adding a teacher unavailability block directly via API before running auto-schedule.
2. Update `public/index.html`, `public/style.css`, and `public/app.js`:
   * Add a 'Data & Constraints' modal/panel on the UI with file upload inputs for `subjects.csv` and `teachers.csv`.
   * Add an interactive 'Pre-Assign / Block Time' form where admins can select a course or teacher, pick a day/time, and lock it into the bitmask prior to clicking 'Auto-Schedule'."

### 🟦 Phase 10: Dockerization & Deployment

**Prompt to AI:**
"Please implement Phase 10: Dockerization for Production Deployment.

1. Create `Dockerfile`: Use an official lightweight Node.js LTS image (e.g., `node:20-alpine`), set the working directory, copy `package*.json`, install production dependencies (`npm ci --only=production`), copy `src/`, `public/`, and `data/`, expose port `3000`, and define `CMD ["node", "src/server.js"]`.
2. Create `docker-compose.yml`: Configure the `smartschedule` service mapping port `3000:3000` and mounting `./data:/app/data` as a persistent volume so uploaded CSVs and saved JSON schedules persist across container restarts.
3. Create `.dockerignore` to exclude `node_modules`, `tests`, and `.git` from the Docker build context."