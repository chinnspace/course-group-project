# SmartSchedule — Architecture, Data Structures & Algorithms Deep Dive

This document explains the internal data structures in [`src/models/`](../src/models/) and the core scheduling algorithms in [`src/core/`](../src/core/).

---

## 1. Data Structures (`src/models/`)

### 1.1 `Subject` ([`src/models/Subject.js`](../src/models/Subject.js))

`Subject` is the domain entity representing one schedulable section of a course.

- **Key Properties:**
  - Identity & Cohort: `courseId` (trimmed string), `courseName` (trimmed string), `section` (integer, default `1`), `yearLevel` (`1..4`), `courseType` (`'Compulsory'` or `'Department'`).
  - Instructors: `teacherId` (trimmed primary instructor), `coTeachers` (`string[]`, parsed from semicolon-separated `"T_A;T_B"` strings and deduplicated case-insensitively), and `getAllTeachers()` which returns the deduplicated union `[teacherId, ...coTeachers]`.
  - Duration & Constraints: `hours` (slot count), `isLocked` (`boolean`), `isJointSession` (`boolean`, default `false`), `reqDay` (`-1` or `0..4`), `reqStartTime` (`-1` or `0..15`).
  - Assignment State: `assignedDay` (`number | null`), `assignedTime` (`number | null`).
- **Deep Cloning (`clone(overrides)`):** Creates a brand-new `Subject` instance with a copied `coTeachers` array and optional property overrides.
- **Complexity:**
  - Instantiation / `clone()`: **$O(K)$** time and space where $K = |\text{coTeachers}|$ (effectively **$O(1)$** in practice).
  - `getAllTeachers()`: **$O(K)$** time and space.

---

### 1.2 `LinkedList` & Section Cloning ([`src/models/LinkedList.js`](../src/models/LinkedList.js), [`src/core/csvParser.js`](../src/core/csvParser.js))

`LinkedList` is a singly linked list with `head`, `tail`, and `size` pointers, plus a `Node` wrapper (`data`, `next`) and `[Symbol.iterator]()` support.

- **Why a Singly Linked List for CSV Import?**
  - During CSV ingestion (`parseSubjectsCSVText` / `parseSubjectsCSV`), a single CSV row with `Sections > 1` is expanded into `Sections` **independent `new Subject(...)` instances** (`section: 1 .. Sections`), each appended to the list.
  - Because `tail` is maintained directly, every `append(data)` (and `prepend(data)`) executes in **$O(1)$** without array resizing or shifting.
  - Keeping each section as a distinct `Subject` instance ensures that `assignedDay`, `assignedTime`, and `isLocked` mutations on Section 1 never alias Section 2.

- **Complexity Summary (`N` = total section nodes):**

| Operation | Time Complexity | Space Complexity | Notes |
| :--- | :---: | :---: | :--- |
| `append(data)` / `push(data)` | $O(1)$ | $O(1)$ | Uses `this.tail` pointer |
| `prepend(data)` | $O(1)$ | $O(1)$ | Updates `this.head` (and `tail` if empty) |
| `isEmpty()` / `length` | $O(1)$ | $O(1)$ | Reads `this.size` |
| `find(predicate)` | $O(N)$ | $O(1)$ | Linear scan from `head` |
| `toArray()` / iteration | $O(N)$ | $O(N)$ (`toArray`) / $O(1)$ (`[Symbol.iterator]`) | Traverses `head -> tail` |
| `clear()` | $O(1)$ | $O(1)$ | Resets `head`, `tail`, `size` |

---

### 1.3 `BST` & Secondary Indexes ([`src/models/BST.js`](../src/models/BST.js))

`BST` stores scheduled `Subject` objects keyed by `courseId` (ordered via `localeCompare`) and simultaneously populates two $O(1)$ secondary indexes on `insert(subject)`.

- **Primary Tree (`BSTNode`):**
  - Each `BSTNode` holds `key` (`courseId`), `data` (primary `Subject`), and `subjects` (`Subject[]`—all sections sharing the same `courseId`).
  - Searching `bst.search(courseId)` / `bst.find(courseId)` traverses left/right by `courseId` comparison in **$O(\log N)$** average time (**$O(N)$** worst case if inserted strictly sorted).
  - `inOrderTraversal()` yields all course nodes sorted alphabetically by `courseId` in **$O(N)$** time.
- **Secondary Index 1 — `scheduleByYear[yearLevel]`:**
  - Fixed-size array of length `5` (indices `1..4` for Years 1–4), each holding an array of `Subject` references.
  - `getScheduleByYear(yearLevel)` performs direct array indexing in **$O(1)$** time.
- **Secondary Index 2 — `scheduleByTeacher[teacherId]`:**
  - Hash map (`Object`) keyed by normalized `teacherId`, storing arrays of `Subject` references.
  - During `insert(subject)`, both `subject.teacherId` and every unique entry in `subject.coTeachers` are indexed into `scheduleByTeacher`.
  - `getScheduleByTeacher(teacherId)` performs a hash-map lookup in **$O(1)$** average time.

- **Complexity Summary:**

| Operation | Average Time | Worst-Case Time | Space Complexity |
| :--- | :---: | :---: | :---: |
| `insert(subject)` | $O(\log C)$ | $O(C)$ | $O(1)$ per node/reference ($C$ = unique `courseId`s) |
| `search(courseId)` / `find(courseId)` | $O(\log C)$ | $O(C)$ | $O(1)$ (recursion stack $O(h)$) |
| `inOrderTraversal()` | $O(N)$ | $O(N)$ | $O(C)$ |
| `getScheduleByYear(year)` | $O(1)$ | $O(1)$ | $O(N)$ total across index |
| `getScheduleByTeacher(teacherId)` | $O(1)$ | $O(1)$ | $O(N)$ total across index |

---

## 2. 2D `BigInt` Bitmasking ([`src/core/bitmaskHelper.js`](../src/core/bitmaskHelper.js))

### 2.1 Weekly Bit Mapping
The scheduler models a 5-day week (`TOTAL_DAYS = 5`, Monday `0` to Friday `4`) with 16 consecutive 30-minute slots per day (`SLOTS_PER_DAY = 16`, `0 = 08:00` through `15 = 15:30`). Every `(day, slot)` coordinate maps to a unique bit index in an 80-bit `BigInt` mask:

$$\text{bitPos} = \text{BigInt}(\text{day}) \times \text{BigInt}(\text{SLOTS\_PER\_DAY}) + \text{BigInt}(\text{startTime}) + h$$

`createSlotMask(day, startTime, hours)` builds a contiguous mask using `BigInt` literals (`1n << BigInt(bitPos)`):
- Using `BigInt` (`1n`) instead of 32-bit `Number` bitwise shifts (`1 << pos`) is mandatory because JavaScript `Number` bitwise shifts wrap modulo 32, which would corrupt any slot from Day 2 (`bitPos >= 32`) through Day 4 (`bitPos = 79`).

### 2.2 2D Timetable State & Bitwise Operations
Two module-level structures store occupancy:
1. `teacherTimetable`: `{ [teacherId: string]: BigInt }` — resolved via `normalizeTeacherId` (`.trim()`) and `findTeacherKey` (trimmed, case-insensitive lookup).
2. `yearTimetable`: `BigInt[5]` — indices `1..4` track student cohort schedules per year level.

Core $O(1)$ bitwise operations (supporting single `teacherId`, `string[]`, or a `Subject` with `coTeachers`):
- **Collision Check (`&`):** `checkCollision` and `getCollisionDetails` compute `(yearTimetable[year] & mask) !== 0n` and `(teacherTimetable[tKey] & mask) !== 0n` for every teacher in `getSubjectTeachers(subject)`.
- **Slot Assignment (`|`):** `assignSlot` sets bits in `teacherTimetable[tKey] |= mask` for all teachers and `yearTimetable[year] |= mask`.
- **Backtracking / Move Revert (`& ~`):** `removeSlot` clears bits via `teacherTimetable[tKey] &= ~mask` and `yearTimetable[year] &= ~mask`.

### 2.3 Why Room Bitmasks Were Intentionally Removed (2D vs. 3D)
Earlier prototypes included a 3rd dimension (`roomTimetable`, `reqRoom`, `newRoom`). Room scheduling was intentionally removed to convert the engine from 3D to a **2D model (Teacher × Year Level)**:
- Classroom allocation is handled externally by department/facility administration rather than as a hard solver constraint.
- Eliminating room constraints prevents artificial dead-ends and failed backtracks caused by static room capacities, simplifies CSV input schemas (`teachers.csv` and `subjects.csv` require no room columns), and reduces every collision check and move validation to Teacher and Year Level bitmasks only.

---

## 3. Pre-Assignment Validation, MRV & Recursive Backtracking ([`src/core/scheduler.js`](../src/core/scheduler.js))

### 3.1 Pre-Assignment Validation (`preBlockConstraints`)
Before backtracking begins, `preBlockConstraints(subjects, teachers)` (in `src/core/bitmaskHelper.js`) enforces hard locks and teacher unavailabilities:
1. Blocks all teacher unavailability windows from `teachers.csv` into `teacherTimetable` (`preBlockTeacherUnavailability`).
2. Iterates over all `isLocked === true` subjects with valid `reqDay >= 0` and `reqStartTime >= 0`:
   - **Standard (`isJointSession === false`):** Runs `checkCollision(subjectTeachers, subject.yearLevel, slotMask)` **before** calling `assignSlot`. If any bit overlaps an existing teacher unavailability, another locked course, or an earlier section of the same course, it throws:
     `Pre-assignment conflict for <courseId> Sec <section>: Teacher or Year collision`
     preventing silent double-booking.
   - **Joint Session (`isJointSession === true`):** Tracks a per-`(courseId, day, startTime)` ownership mask (`jointSessionMasks`) so multiple sections of the **same `courseId`** can share the exact same `LockDay` and `LockStartTime` without throwing, while subtracting only `ownJointMask` (`(tCurrent & ~tJointOwn) & slotMask !== 0n`) so conflicts against **other** courses, co-teachers, or teacher unavailabilities still throw.

### 3.2 Preparation & MRV Heuristic (`prepareSubjects`, `compareMRV`, `quickSort`)
`prepareSubjects(linkedList, targetTeacherIds)` traverses the `LinkedList`:
- Reserves `isLocked` subjects via `assignSlot` and records `assignedDay` / `assignedTime`.
- Skips subjects already assigned in a previous incremental batch (`assignedDay !== -1 && assignedDay !== null`), re-reserving their bitmasks so subsequent batches do not collide with them.
- Filters unlocked subjects by `targetTeacherIds` (if non-empty, checking both `teacherId` and `coTeachers`).
- Sorts remaining subjects using `quickSort(remainingSubjects, compareMRV)` following the **Fail-First (Minimum Remaining Values)** principle:
  1. Longer duration (`hours`) first.
  2. Fewer actual collision-free slots (`getRemainingValidSlotsCount(subject)`) first.
  3. Deterministic tie-breaker by `courseId` and `section`.

### 3.3 Soft-Constraint Scoring & Recursive Backtracking (`scoreCandidateSlot`, `solveSchedule`)
At recursion depth `index === 0`, `solveSchedule` invokes `preBlockConstraints(subjectsArray)`. For each unlocked subject at `subjectsArray[index]`:
1. Generates all collision-free `(day, startTime, slotMask)` candidates via `checkCollision(subject, slotMask)`. If none exist, prunes immediately (`return false`).
2. Scores each valid candidate using `scoreCandidateSlot(subject, day, startTime, options)`:
   - **Lunch Break Protection:** Penalizes slots overlapping `12:00–13:00` (slots `8, 9` in the 16-slot 30-min grid) and `12:30–13:30` (slot `10` / UI slot `4`, or custom `options.lunchSlots`), while keeping lunch slots available as fallback if no other slots exist.
   - **Consecutive Hours Limit:** Computes the longest contiguous run of set bits (`getMaxConsecutiveBits`) on `day` for both `yearTimetable[year]` and each teacher in `teacherTimetable`, penalizing placements that create runs exceeding 4 consecutive slots without a break.
   - **Weekly Distribution:** Penalizes days with higher existing slot counts (`countSetBits`) for the subject's year level and teacher(s), spreading courses evenly across Monday–Friday rather than cramming into Monday/Tuesday.
   - **Deterministic Alignment Tie-Breaker:** Applies small bonuses for 4-slot block boundaries (`startTime % 4 === 0`) and earlier slots/days.
3. Sorts candidates descending by `score` and recurses (`solveSchedule(subjectsArray, index + 1, options)`). On dead end, `removeSlot(subject, slotMask)` clears the bits and resets `assignedDay`/`assignedTime` to `null` before trying the next candidate.

### 3.4 Post-Tuning Validation (`validateMove`, `swapSubjects`)
- `validateMove(subject, newDay, newStartTime)` enforces a top-level hard-lock guard (`if (subject.isLocked) return { valid: false, success: false, error: 'Cannot move a locked compulsory subject.' }`), checks bounds (`0..4`, `0..16 - hours`), temporarily removes the subject's old mask (`removeSlot`), runs `getCollisionDetails` across all teachers (`teacherId` + `coTeachers`) and `yearLevel`, and either applies the new mask or reverts to the old mask on collision.
