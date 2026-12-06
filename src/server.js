import express from 'express';
import fs from 'fs';
import path from 'path';
import url from 'url';
import { fileURLToPath } from 'url';
import { Subject } from './models/Subject.js';
import { LinkedList } from './models/LinkedList.js';
import { BST, setActiveBST } from './models/BST.js';
import { parseSubjectsCSV, parseTeachersCSV } from './core/csvParser.js';
import {
  resetTimetables,
  createSlotMask,
  preBlockTeacherUnavailability,
  checkCollision,
  getCollisionDetails,
  teacherTimetable,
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
      const boundary = boundaryMatch ? '--' + boundaryMatch[1].trim().replace(/^"|"$/g, '') : null;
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

/**
 * Extracts one or more CSV payloads (`subjectsCsv` / `teachersCsv`) from
 * multipart/form-data, JSON body, or raw text/csv requests.
 *
 * @param {express.Request} req
 * @returns {{ subjectsCsv: string|null, teachersCsv: string|null }}
 */
export function extractUploadedCSVs(req) {
  let subjectsCsv = null;
  let teachersCsv = null;

  if (!req) return { subjectsCsv, teachersCsv };

  const classifyByContent = (text) => {
    const firstLine = String(text || '').trim().split(/\r?\n/)[0].toLowerCase();
    if (firstLine.includes('courseid')) return 'subjects';
    if (firstLine.includes('teacherid')) return 'teachers';
    return null;
  };

  if (typeof req.body === 'string') {
    const kind = classifyByContent(req.body);
    if (kind === 'subjects') subjectsCsv = req.body;
    else if (kind === 'teachers') teachersCsv = req.body;
    return { subjectsCsv, teachersCsv };
  }

  if (Buffer.isBuffer(req.body)) {
    const raw = req.body.toString('utf-8');
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      const boundaryMatch = contentType.match(/boundary=([^;]+)/i);
      const boundary = boundaryMatch ? '--' + boundaryMatch[1].trim().replace(/^"|"$/g, '') : null;
      if (boundary && raw.includes(boundary)) {
        const parts = raw.split(boundary);
        for (const part of parts) {
          const headerEnd = part.indexOf('\r\n\r\n');
          if (headerEnd === -1) continue;
          const headersPart = part.slice(0, headerEnd);
          let content = part.slice(headerEnd + 4);
          if (content.endsWith('\r\n--')) content = content.slice(0, -4);
          else if (content.endsWith('\r\n')) content = content.slice(0, -2);

          const trimmed = content.trim();
          if (!trimmed) continue;

          const nameMatch = headersPart.match(/name="([^"]+)"/i);
          const filenameMatch = headersPart.match(/filename="([^"]+)"/i);
          const fieldName = (nameMatch ? nameMatch[1] : '').toLowerCase();
          const fileName = (filenameMatch ? filenameMatch[1] : '').toLowerCase();

          if (fieldName.includes('subject') || fileName.includes('subject')) {
            subjectsCsv = trimmed;
          } else if (fieldName.includes('teacher') || fileName.includes('teacher')) {
            teachersCsv = trimmed;
          } else {
            const detected = classifyByContent(trimmed);
            if (detected === 'subjects') subjectsCsv = trimmed;
            else if (detected === 'teachers') teachersCsv = trimmed;
          }
        }
        return { subjectsCsv, teachersCsv };
      }
    }

    const kind = classifyByContent(raw);
    if (kind === 'subjects') subjectsCsv = raw;
    else if (kind === 'teachers') teachersCsv = raw;
    return { subjectsCsv, teachersCsv };
  }

  if (req.body && typeof req.body === 'object') {
    if (typeof req.body.subjectsCsv === 'string' && req.body.subjectsCsv.trim()) {
      subjectsCsv = req.body.subjectsCsv;
    } else if (typeof req.body.subjects === 'string' && req.body.subjects.trim()) {
      subjectsCsv = req.body.subjects;
    }

    if (typeof req.body.teachersCsv === 'string' && req.body.teachersCsv.trim()) {
      teachersCsv = req.body.teachersCsv;
    } else if (typeof req.body.teachers === 'string' && req.body.teachers.trim()) {
      teachersCsv = req.body.teachers;
    }

    if (!subjectsCsv && !teachersCsv && typeof req.body.content === 'string') {
      const explicitType = String(req.body.type || '').toLowerCase();
      if (explicitType === 'subjects') subjectsCsv = req.body.content;
      else if (explicitType === 'teachers') teachersCsv = req.body.content;
      else {
        const detected = classifyByContent(req.body.content);
        if (detected === 'subjects') subjectsCsv = req.body.content;
        else if (detected === 'teachers') teachersCsv = req.body.content;
      }
    }
  }

  return { subjectsCsv, teachersCsv };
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
          reqStartTime: Number(lock.startTime)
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
            isJointSession: Boolean(s.isJointSession),
            coTeachers: Array.isArray(s.coTeachers) ? s.coTeachers : [],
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
        isJointSession: Boolean(s.isJointSession),
        coTeachers: Array.isArray(s.coTeachers) ? s.coTeachers : [],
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
        isJointSession: Boolean(s.isJointSession),
        coTeachers: Array.isArray(s.coTeachers) ? s.coTeachers : [],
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

    const addTeacherFromSubject = (sub) => {
      const list = [sub.teacherId, ...(Array.isArray(sub.coTeachers) ? sub.coTeachers : [])];
      for (const rawId of list) {
        const tId = rawId ? String(rawId).trim() : '';
        if (tId && !teacherMap.has(tId)) {
          teacherMap.set(tId, {
            id: tId,
            name: tId,
            unavailableSlotsCount: 0
          });
        }
      }
    };

    if (activeSubjectsList) {
      for (const s of activeSubjectsList) {
        addTeacherFromSubject(s);
      }
    } else {
      const finalSubjectsPath = resolveSubjectPath(currentSubjectsCsvPath);
      if (fs.existsSync(finalSubjectsPath)) {
        const subs = parseSubjectsCSV(finalSubjectsPath);
        for (const s of subs) {
          addTeacherFromSubject(s);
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
 * Receives { courseId, section, newDay, newStartTime },
 * looks up the subject, calls validateMove(), and returns success or the collision error.
 */
app.post('/api/schedule/move', (req, res) => {
  try {
    const { courseId, section = 1, newDay, newStartTime } = req.body;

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
      parseInt(newStartTime, 10)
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
        isJointSession: Boolean(subject.isJointSession),
        coTeachers: Array.isArray(subject.coTeachers) ? subject.coTeachers : [],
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
        isJointSession: Boolean(s.isJointSession),
        coTeachers: Array.isArray(s.coTeachers) ? s.coTeachers : [],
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
 * GET /api/export/csv/teacher/:teacherId
 * Generates and downloads a CSV file of the scheduled timetable for a specific teacher.
 */
app.get('/api/export/csv/teacher/:teacherId', (req, res) => {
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
    const csvContent = exportScheduleToCSV('all', subjects);
    const safeTeacher = String(teacherId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `timetable_teacher_${safeTeacher}.csv`;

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
 * Builds a serializable full workspace snapshot (subjects, locks, bitmasks, teacherUnavailabilities).
 */
function buildWorkspaceSnapshot() {
  if (!activeBST || !activeSubjectsList) {
    executeAutoSchedule();
  }

  const subjects = activeSubjectsList
    ? activeSubjectsList.toArray().map((s) => ({
        courseId: s.courseId,
        courseName: s.courseName,
        teacherId: s.teacherId,
        section: s.section,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: Boolean(s.isLocked),
        reqDay: s.reqDay,
        reqStartTime: s.reqStartTime,
        assignedDay: s.assignedDay,
        assignedTime: s.assignedTime,
        isJointSession: Boolean(s.isJointSession),
        coTeachers: Array.isArray(s.coTeachers) ? [...s.coTeachers] : []
      }))
    : [];

  const serializedTeacherTimetable = {};
  for (const [tId, mask] of Object.entries(teacherTimetable)) {
    serializedTeacherTimetable[tId] = typeof mask === 'bigint' ? mask.toString() : String(mask);
  }

  const serializedYearTimetable = Array.from(yearTimetable).map((mask) =>
    typeof mask === 'bigint' ? mask.toString() : String(mask)
  );

  const finalTeachersPath = resolveTeacherPath(currentTeachersCsvPath);
  const teacherUnavailabilities = fs.existsSync(finalTeachersPath)
    ? parseTeachersCSV(finalTeachersPath)
    : [];

  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    totalSubjects: subjects.length,
    subjects,
    locks: {
      subjectLocks: pendingSubjectLocks.map((l) => ({ ...l })),
      teacherBlocks: pendingTeacherBlocks.map((b) => ({ ...b }))
    },
    teacherUnavailabilities,
    bitmasks: {
      teacherTimetable: serializedTeacherTimetable,
      yearTimetable: serializedYearTimetable
    },
    sources: {
      subjectsCsvPath: currentSubjectsCsvPath,
      teachersCsvPath: currentTeachersCsvPath
    }
  };
}

/**
 * GET /api/workspace/export
 * Returns the full workspace state (subjects, assignments, locks, BigInt bitmasks)
 * as JSON (and sets download headers when ?download=1).
 */
app.get('/api/workspace/export', (req, res) => {
  try {
    const snapshot = buildWorkspaceSnapshot();
    if (req.query.download === '1' || req.query.download === 'true') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="workspace.json"');
    }
    return res.json(snapshot);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/workspace/load
 * Restores full workspace state (subjects, assignments, locks, bitmasks),
 * rebuilds BigInt bitmasks, LinkedList, BST, and secondary indexes.
 */
app.post('/api/workspace/load', (req, res) => {
  try {
    const rawBody = req.body?.workspace || req.body;
    if (!rawBody || !Array.isArray(rawBody.subjects)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid workspace payload: "subjects" array is required.'
      });
    }

    // 1. Reset active bitmask state
    resetTimetables();

    // 2. Restore pending locks and teacher blocks
    const locksObj = rawBody.locks || {};
    pendingSubjectLocks = Array.isArray(locksObj.subjectLocks)
      ? locksObj.subjectLocks.map((l) => ({ ...l }))
      : Array.isArray(rawBody.subjectLocks)
        ? rawBody.subjectLocks.map((l) => ({ ...l }))
        : [];
    pendingTeacherBlocks = Array.isArray(locksObj.teacherBlocks)
      ? locksObj.teacherBlocks.map((b) => ({ ...b }))
      : Array.isArray(rawBody.teacherBlocks)
        ? rawBody.teacherBlocks.map((b) => ({ ...b }))
        : [];

    // 3. Restore or rebuild BigInt bitmasks
    if (rawBody.bitmasks) {
      if (rawBody.bitmasks.teacherTimetable && typeof rawBody.bitmasks.teacherTimetable === 'object') {
        for (const [tId, maskStr] of Object.entries(rawBody.bitmasks.teacherTimetable)) {
          teacherTimetable[tId] = BigInt(maskStr);
        }
      }
      if (Array.isArray(rawBody.bitmasks.yearTimetable)) {
        for (let i = 0; i < rawBody.bitmasks.yearTimetable.length && i < yearTimetable.length; i++) {
          yearTimetable[i] = BigInt(rawBody.bitmasks.yearTimetable[i]);
        }
      }
    } else if (Array.isArray(rawBody.teacherUnavailabilities)) {
      preBlockTeacherUnavailability(rawBody.teacherUnavailabilities);
    }

    // Ensure custom teacher blocks are present in teacherTimetable
    for (const block of pendingTeacherBlocks) {
      if (block && block.teacherId) {
        const mask = createSlotMask(block.day, block.startTime, block.hours || 1);
        teacherTimetable[block.teacherId] = (teacherTimetable[block.teacherId] || 0n) | mask;
      }
    }

    // 4. Reconstruct Subject LinkedList and re-assert assigned/locked slot bitmasks
    const nextSubjectsList = new LinkedList();
    const nextBST = new BST();
    let scheduledCount = 0;

    for (const item of rawBody.subjects) {
      const sub = new Subject({
        courseId: item.courseId,
        courseName: item.courseName,
        teacherId: item.teacherId,
        section: item.section,
        hours: item.hours,
        yearLevel: item.yearLevel,
        courseType: item.courseType,
        isLocked: item.isLocked,
        reqDay: item.reqDay,
        reqStartTime: item.reqStartTime,
        assignedDay: item.assignedDay,
        assignedTime: item.assignedTime,
        isJointSession: item.isJointSession,
        coTeachers: item.coTeachers
      });

      const hasAssigned =
        sub.assignedDay !== null &&
        sub.assignedDay !== undefined &&
        sub.assignedDay !== -1 &&
        sub.assignedTime !== null &&
        sub.assignedTime !== undefined &&
        sub.assignedTime !== -1;

      if (hasAssigned) {
        const mask = createSlotMask(sub.assignedDay, sub.assignedTime, sub.hours || 1);
        assignSlot(sub, mask);
        scheduledCount++;
      } else if (sub.isLocked && sub.reqDay >= 0 && sub.reqStartTime >= 0) {
        sub.assignedDay = sub.reqDay;
        sub.assignedTime = sub.reqStartTime;
        const mask = createSlotMask(sub.reqDay, sub.reqStartTime, sub.hours || 1);
        assignSlot(sub, mask);
        scheduledCount++;
      }

      nextSubjectsList.append(sub);
      nextBST.insert(sub);
    }

    activeSubjectsList = nextSubjectsList;
    activeBST = nextBST;
    setActiveBST(activeBST);

    return res.json({
      success: true,
      message: 'Workspace restored and BigInt bitmasks + BST indexes rebuilt successfully.',
      totalSubjects: activeSubjectsList.size,
      scheduledCount,
      locksCount: pendingSubjectLocks.length + pendingTeacherBlocks.length,
      subjects: activeSubjectsList.toArray().map((s) => ({
        courseId: s.courseId,
        courseName: s.courseName,
        teacherId: s.teacherId,
        section: s.section,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: s.isLocked,
        isJointSession: Boolean(s.isJointSession),
        coTeachers: Array.isArray(s.coTeachers) ? s.coTeachers : [],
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
 * POST /api/upload
 * Unified CSV upload endpoint accepting subjects.csv and/or teachers.csv via
 * multipart/form-data, JSON ({ subjectsCsv, teachersCsv }), or raw text/csv.
 * Validates headers, writes to data/, and dynamically reloads scheduler state without server restart.
 */
app.post('/api/upload', (req, res) => {
  try {
    const { subjectsCsv, teachersCsv } = extractUploadedCSVs(req);

    if (!subjectsCsv && !teachersCsv) {
      return res.status(400).json({
        success: false,
        error: 'No valid CSV content provided. Upload subjects.csv and/or teachers.csv with CourseID / TeacherID headers.'
      });
    }

    const dataDir = path.join(__dirname, '../data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    let subjectsRecordsCount = null;
    let teachersRecordsCount = null;

    if (subjectsCsv) {
      const trimmedSubjects = subjectsCsv.trim();
      const firstLine = trimmedSubjects.split(/\r?\n/)[0];
      if (!firstLine.toLowerCase().includes('courseid')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid subjects CSV format: Header must contain "CourseID".'
        });
      }
      fs.writeFileSync(path.join(dataDir, 'subjects.csv'), trimmedSubjects, 'utf-8');
      currentSubjectsCsvPath = 'data/subjects.csv';
      pendingSubjectLocks = [];
      subjectsRecordsCount = Math.max(0, trimmedSubjects.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 1);
    }

    if (teachersCsv) {
      const trimmedTeachers = teachersCsv.trim();
      const firstLine = trimmedTeachers.split(/\r?\n/)[0];
      if (!firstLine.toLowerCase().includes('teacherid')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid teachers CSV format: Header must contain "TeacherID".'
        });
      }
      fs.writeFileSync(path.join(dataDir, 'teachers.csv'), trimmedTeachers, 'utf-8');
      currentTeachersCsvPath = 'data/teachers.csv';
      pendingTeacherBlocks = [];
      teachersRecordsCount = Math.max(0, trimmedTeachers.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 1);
    }

    // Dynamically reload scheduler state, bitmasks, and BST indexes without server restart
    const solved = executeAutoSchedule({ reset: true });
    if (!solved) {
      return res.status(409).json({
        success: false,
        error: 'CSVs saved, but no collision-free schedule could be generated from the uploaded constraints.'
      });
    }

    return res.json({
      success: true,
      message: 'CSV dataset(s) uploaded and scheduler state reloaded successfully.',
      uploadedSubjects: Boolean(subjectsCsv),
      uploadedTeachers: Boolean(teachersCsv),
      subjectsRecordsCount,
      teachersRecordsCount,
      totalSubjects: activeSubjectsList ? activeSubjectsList.size : 0
    });
  } catch (error) {
    return res.status(400).json({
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
 * Allows locking a compulsory subject to a specific day/time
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
      const targetHours = hours ? parseInt(hours, 10) : 3;
      const targetYear = yearLevel ? parseInt(yearLevel, 10) : 1;

      const lockEntry = {
        courseId: courseId.toUpperCase(),
        courseName: courseName || courseId.toUpperCase(),
        section: targetSection,
        day: lockDay,
        startTime: lockStartTime,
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

      // Reserve slot in active bitmask timetables (2D: teacher & year level)
      assignSlot(lockEntry.teacherId, lockEntry.yearLevel, mask);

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
            sub.assignedDay = lockDay;
            sub.assignedTime = lockStartTime;
          }
        }
      }

      return res.json({
        success: true,
        message: `Course ${lockEntry.courseId} Sec ${lockEntry.section} pre-assigned to Day ${lockDay} at slot ${lockStartTime}.`,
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
