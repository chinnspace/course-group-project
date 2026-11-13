import express from 'express';
import fs from 'fs';
import path from 'path';
import url from 'url';
import { fileURLToPath } from 'url';
import { Subject } from './models/Subject.js';
import { BST, setActiveBST } from './models/BST.js';
import { parseSubjectsCSV, parseTeachersCSV } from './core/csvParser.js';
import {
  resetTimetables,
  createSlotMask,
  preBlockTeacherUnavailability,
  checkCollision,
  getCollisionDetails,
  teacherTimetable,
  roomTimetable,
  yearTimetable,
  assignSlot
} from './core/bitmaskHelper.js';
import { prepareSubjects, solveSchedule, validateMove } from './core/scheduler.js';
import {
  exportScheduleToCSV,
  saveScheduleState,
  loadScheduleState
} from './core/exportHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Body parsing middlewares supporting JSON, text/csv, urlencoded, and raw/multipart
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: ['text/csv', 'text/plain', 'application/csv'], limit: '10mb' }));
app.use(express.raw({ type: ['multipart/form-data', 'application/octet-stream'], limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// Global state tracking active schedule, BST index, active CSV paths and custom constraints
let activeBST = null;
let activeSubjectsList = null;

let currentSubjectsCsvPath = fs.existsSync('data/subjects.csv')
  ? 'data/subjects.csv'
  : 'data/sample_subjects_input_database.csv';
let currentTeachersCsvPath = fs.existsSync('data/teachers.csv')
  ? 'data/teachers.csv'
  : 'data/sample_teachers_input_database.csv';

let pendingSubjectLocks = [];
let pendingTeacherBlocks = [];

/**
 * Extracts raw file text content from HTTP request across diverse upload formats
 * (raw text/csv, JSON payload with content string, Buffer, or multipart boundary payload).
 *
 * @param {express.Request} req
 * @returns {string} Text content of uploaded file
 */
export function extractFileContent(req) {
  if (!req) return '';
  if (typeof req.body === 'string') {
    return req.body;
  }
  if (req.body && typeof req.body === 'object') {
    if (typeof req.body.content === 'string') return req.body.content;
    if (typeof req.body.csvContent === 'string') return req.body.csvContent;
    if (typeof req.body.csv === 'string') return req.body.csv;
    if (typeof req.body.file === 'string') return req.body.file;
  }
  if (Buffer.isBuffer(req.body)) {
    const raw = req.body.toString('utf-8');
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      const boundaryMatch = contentType.match(/boundary=([^;]+)/i);
      const boundary = boundaryMatch ? '--' + boundaryMatch[1].trim() : null;
      if (boundary && raw.includes(boundary)) {
        const parts = raw.split(boundary);
        for (const part of parts) {
          if (part.includes('filename=') || part.includes('name="file"') || part.includes('name="csv"')) {
            const headerEnd = part.indexOf('\r\n\r\n');
            if (headerEnd !== -1) {
              let content = part.slice(headerEnd + 4);
              if (content.endsWith('\r\n--')) content = content.slice(0, -4);
              else if (content.endsWith('\r\n')) content = content.slice(0, -2);
              return content;
            }
          }
        }
      }
    }
    return raw;
  }
  return '';
}

function resolveSubjectPath(customPath) {
  if (customPath && fs.existsSync(customPath)) return customPath;
  if (fs.existsSync('data/subjects.csv')) return 'data/subjects.csv';
  return 'data/sample_subjects_input_database.csv';
}

function resolveTeacherPath(customPath) {
  if (customPath && fs.existsSync(customPath)) return customPath;
  if (fs.existsSync('data/teachers.csv')) return 'data/teachers.csv';
  return 'data/sample_teachers_input_database.csv';
}

/**
 * Executes the complete scheduling pipeline:
 * 1. Resets bitmasks (unless preserving existing schedule from previous batch)
 * 2. Parses teachers CSV and pre-blocks teacher unavailabilities
 * 3. Pre-blocks any custom registered teacher blocks
 * 4. Parses subjects CSV into Singly Linked List
 * 5. Applies custom registered subject locks onto active subjects
 * 6. Pre-assigns locked subjects and sorts remaining by MRV (optionally filtered by teacherIds)
 * 7. Solves with recursive backtracking
 * 8. Indexes all subjects into BST and Secondary Indexes
 *
 * @param {string|Object} [arg1] - subjectsCsvPath OR options object { subjectsCsvPath, teachersCsvPath, teacherIds, preserveExisting, reset }
 * @param {string} [arg2] - teachersCsvPath
 * @param {Object} [arg3] - options object { teacherIds, preserveExisting, reset }
 * @returns {boolean} Success status
 */
export function executeAutoSchedule(arg1 = null, arg2 = null, arg3 = {}) {
  let subjectsCsvPath = null;
  let teachersCsvPath = null;
  let teacherIds = [];
  let preserveExisting = false;
  let reset = false;

  if (arg1 && typeof arg1 === 'object' && !Array.isArray(arg1)) {
    subjectsCsvPath = arg1.subjectsCsvPath || null;
    teachersCsvPath = arg1.teachersCsvPath || null;
    teacherIds = arg1.teacherIds || [];
    preserveExisting = arg1.preserveExisting ?? false;
    reset = arg1.reset ?? false;
  } else {
    subjectsCsvPath = arg1;
    teachersCsvPath = arg2;
    if (arg3 && typeof arg3 === 'object') {
      teacherIds = arg3.teacherIds || [];
      preserveExisting = arg3.preserveExisting ?? false;
      reset = arg3.reset ?? false;
    }
  }

  const finalTeachersPath = resolveTeacherPath(teachersCsvPath || currentTeachersCsvPath);
  const finalSubjectsPath = resolveSubjectPath(subjectsCsvPath || currentSubjectsCsvPath);

  // If NOT preserving existing schedule (or reset requested, or activeSubjectsList not initialized)
  if (!preserveExisting || reset || !activeSubjectsList) {
    resetTimetables();

    // 1. Pre-block teacher unavailabilities from CSV
    const teachers = parseTeachersCSV(finalTeachersPath);
    preBlockTeacherUnavailability(teachers);

    // 2. Pre-block custom teacher blocks
    for (const block of pendingTeacherBlocks) {
      const mask = createSlotMask(block.day, block.startTime, block.hours);
      teacherTimetable[block.teacherId] = (teacherTimetable[block.teacherId] || 0n) | mask;
    }

    // 3. Parse subjects CSV into Singly Linked List
    activeSubjectsList = parseSubjectsCSV(finalSubjectsPath);

    // 4. Apply custom registered subject locks
    for (const lock of pendingSubjectLocks) {
      let matched = false;
      for (const subject of activeSubjectsList) {
        const matchCourse = subject.courseId.toUpperCase() === lock.courseId.toUpperCase();
        const matchSec = lock.section === undefined || Number(subject.section) === Number(lock.section);
        if (matchCourse && matchSec) {
          subject.isLocked = true;
          subject.reqDay = Number(lock.day);
          subject.reqStartTime = Number(lock.startTime);
          subject.assignedDay = Number(lock.day);
          subject.assignedTime = Number(lock.startTime);
          if (lock.room) subject.reqRoom = lock.room;
          if (lock.teacherId) subject.teacherId = lock.teacherId;
          matched = true;
        }
      }

      // If subject was not in the CSV, add as a new locked Subject
      if (!matched) {
        const newSub = new Subject({
          courseId: lock.courseId,
          courseName: lock.courseName || lock.courseId,
          teacherId: lock.teacherId || 'T_Default',
          section: lock.section || 1,
          hours: lock.hours || 3,
          yearLevel: lock.yearLevel || 1,
          courseType: 'Compulsory',
          isLocked: true,
          reqDay: Number(lock.day),
          reqStartTime: Number(lock.startTime),
          reqRoom: lock.room || 'N18_Room1'
        });
        newSub.assignedDay = Number(lock.day);
        newSub.assignedTime = Number(lock.startTime);
        activeSubjectsList.append(newSub);
      }
    }
  }

  // 5. Pre-assign locked subjects and sort remaining by MRV (filtered by teacherIds if provided)
  const remaining = prepareSubjects(activeSubjectsList, teacherIds);

  // 6. Solves with recursive backtracking if there are remaining subjects
  if (remaining.length > 0) {
    const solved = solveSchedule(remaining);
    if (!solved) {
      return false;
    }
  }

  // 7. Index all subjects into BST and Secondary Indexes
  activeBST = new BST();
  for (const subject of activeSubjectsList) {
    activeBST.insert(subject);
  }
  setActiveBST(activeBST);

  return true;
}

// Initial auto-schedule on startup
try {
  executeAutoSchedule();
} catch (err) {
  console.warn('Initial auto-schedule deferred:', err.message);
}

/**
 * POST /api/schedule/auto
 * Accepts JSON body { teacherIds?: string[], reset?: boolean, preserveExisting?: boolean }.
 * Filters subjects by the selected teachers (or schedules all if empty), runs Backtracking
 * while preserving existing bitmasks from previous runs, updates BST/indexes, and returns scheduled data.
 */
app.post('/api/schedule/auto', (req, res) => {
  try {
    const { teacherIds = [], reset = false, preserveExisting } = req.body || {};

    const shouldPreserve = reset
      ? false
      : (preserveExisting ?? (Array.isArray(teacherIds) && teacherIds.length > 0));

    const success = executeAutoSchedule({
      teacherIds,
      preserveExisting: shouldPreserve,
      reset: Boolean(reset)
    });

    if (!success) {
      return res.status(409).json({
        success: false,
        error: 'Unable to find a collision-free timetable schedule.'
      });
    }

    const scheduledSubjects = [];
    if (activeSubjectsList) {
      for (const s of activeSubjectsList) {
        if (s.assignedDay !== -1 && s.assignedDay !== null && s.assignedDay !== undefined) {
          scheduledSubjects.push({
            courseId: s.courseId,
            courseName: s.courseName,
            teacherId: s.teacherId,
            section: s.section,
            hours: s.hours,
            yearLevel: s.yearLevel,
            courseType: s.courseType,
            isLocked: s.isLocked,
            reqRoom: s.reqRoom,
            assignedDay: s.assignedDay,
            assignedTime: s.assignedTime
          });
        }
      }
    }

    return res.json({
      success: true,
      message: 'Automated timetable scheduling completed successfully.',
      totalSubjects: activeSubjectsList ? activeSubjectsList.size : 0,
      scheduledCount: scheduledSubjects.length,
      subjects: scheduledSubjects
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/schedule/year/:year
 * Returns the scheduled subjects for a specific year level (1–4) from scheduleByYear.
 */
app.get('/api/schedule/year/:year', (req, res) => {
  try {
    const year = parseInt(req.params.year, 10);
    if (Number.isNaN(year) || year < 1 || year > 4) {
      return res.status(400).json({
        success: false,
        error: 'Invalid year level. Please provide a year between 1 and 4.'
      });
    }

    if (!activeBST) {
      executeAutoSchedule();
    }

    const subjects = activeBST ? activeBST.getScheduleByYear(year) : [];

    return res.json({
      success: true,
      year,
      count: subjects.length,
      subjects: subjects.map((s) => ({
        courseId: s.courseId,
        courseName: s.courseName,
        teacherId: s.teacherId,
        section: s.section,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: s.isLocked,
        reqRoom: s.reqRoom,
        assignedDay: s.assignedDay,
        assignedTime: s.assignedTime
      }))
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/schedule/teacher/:teacherId
 * Returns the scheduled subjects for a specific teacher from scheduleByTeacher secondary index.
 */
app.get('/api/schedule/teacher/:teacherId', (req, res) => {
  try {
    const { teacherId } = req.params;
    if (!teacherId) {
      return res.status(400).json({
        success: false,
        error: 'Teacher ID parameter is required.'
      });
    }

    if (!activeBST) {
      executeAutoSchedule();
    }

    const subjects = activeBST ? activeBST.getScheduleByTeacher(teacherId) : [];

    return res.json({
      success: true,
      teacherId,
      count: subjects.length,
      subjects: subjects.map((s) => ({
        courseId: s.courseId,
        courseName: s.courseName,
        teacherId: s.teacherId,
        section: s.section,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: s.isLocked,
        reqRoom: s.reqRoom,
        assignedDay: s.assignedDay,
        assignedTime: s.assignedTime
      }))
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/teachers
 * Returns unique teachers available from the teacher database and subjects database.
 */
app.get('/api/teachers', (req, res) => {
  try {
    const finalTeachersPath = resolveTeacherPath(currentTeachersCsvPath);
    let teachersList = [];
    if (fs.existsSync(finalTeachersPath)) {
      teachersList = parseTeachersCSV(finalTeachersPath);
    }

    const teacherMap = new Map();
    for (const t of teachersList) {
      if (!teacherMap.has(t.teacherId)) {
        teacherMap.set(t.teacherId, {
          id: t.teacherId,
          name: t.teacherName || t.teacherId,
          unavailableSlotsCount: 0
        });
      }
      teacherMap.get(t.teacherId).unavailableSlotsCount++;
    }

    if (activeSubjectsList) {
      for (const s of activeSubjectsList) {
        if (s.teacherId && !teacherMap.has(s.teacherId)) {
          teacherMap.set(s.teacherId, {
            id: s.teacherId,
            name: s.teacherId,
            unavailableSlotsCount: 0
          });
        }
      }
    } else {
      const finalSubjectsPath = resolveSubjectPath(currentSubjectsCsvPath);
      if (fs.existsSync(finalSubjectsPath)) {
        const subs = parseSubjectsCSV(finalSubjectsPath);
        for (const s of subs) {
          if (s.teacherId && !teacherMap.has(s.teacherId)) {
            teacherMap.set(s.teacherId, {
              id: s.teacherId,
              name: s.teacherId,
              unavailableSlotsCount: 0
            });
          }
        }
      }
    }

    const teachers = Array.from(teacherMap.values()).sort((a, b) => a.id.localeCompare(b.id));

    return res.json({
      success: true,
      count: teachers.length,
      teachers
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/schedule/move
 * Receives { courseId, section, newDay, newStartTime, newRoom },
 * looks up the subject, calls validateMove(), and returns success or the collision error.
 */
app.post('/api/schedule/move', (req, res) => {
  try {
    const { courseId, section = 1, newDay, newStartTime, newRoom } = req.body;

    if (!courseId || newDay === undefined || newStartTime === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: courseId, newDay, and newStartTime are required.'
      });
    }

    if (!activeBST) {
      executeAutoSchedule();
    }

    const node = activeBST ? activeBST.search(courseId) : null;
    if (!node) {
      return res.status(404).json({
        success: false,
        error: `Course '${courseId}' not found in timetable index.`
      });
    }

    const targetSection = Number(section);
    const subject = node.subjects.find((s) => s.section === targetSection) || node.data;

    if (!subject) {
      return res.status(404).json({
        success: false,
        error: `Section ${targetSection} of course '${courseId}' not found.`
      });
    }

    // Attempt the drag-and-drop validation move
    const moveResult = validateMove(
      subject,
      parseInt(newDay, 10),
      parseInt(newStartTime, 10),
      newRoom
    );

    if (!moveResult.success) {
      return res.status(409).json({
        success: false,
        valid: false,
        error: moveResult.error,
        message: `Move rejected: ${moveResult.error}`
      });
    }

    return res.json({
      success: true,
      valid: true,
      error: null,
      message: 'Course moved successfully.',
      subject: {
        courseId: subject.courseId,
        courseName: subject.courseName,
        teacherId: subject.teacherId,
        section: subject.section,
        hours: subject.hours,
        yearLevel: subject.yearLevel,
        courseType: subject.courseType,
        isLocked: subject.isLocked,
        reqRoom: subject.reqRoom,
        assignedDay: subject.assignedDay,
        assignedTime: subject.assignedTime
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/search/:courseId
 * Searches a subject using the BST in O(log n) time.
 */
app.get('/api/search/:courseId', (req, res) => {
  try {
    const { courseId } = req.params;

    if (!activeBST) {
      executeAutoSchedule();
    }

    const node = activeBST ? activeBST.search(courseId) : null;

    if (!node) {
      return res.json({
        success: true,
        found: false,
        message: `Subject with Course ID '${courseId}' was not found in the timetable.`
      });
    }

    return res.json({
      success: true,
      found: true,
      courseId: node.key,
      courseName: node.data ? node.data.courseName : '',
      sectionsCount: node.subjects.length,
      sections: node.subjects.map((s) => ({
        section: s.section,
        teacherId: s.teacherId,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: s.isLocked,
        reqRoom: s.reqRoom,
        assignedDay: s.assignedDay,
        assignedTime: s.assignedTime
      }))
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/export/csv/:year
 * Generates and downloads a CSV file of the scheduled timetable for a year or all years.
 */
app.get('/api/export/csv/:year', (req, res) => {
  try {
    const { year } = req.params;

    if (!activeBST) {
      executeAutoSchedule();
    }

    const csvContent = exportScheduleToCSV(year, activeBST);
    const filename = year === 'all' ? 'timetable_all_years.csv' : `timetable_year_${year}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csvContent);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/schedule/save
 * Serializes the current scheduled subjects and BigInt bitmasks into a JSON file.
 */
app.post('/api/schedule/save', (req, res) => {
  try {
    const filePath = req.body?.filePath || 'data/saved_schedule.json';

    if (!activeBST || !activeSubjectsList) {
      executeAutoSchedule();
    }

    const result = saveScheduleState(filePath, activeSubjectsList);

    return res.json({
      success: true,
      message: 'Schedule state saved successfully.',
      filePath: result.filePath,
      savedCount: result.savedCount
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/schedule/load
 * Reads data/saved_schedule.json, deserializes BigInt bitmasks, and rebuilds the BST index.
 */
app.post('/api/schedule/load', (req, res) => {
  try {
    const filePath = req.body?.filePath || 'data/saved_schedule.json';
    const result = loadScheduleState(filePath);

    activeBST = result.bst;
    activeSubjectsList = result.subjectsList;
    setActiveBST(activeBST);

    return res.json({
      success: true,
      message: 'Schedule state loaded successfully.',
      totalSubjects: result.subjects.length
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/upload/subjects
 * Receives new subjects CSV content, validates it, and writes it to data/subjects.csv.
 */
app.post('/api/upload/subjects', (req, res) => {
  try {
    const csvContent = extractFileContent(req);
    if (!csvContent || typeof csvContent !== 'string' || csvContent.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No CSV content provided. Send file content via text/csv, raw multipart, or { content: "..." }.'
      });
    }

    const trimmed = csvContent.trim();
    const firstLine = trimmed.split(/\r?\n/)[0];
    if (!firstLine.toLowerCase().includes('courseid')) {
      return res.status(400).json({
        success: false,
        error: 'Invalid subjects CSV format: Header must contain "CourseID".'
      });
    }

    const dataDir = path.join(__dirname, '../data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const targetPath = path.join(dataDir, 'subjects.csv');
    fs.writeFileSync(targetPath, trimmed, 'utf-8');

    currentSubjectsCsvPath = 'data/subjects.csv';

    const lineCount = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 1;

    return res.json({
      success: true,
      message: 'Subjects CSV uploaded and saved successfully.',
      filename: 'subjects.csv',
      path: 'data/subjects.csv',
      recordsCount: Math.max(0, lineCount)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/upload/teachers
 * Receives new teachers CSV content, validates it, and writes it to data/teachers.csv.
 */
app.post('/api/upload/teachers', (req, res) => {
  try {
    const csvContent = extractFileContent(req);
    if (!csvContent || typeof csvContent !== 'string' || csvContent.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No CSV content provided. Send file content via text/csv, raw multipart, or { content: "..." }.'
      });
    }

    const trimmed = csvContent.trim();
    const firstLine = trimmed.split(/\r?\n/)[0];
    if (!firstLine.toLowerCase().includes('teacherid')) {
      return res.status(400).json({
        success: false,
        error: 'Invalid teachers CSV format: Header must contain "TeacherID".'
      });
    }

    const dataDir = path.join(__dirname, '../data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const targetPath = path.join(dataDir, 'teachers.csv');
    fs.writeFileSync(targetPath, trimmed, 'utf-8');

    currentTeachersCsvPath = 'data/teachers.csv';

    const lineCount = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 1;

    return res.json({
      success: true,
      message: 'Teachers CSV uploaded and saved successfully.',
      filename: 'teachers.csv',
      path: 'data/teachers.csv',
      recordsCount: Math.max(0, lineCount)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/upload/status
 * Returns current status of CSV input databases.
 */
app.get('/api/upload/status', (req, res) => {
  const hasCustomSubjects = fs.existsSync(path.join(__dirname, '../data/subjects.csv'));
  const hasCustomTeachers = fs.existsSync(path.join(__dirname, '../data/teachers.csv'));

  return res.json({
    success: true,
    currentSubjectsCsvPath,
    currentTeachersCsvPath,
    hasCustomSubjects,
    hasCustomTeachers,
    totalSubjectLocks: pendingSubjectLocks.length,
    totalTeacherBlocks: pendingTeacherBlocks.length
  });
});

/**
 * POST /api/preassign/lock
 * Allows locking a compulsory subject to a specific day/time/room
 * or adding a teacher unavailability block prior to clicking auto-schedule.
 */
app.post('/api/preassign/lock', (req, res) => {
  try {
    const {
      type,
      courseId,
      courseName,
      section,
      day,
      startTime,
      room,
      hours,
      yearLevel,
      teacherId,
      unavailableDay,
      unavailableStartTime,
      unavailableHours
    } = req.body || {};

    const constraintType = type || (courseId ? 'subject' : 'teacher');

    if (constraintType === 'teacher' || (!courseId && teacherId)) {
      if (!teacherId) {
        return res.status(400).json({
          success: false,
          error: 'Missing required parameter: teacherId is required for teacher block.'
        });
      }

      const blockDay = parseInt(day ?? unavailableDay, 10);
      const blockStartTime = parseInt(startTime ?? unavailableStartTime, 10);
      const blockHours = parseInt(hours ?? unavailableHours ?? 4, 10);

      if (Number.isNaN(blockDay) || blockDay < 0 || blockDay > 4) {
        return res.status(400).json({
          success: false,
          error: 'Invalid day: Must be between 0 (Monday) and 4 (Friday).'
        });
      }

      if (Number.isNaN(blockStartTime) || blockStartTime < 0 || blockStartTime > 15) {
        return res.status(400).json({
          success: false,
          error: 'Invalid startTime: Must be between 0 and 15.'
        });
      }

      const blockEntry = {
        teacherId,
        day: blockDay,
        startTime: blockStartTime,
        hours: blockHours
      };
      pendingTeacherBlocks.push(blockEntry);

      // Pre-block into active teacher bitmask immediately
      const mask = createSlotMask(blockDay, blockStartTime, blockHours);
      teacherTimetable[teacherId] = (teacherTimetable[teacherId] || 0n) | mask;

      return res.json({
        success: true,
        message: `Teacher ${teacherId} blocked on Day ${blockDay} from slot ${blockStartTime} for ${blockHours} hours.`,
        constraintType: 'teacher',
        constraint: blockEntry,
        totalSubjectLocks: pendingSubjectLocks.length,
        totalTeacherBlocks: pendingTeacherBlocks.length
      });
    } else {
      if (!courseId) {
        return res.status(400).json({
          success: false,
          error: 'Missing required parameter: courseId is required for subject pre-assignment.'
        });
      }

      const lockDay = parseInt(day, 10);
      const lockStartTime = parseInt(startTime, 10);

      if (Number.isNaN(lockDay) || lockDay < 0 || lockDay > 4) {
        return res.status(400).json({
          success: false,
          error: 'Invalid day: Must be between 0 (Monday) and 4 (Friday).'
        });
      }

      if (Number.isNaN(lockStartTime) || lockStartTime < 0 || lockStartTime > 15) {
        return res.status(400).json({
          success: false,
          error: 'Invalid startTime: Must be between 0 and 15.'
        });
      }

      const targetSection = section !== undefined ? parseInt(section, 10) : 1;
      const targetRoom = room || 'N18_Room1';
      const targetHours = hours ? parseInt(hours, 10) : 3;
      const targetYear = yearLevel ? parseInt(yearLevel, 10) : 1;

      const lockEntry = {
        courseId: courseId.toUpperCase(),
        courseName: courseName || courseId.toUpperCase(),
        section: targetSection,
        day: lockDay,
        startTime: lockStartTime,
        room: targetRoom,
        hours: targetHours,
        yearLevel: targetYear,
        teacherId: teacherId || null
      };

      // 1. Check collision with already registered pending locks
      for (const existingLock of pendingSubjectLocks) {
        if (existingLock.day === lockDay) {
          const startA = existingLock.startTime;
          const endA = startA + existingLock.hours;
          const startB = lockStartTime;
          const endB = startB + targetHours;
          const overlap = Math.max(startA, startB) < Math.min(endA, endB);

          if (overlap) {
            // Allow updating the exact same course and section
            if (
              existingLock.courseId === lockEntry.courseId &&
              existingLock.section === lockEntry.section
            ) {
              continue;
            }
            if (existingLock.yearLevel === targetYear) {
              return res.status(409).json({
                success: false,
                error: `Pre-assignment conflict: Year ${targetYear} already has ${existingLock.courseId} locked at this time.`,
                conflictDetail: 'Year Collision'
              });
            }
            if (existingLock.room && existingLock.room === targetRoom) {
              return res.status(409).json({
                success: false,
                error: `Pre-assignment conflict: Room ${targetRoom} already reserved by ${existingLock.courseId}.`,
                conflictDetail: 'Room Collision'
              });
            }
            if (existingLock.teacherId && teacherId && existingLock.teacherId === teacherId) {
              return res.status(409).json({
                success: false,
                error: `Pre-assignment conflict: Teacher ${teacherId} already teaching ${existingLock.courseId}.`,
                conflictDetail: 'Teacher Collision'
              });
            }
          }
        }
      }

      // 2. Check collision with teacher unavailability constraints
      const mask = createSlotMask(lockDay, lockStartTime, targetHours);
      if (teacherId && teacherTimetable[teacherId] && (teacherTimetable[teacherId] & mask) !== 0n) {
        return res.status(409).json({
          success: false,
          error: `Pre-assignment conflict: Teacher ${teacherId} is unavailable on Day ${lockDay} at slot ${lockStartTime}.`,
          conflictDetail: 'Teacher Collision'
        });
      }

      // 3. Check collision with existing locked compulsory courses
      if (activeSubjectsList) {
        for (const sub of activeSubjectsList) {
          if (sub.isLocked && sub.assignedDay === lockDay) {
            if (
              sub.courseId.toUpperCase() === lockEntry.courseId &&
              Number(sub.section) === lockEntry.section
            ) {
              continue;
            }
            const startA = sub.assignedTime ?? sub.reqStartTime;
            const endA = startA + sub.hours;
            const startB = lockStartTime;
            const endB = startB + targetHours;
            const overlap = Math.max(startA, startB) < Math.min(endA, endB);

            if (overlap) {
              if (sub.yearLevel === targetYear) {
                return res.status(409).json({
                  success: false,
                  error: `Pre-assignment conflict: Year ${targetYear} already has locked compulsory course ${sub.courseId}.`,
                  conflictDetail: 'Year Collision'
                });
              }
              if (sub.reqRoom && sub.reqRoom === targetRoom) {
                return res.status(409).json({
                  success: false,
                  error: `Pre-assignment conflict: Room ${targetRoom} is locked by compulsory course ${sub.courseId}.`,
                  conflictDetail: 'Room Collision'
                });
              }
              if (sub.teacherId && teacherId && sub.teacherId === teacherId) {
                return res.status(409).json({
                  success: false,
                  error: `Pre-assignment conflict: Teacher ${teacherId} is teaching locked compulsory course ${sub.courseId}.`,
                  conflictDetail: 'Teacher Collision'
                });
              }
            }
          }
        }
      }

      pendingSubjectLocks.push(lockEntry);

      // Reserve slot in active bitmask timetables
      assignSlot(lockEntry.teacherId, lockEntry.room, lockEntry.yearLevel, mask);

      // If active timetable is loaded, apply immediately to active list
      if (activeSubjectsList) {
        for (const sub of activeSubjectsList) {
          if (
            sub.courseId.toUpperCase() === lockEntry.courseId &&
            Number(sub.section) === lockEntry.section
          ) {
            sub.isLocked = true;
            sub.reqDay = lockDay;
            sub.reqStartTime = lockStartTime;
            sub.reqRoom = targetRoom;
            sub.assignedDay = lockDay;
            sub.assignedTime = lockStartTime;
          }
        }
      }

      return res.json({
        success: true,
        message: `Course ${lockEntry.courseId} Sec ${lockEntry.section} pre-assigned to Day ${lockDay} at slot ${lockStartTime} in ${targetRoom}.`,
        constraintType: 'subject',
        constraint: lockEntry,
        totalSubjectLocks: pendingSubjectLocks.length,
        totalTeacherBlocks: pendingTeacherBlocks.length
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/preassign/locks
 * Returns the currently registered pre-assigned subject locks and teacher blocks.
 */
app.get('/api/preassign/locks', (req, res) => {
  return res.json({
    success: true,
    subjectLocks: pendingSubjectLocks,
    teacherBlocks: pendingTeacherBlocks,
    totalSubjectLocks: pendingSubjectLocks.length,
    totalTeacherBlocks: pendingTeacherBlocks.length
  });
});

/**
 * POST /api/preassign/clear
 * Clears all registered custom subject locks and teacher blocks.
 */
app.post('/api/preassign/clear', (req, res) => {
  pendingSubjectLocks = [];
  pendingTeacherBlocks = [];
  return res.json({
    success: true,
    message: 'All pre-assigned constraints and teacher blocks have been cleared.'
  });
});

// Start listening if run directly from node
if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  app.listen(PORT, () => {
    console.log(`\n============================================================`);
    console.log(`🌐 SmartSchedule Web Server running at: http://localhost:${PORT}`);
    console.log(`📅 Frontend UI: http://localhost:${PORT}/index.html`);
    console.log(`============================================================\n`);
  });
}

export default app;
export { app };
