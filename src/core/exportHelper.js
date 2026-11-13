import fs from 'fs';
import path from 'path';
import { Subject } from '../models/Subject.js';
import { LinkedList } from '../models/LinkedList.js';
import { BST, setActiveBST } from '../models/BST.js';
import {
  resetTimetables,
  teacherTimetable,
  roomTimetable,
  yearTimetable
} from './bitmaskHelper.js';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/**
 * Formats a time slot into a readable HH:MM string with half-hour granularity (e.g. 0 -> "08:00", 1 -> "08:30").
 * @param {number} slot
 * @returns {string}
 */
function formatSlot(slot) {
  if (slot === null || slot === undefined) return 'N/A';
  const totalMinutes = 8 * 60 + Number(slot) * 30;
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Escapes a field for CSV output (wraps in quotes if contains comma, quote, or newline).
 * @param {any} val
 * @returns {string}
 */
function escapeCSVField(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Formats scheduled subjects for a given year (1-4) or all years into a downloadable CSV string.
 *
 * @param {number|string} [yearLevel='all'] - 1, 2, 3, 4 or 'all'
 * @param {BST|Array<Array<Subject>>|Array<Subject>} [scheduleDataSource]
 * @returns {string} Formatted CSV text
 */
export function exportScheduleToCSV(yearLevel = 'all', scheduleDataSource) {
  let subjects = [];

  if (scheduleDataSource instanceof BST) {
    if (yearLevel === 'all' || !yearLevel || Number(yearLevel) === 0) {
      for (let y = 1; y <= 4; y++) {
        subjects.push(...scheduleDataSource.getScheduleByYear(y));
      }
    } else {
      subjects = scheduleDataSource.getScheduleByYear(Number(yearLevel));
    }
  } else if (Array.isArray(scheduleDataSource)) {
    if (scheduleDataSource.length > 0 && Array.isArray(scheduleDataSource[0])) {
      // 2D array by year
      if (yearLevel === 'all' || !yearLevel || Number(yearLevel) === 0) {
        for (let y = 1; y <= 4; y++) {
          if (scheduleDataSource[y]) subjects.push(...scheduleDataSource[y]);
        }
      } else {
        subjects = scheduleDataSource[Number(yearLevel)] || [];
      }
    } else {
      // Flat list of subjects
      subjects =
        yearLevel === 'all' || !yearLevel
          ? scheduleDataSource
          : scheduleDataSource.filter((s) => s.yearLevel === Number(yearLevel));
    }
  }

  // Sort by YearLevel, AssignedDay, AssignedTime, CourseID, Section
  const sorted = [...subjects].sort((a, b) => {
    const yearDiff = (a.yearLevel ?? 0) - (b.yearLevel ?? 0);
    if (yearDiff !== 0) return yearDiff;
    const dayDiff = (a.assignedDay ?? 0) - (b.assignedDay ?? 0);
    if (dayDiff !== 0) return dayDiff;
    const timeDiff = (a.assignedTime ?? 0) - (b.assignedTime ?? 0);
    if (timeDiff !== 0) return timeDiff;
    const idDiff = (a.courseId || '').localeCompare(b.courseId || '');
    if (idDiff !== 0) return idDiff;
    return (a.section ?? 0) - (b.section ?? 0);
  });

  const headers = [
    'CourseID',
    'CourseName',
    'TeacherID',
    'Section',
    'Hours',
    'YearLevel',
    'CourseType',
    'AssignedDay',
    'AssignedDayName',
    'AssignedTime',
    'AssignedTimeFormatted',
    'EndTimeFormatted',
    'ReqRoom',
    'IsLocked'
  ];

  const rows = [headers.join(',')];

  for (const s of sorted) {
    const dayIndex = s.assignedDay;
    const dayName =
      dayIndex !== null && dayIndex !== undefined && dayIndex >= 0 && dayIndex < DAY_NAMES.length
        ? DAY_NAMES[dayIndex]
        : '';
    const startTimeFormatted = s.assignedTime !== null ? formatSlot(s.assignedTime) : '';
    const endTimeFormatted =
      s.assignedTime !== null && s.hours ? formatSlot(s.assignedTime + s.hours) : '';

    const row = [
      escapeCSVField(s.courseId),
      escapeCSVField(s.courseName),
      escapeCSVField(s.teacherId),
      escapeCSVField(s.section),
      escapeCSVField(s.hours),
      escapeCSVField(s.yearLevel),
      escapeCSVField(s.courseType),
      escapeCSVField(s.assignedDay !== null ? s.assignedDay : ''),
      escapeCSVField(dayName),
      escapeCSVField(s.assignedTime !== null ? s.assignedTime : ''),
      escapeCSVField(startTimeFormatted),
      escapeCSVField(endTimeFormatted),
      escapeCSVField(s.reqRoom),
      escapeCSVField(s.isLocked ? 'true' : 'false')
    ];

    rows.push(row.join(','));
  }

  return rows.join('\r\n');
}

/**
 * Serializes the current scheduled subjects and converts BigInt bitmasks to strings (.toString())
 * so they can be safely saved into a JSON file.
 *
 * @param {string} [filePath='data/saved_schedule.json']
 * @param {LinkedList|Array<Subject>} subjectsList
 * @param {Object} [bitmaskStates] - { teacherTimetable, roomTimetable, yearTimetable }
 * @returns {{ success: boolean, filePath: string, savedCount: number }}
 */
export function saveScheduleState(
  filePath = 'data/saved_schedule.json',
  subjectsList,
  bitmaskStates = {}
) {
  const resolvedPath = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);

  // Ensure parent directory exists
  const parentDir = path.dirname(resolvedPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  // Extract subjects array
  let subjects = [];
  if (subjectsList instanceof LinkedList) {
    subjects = subjectsList.toArray();
  } else if (Array.isArray(subjectsList)) {
    subjects = subjectsList;
  }

  const serializedSubjects = subjects.map((s) => ({
    courseId: s.courseId,
    courseName: s.courseName,
    teacherId: s.teacherId,
    section: s.section,
    hours: s.hours,
    yearLevel: s.yearLevel,
    courseType: s.courseType,
    isLocked: s.isLocked,
    reqDay: s.reqDay,
    reqStartTime: s.reqStartTime,
    reqRoom: s.reqRoom,
    assignedDay: s.assignedDay,
    assignedTime: s.assignedTime
  }));

  // Convert BigInts to strings for JSON compatibility
  const tTimetable = bitmaskStates.teacherTimetable || teacherTimetable;
  const rTimetable = bitmaskStates.roomTimetable || roomTimetable;
  const yTimetable = bitmaskStates.yearTimetable || yearTimetable;

  const serializedTeacherTimetable = {};
  for (const [tId, mask] of Object.entries(tTimetable)) {
    serializedTeacherTimetable[tId] = typeof mask === 'bigint' ? mask.toString() : String(mask);
  }

  const serializedRoomTimetable = {};
  for (const [rId, mask] of Object.entries(rTimetable)) {
    serializedRoomTimetable[rId] = typeof mask === 'bigint' ? mask.toString() : String(mask);
  }

  const serializedYearTimetable = Array.from(yTimetable).map((mask) =>
    typeof mask === 'bigint' ? mask.toString() : String(mask)
  );

  const payload = {
    version: '1.0',
    savedAt: new Date().toISOString(),
    totalSubjects: serializedSubjects.length,
    subjects: serializedSubjects,
    bitmasks: {
      teacherTimetable: serializedTeacherTimetable,
      roomTimetable: serializedRoomTimetable,
      yearTimetable: serializedYearTimetable
    }
  };

  fs.writeFileSync(resolvedPath, JSON.stringify(payload, null, 2), 'utf-8');

  return {
    success: true,
    filePath: resolvedPath,
    savedCount: serializedSubjects.length
  };
}

/**
 * Reads data/saved_schedule.json, parses bitmask strings back into BigInt,
 * and rebuilds the in-memory BST and scheduleByYear secondary index.
 *
 * @param {string} [filePath='data/saved_schedule.json']
 * @returns {{ success: boolean, bst: BST, subjectsList: LinkedList, subjects: Subject[] }}
 */
export function loadScheduleState(filePath = 'data/saved_schedule.json') {
  const resolvedPath = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`File not found: ${resolvedPath}`);
  }

  const raw = fs.readFileSync(resolvedPath, 'utf-8');
  const data = JSON.parse(raw);

  // 1. Reset current timetables
  resetTimetables();

  // 2. Restore BigInt bitmask states
  if (data.bitmasks) {
    if (data.bitmasks.teacherTimetable) {
      for (const [tId, maskStr] of Object.entries(data.bitmasks.teacherTimetable)) {
        teacherTimetable[tId] = BigInt(maskStr);
      }
    }

    if (data.bitmasks.roomTimetable) {
      for (const [rId, maskStr] of Object.entries(data.bitmasks.roomTimetable)) {
        roomTimetable[rId] = BigInt(maskStr);
      }
    }

    if (data.bitmasks.yearTimetable && Array.isArray(data.bitmasks.yearTimetable)) {
      for (let i = 0; i < data.bitmasks.yearTimetable.length && i < yearTimetable.length; i++) {
        yearTimetable[i] = BigInt(data.bitmasks.yearTimetable[i]);
      }
    }
  }

  // 3. Reconstruct Subject objects and Singly Linked List
  const subjectsList = new LinkedList();
  const subjects = [];

  for (const s of data.subjects || []) {
    const subject = new Subject({
      courseId: s.courseId,
      courseName: s.courseName,
      teacherId: s.teacherId,
      section: s.section,
      hours: s.hours,
      yearLevel: s.yearLevel,
      courseType: s.courseType,
      isLocked: s.isLocked,
      reqDay: s.reqDay,
      reqStartTime: s.reqStartTime,
      reqRoom: s.reqRoom,
      assignedDay: s.assignedDay,
      assignedTime: s.assignedTime
    });

    subjectsList.append(subject);
    subjects.push(subject);
  }

  // 4. Rebuild BST and scheduleByYear Secondary Index
  const bst = new BST();
  for (const sub of subjects) {
    bst.insert(sub);
  }
  setActiveBST(bst);

  return {
    success: true,
    bst,
    subjectsList,
    subjects
  };
}

export default {
  exportScheduleToCSV,
  saveScheduleState,
  loadScheduleState
};
