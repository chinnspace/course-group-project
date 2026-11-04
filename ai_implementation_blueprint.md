# AI Implementation Blueprint: Automated Timetable Scheduler (JavaScript Edition)

**Tech Stack:** Node.js (ES Modules), JavaScript (Vanilla), Jest (for Unit Testing)
**Core Concepts:** Linked List, Array, Binary Search Tree (BST), Backtracking Algorithm, Bitmasking (using `BigInt`)

## 📂 Project Structure
```text
timetable-scheduler-js/
├── package.json              # Node.js config (Type: module, Test: jest)
├── data/
│   └── subjects.csv          # Mock Input Database
├── src/
│   ├── models/               # Data Structures (Subject, LinkedList, BST)
│   ├── core/                 # Algorithms (bitmaskHelper, scheduler)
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

1. Create `src/models/Subject.js`: A class representing a subject with properties: courseId, courseName, teacherId, section, hours, yearLevel, isCompulsory, isLocked, reqDay, reqStartTime, assignedDay, assignedTime.
2. Create `src/models/LinkedList.js`: A Singly Linked List class to store Subject objects.
3. Create `src/core/csvParser.js`: A function to read `data/subjects.csv`. Crucial Rule: If a subject has multiple sections (e.g., section = 3), you must clone and create 3 separate Subject nodes and append them individually to the LinkedList.
4. Create `tests/models.test.js`: Write Jest unit tests to verify the Subject instantiation, LinkedList insertion, and ensure the CSV parser correctly clones sections."

### 🟦 Phase 2: Bitmask Helper (BigInt) & Pre-Assignment
**Prompt to AI:**
"Please implement Phase 2: Bitmasking Logic.

1. Create `src/core/bitmaskHelper.js`. We will use JavaScript's BigInt (e.g., 1n) to represent a 64-bit timetable (days and time slots).
2. Create 3 global/module-level Hash Maps (or plain Objects) to track states: teacherTimetable, roomTimetable, and an array yearTimetable (size 5, for years 1-4).
3. Write a function `checkCollision(teacherId, roomId, yearLevel, slotMask)`. It must perform a Bitwise AND (&) across all 3 timetables. It returns true if any collision occurs (result !== 0n).
4. Write a function `assignSlot(...)` to Bitwise OR (|) the slotMask into the 3 timetables.
5. Create `tests/bitmask.test.js`: Write Jest tests to verify that BigInt bitwise operations correctly detect collisions and assign slots."

### 🟦 Phase 3: Sort & Prepare (MRV Heuristics)
**Prompt to AI:**
"Please implement Phase 3: Sorting and Preparation.

1. In `src/core/scheduler.js`, write a function `prepareSubjects(linkedList)`.
2. It should traverse the Linked List and convert it into a standard JavaScript Array.
3. Filter out any subjects where isLocked === true (these are handled manually).
4. Sort the remaining subjects using the MRV (Minimum Remaining Values) heuristic or a proxy metric (e.g., subjects with specific constraints or longer hours come first, to prioritize difficult subjects).
5. Create/Update `tests/scheduler.test.js`: Write a Jest test to ensure the linked list is correctly converted to an array and properly sorted according to the heuristic."

### 🟦 Phase 4: Auto-Scheduling (Backtracking)
**Prompt to AI:**
"Please implement Phase 4: The Backtracking Algorithm.

1. In `src/core/scheduler.js`, write the main `solveSchedule(subjectsArray)` function using a recursive Backtracking algorithm.
2. For each subject, iterate through available time slots (convert Day/Time to a BigInt mask).
3. Use the `checkCollision` function from Phase 2.
4. If no collision, use `assignSlot`, record the assignedDay and assignedTime in the Subject object, and recursively call `solveSchedule` for the next subject.
5. If a dead end is reached, backtrack by removing the BigInt mask (using Bitwise XOR ^ or AND NOT & ~) and try the next slot.
6. Update `tests/scheduler.test.js`: Mock 5 subjects and verify that `solveSchedule` successfully assigns slots without overlapping teachers, rooms, or the same year level."

### 🟦 Phase 5: Post-Tuning Validation
**Prompt to AI:**
"Please implement Phase 5: Post-Tuning (Manual Drag-and-Drop validation).

1. Add a function `validateMove(subject, newDay, newStartTime, newRoom)` in `src/core/scheduler.js`.
2. This function simulates a UI drag-and-drop action. It must first remove the subject's current slot from the bitmasks, generate the newSlotMask, and run `checkCollision`.
3. If it collides, revert the bitmasks to the original state and return a detailed error (e.g., 'Teacher Collision' or 'Year Collision'). If valid, apply the new mask and return success.
4. Add tests for this function in `tests/scheduler.test.js`."

### 🟦 Phase 6: Indexing (BST) and Output
**Prompt to AI:**
"Please implement Phase 6: Indexing and Output.

1. Create `src/models/BST.js`: A Binary Search Tree class. The insertion key should be the courseId.
2. As we insert the fully scheduled Subject into the BST, we must also build a Secondary Index: an array `scheduleByYear[yearLevel]` that stores pointers (references) to the Subject objects, so we can output timetables per year in O(1) time.
3. Write a function `printTimetableByYear(year)` that fetches data from `scheduleByYear` and prints a formatted schedule to the console.
4. Create `tests/bst.test.js`: Write Jest tests to verify BST insertion, searching by courseId in O(log n), and that the secondary index correctly groups subjects by year level."
