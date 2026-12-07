# SmartSchedule — REST API Reference

Base URL (local web mode): `http://localhost:3000` (or `http://127.0.0.1:<port>` inside Electron, where `port` is dynamically assigned via `startServer(0)`).

All JSON error responses share the shape:
```json
{
  "success": false,
  "error": "Descriptive error message"
}
```

---

## 1. CSV Upload & Template Endpoints

### `GET /api/templates/:type`
Serves a downloadable CSV template with valid headers and 2 non-conflicting sample rows.

- **Path Parameters:**
  - `type`: `"teachers"` (or `"teacher"`) | `"subjects"` (or `"subject"`). Trailing `.csv` is stripped.
- **Success Response (`200 OK`):**
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="teachers_template.csv"` (or `"subjects_template.csv"`)
  - Body: Raw CSV string.
- **Error Response (`400 Bad Request`):**
```json
{
  "success": false,
  "error": "Invalid template type. Supported template types are \"teachers\" and \"subjects\"."
}
```

---

### `POST /api/upload`
Unified CSV upload endpoint accepting `teachers.csv` and/or `subjects.csv` (together or sequentially). Strictly validates CSV headers, field types/ranges (`parseTeachersCSVText` / `parseSubjectsCSVText`), and locked pre-assignment constraints (`preBlockConstraints`), resets bitmasks/BST, loads the dataset into memory, solves unlocked subjects if `subjects.csv` is present, and optionally caches the CSVs to `USER_DATA_PATH/data/`.

If any validation or scheduling error occurs, the previous server state is rolled back cleanly without crashing.

- **Supported Request Formats:**
  - `multipart/form-data` with fields/filenames matching `teachers` and/or `subjects`
  - `application/json`: `{ "teachersCsv": "...", "subjectsCsv": "..." }` (or `{ "type": "teachers"|"subjects", "content": "..." }`)
  - `text/csv`: Raw CSV text (auto-classified by `CourseID` vs `TeacherID` header)
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "CSV dataset(s) validated and loaded into memory successfully.",
  "uploadedSubjects": true,
  "uploadedTeachers": true,
  "subjectsRecordsCount": 17,
  "teachersRecordsCount": 10,
  "uniqueTeachersCount": 9,
  "totalSubjects": 25,
  "scheduledCount": 25
}
```
- **Error Responses (`400 Bad Request`):**
  - Missing/empty CSV: `{ "success": false, "error": "No valid CSV content provided. Upload teachers.csv and/or subjects.csv with valid headers." }`
  - Malformed header or row (e.g. invalid `Hours`, `YearLevel`, `LockDay`, `UnavailableDay`, or bounds): `{ "success": false, "error": "Malformed subjects CSV at row 2 (BAD202): Hours must be an integer between 1 and 16." }`
  - Hard-lock conflict: `{ "success": false, "error": "Pre-assignment conflict for BAD101 Sec 2: Teacher or Year collision" }`
  - Unsolvable constraints: `{ "success": false, "error": "Validation failed: No collision-free timetable schedule exists for the uploaded constraints." }`

---

### `POST /api/upload/subjects` & `POST /api/upload/teachers`
Single-file CSV upload endpoints that strictly validate and save `subjects.csv` or `teachers.csv` into the writable data directory and memory cache.

- **Request Body:** `text/csv`, `multipart/form-data`, or JSON `{ "content": "..." }`.
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Subjects CSV uploaded and saved successfully.",
  "filename": "subjects.csv",
  "path": "data/subjects.csv",
  "recordsCount": 1
}
```
- **Error Response (`400 Bad Request`):** Returned when CSV content is empty, headers are missing (`CourseID` / `TeacherID`), or strict field validation fails.

---

### `GET /api/upload/status`
Returns current in-memory dataset load flags, counts, and resolved file paths.

- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "hasSubjectsLoaded": true,
  "hasTeachersLoaded": true,
  "totalSubjects": 25,
  "teachersRecordsCount": 10,
  "uniqueTeachersCount": 9,
  "currentSubjectsCsvPath": "...",
  "currentTeachersCsvPath": "...",
  "hasCustomSubjects": true,
  "hasCustomTeachers": true,
  "totalSubjectLocks": 0,
  "totalTeacherBlocks": 0
}
```

---

## 2. Scheduling & Lookup Endpoints

### `POST /api/schedule/auto`
Runs MRV preparation + recursive backtracking on the loaded dataset (optionally filtered by `teacherIds`), updates the BST and secondary indexes, and returns all scheduled subjects.

- **Request Body (JSON, optional):**
```json
{
  "teacherIds": ["T_Wichai"],
  "reset": false,
  "preserveExisting": true
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Automated timetable scheduling completed successfully.",
  "totalSubjects": 25,
  "scheduledCount": 25,
  "subjects": [
    {
      "courseId": "ENE210",
      "courseName": "Discrete Mathematics",
      "teacherId": "T_Wichai",
      "section": 1,
      "hours": 3,
      "yearLevel": 2,
      "courseType": "Department",
      "isLocked": false,
      "isJointSession": false,
      "coTeachers": [],
      "assignedDay": 4,
      "assignedTime": 12
    }
  ]
}
```
- **Error Responses:**
  - `400 Bad Request` (no dataset loaded yet):
    ```json
    {
      "success": false,
      "error": "Please upload teachers and subjects CSV files first."
    }
    ```
  - `409 Conflict` (no collision-free solution found):
    ```json
    {
      "success": false,
      "error": "Unable to find a collision-free timetable schedule."
    }
    ```

---

### `GET /api/schedule/year/:year`
Retrieves scheduled subjects for a specific year level (`1–4`) from `scheduleByYear` in $O(1)$ time. Returns `subjects: []` cleanly when no dataset is loaded.

- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "year": 2,
  "count": 0,
  "subjects": []
}
```
- **Error Response (`400 Bad Request`):** When `:year` is not between `1` and `4`.

---

### `GET /api/schedule/teacher/:teacherId`
Retrieves scheduled subjects for a specific teacher (including co-taught courses) from `scheduleByTeacher` in $O(1)$ time. Returns `subjects: []` cleanly when no dataset is loaded or the teacher has no classes.

- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "teacherId": "T_Wichai",
  "count": 0,
  "subjects": []
}
```

---

### `GET /api/schedule/unscheduled`
Returns all subjects in the active dataset that are currently unscheduled (`assignedDay === -1`, `null`, or `undefined`), powering the UI Unscheduled Subjects Drawer.

- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "count": 0,
  "subjects": []
}
```

---

### `GET /api/teachers`
Returns the sorted list of unique teachers from the loaded `teachers.csv` and `subjects.csv` datasets (including `coTeachers`). Returns `teachers: []` when no dataset is loaded.

- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "count": 1,
  "teachers": [
    { "id": "T_Wichai", "name": "Dr. Wichai", "unavailableSlotsCount": 1 }
  ]
}
```

---

### `POST /api/schedule/move`
Validates and executes a manual drag-and-drop move via `validateMove`, updating the 2D `BigInt` bitmasks and subject assignment.

- **Request Body (JSON):**
```json
{
  "courseId": "ENE210",
  "section": 1,
  "newDay": 0,
  "newStartTime": 12
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "valid": true,
  "error": null,
  "message": "Course moved successfully.",
  "subject": { "...": "..." }
}
```
- **Error Responses:**
  - `400 Bad Request`: Missing `courseId`, `newDay`, or `newStartTime`.
  - `404 Not Found`: Course or section not found in BST index.
  - `409 Conflict`: `{ "success": false, "valid": false, "error": "Teacher Collision" | "Year Collision" | "Out of Bounds Collision" | "Cannot move a locked compulsory subject.", "message": "..." }`.

---

### `GET /api/search/:courseId`
Searches for a course in the BST by `courseId` in $O(\log N)$ average time.

- **Success Response (`200 OK`):**
  - Found: `{ "success": true, "found": true, "courseId": "ENE210", "courseName": "...", "sectionsCount": 2, "sections": [...] }`
  - Not found: `{ "success": true, "found": false, "message": "Subject with Course ID '...' was not found in the timetable." }`

---

## 3. Pre-Assignment Lock Endpoints

### `POST /api/preassign/lock`
Registers a custom teacher unavailability block (`type: "teacher"`) or compulsory subject lock (`type: "subject"`) into the active bitmasks and pending lock lists.

- **Teacher Block Payload:** `{ "type": "teacher", "teacherId": "T_Wichai", "day": 3, "startTime": 4, "hours": 4 }`
- **Subject Lock Payload:** `{ "type": "subject", "courseId": "ENE230", "section": 1, "day": 0, "startTime": 0, "hours": 3, "yearLevel": 2, "teacherId": "T_Mana" }`
- **Responses:**
  - `200 OK`: `{ "success": true, "message": "...", "constraintType": "teacher"|"subject", "constraint": {...}, "totalSubjectLocks": 1, "totalTeacherBlocks": 0 }`
  - `400 Bad Request`: Missing `teacherId`/`courseId` or out-of-range `day` (`0..4`) / `startTime` (`0..15`).
  - `409 Conflict`: Pre-assignment collision against existing locks, teacher unavailability, or locked compulsory courses.

### `GET /api/preassign/locks` & `POST /api/preassign/clear`
- `GET /api/preassign/locks`: Returns `{ success: true, subjectLocks, teacherBlocks, totalSubjectLocks, totalTeacherBlocks }`.
- `POST /api/preassign/clear`: Clears `pendingSubjectLocks` and `pendingTeacherBlocks`.

---

## 4. Export & Workspace Persistence Endpoints

### `GET /api/export/csv/:year` & `GET /api/export/csv/teacher/:teacherId`
Exports the scheduled timetable for a specific year (`1–4`, or `all`) or a specific `teacherId` as a downloadable `.csv` file (`Content-Type: text/csv; charset=utf-8`).

### `GET /api/workspace/export`
Exports the full workspace snapshot (`subjects`, `locks`, `teacherUnavailabilities`, `bitmasks`, `sources`) as JSON. Passing `?download=1` adds `Content-Disposition: attachment; filename="workspace.json"`.

### `POST /api/workspace/load`
Restores a full workspace JSON payload (`{ subjects, locks?, bitmasks?, teacherUnavailabilities? }`), resets timetables, reconstructs `BigInt` bitmasks, rebuilds `LinkedList`, `BST`, `scheduleByYear`, and `scheduleByTeacher`.

- **Error Response (`400 Bad Request`):** `{ "success": false, "error": "Invalid workspace payload: \"subjects\" array is required." }`

### `POST /api/schedule/save` & `POST /api/schedule/load`
Serializes/deserializes the current schedule and `BigInt` bitmasks to/from disk (`USER_DATA_PATH/data/saved_schedule.json` or an explicit `filePath` in `req.body`).
