import fs from 'fs';
import path from 'path';
import { Subject } from '../models/Subject.js';
import { LinkedList } from '../models/LinkedList.js';

/**
 * Parses raw CSV string content into an array of row objects.
 * Handles CRLF/LF line endings, quoted fields containing commas, and trimmed entries.
 *
 * @param {string} csvText - Raw CSV text
 * @returns {Array<Object>} Array of objects with header keys
 */
export function parseCSVText(csvText) {
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentField += '"';
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentField.trim());
      currentField = '';
      if (currentRow.some((field) => field.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((field) => field.length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length === 0) return [];

  const headers = rows[0].map((h) => h.trim());
  const parsedRecords = [];

  for (let r = 1; r < rows.length; r++) {
    const rowValues = rows[r];
    const record = {};
    headers.forEach((header, index) => {
      record[header] = rowValues[index] !== undefined ? rowValues[index] : '';
    });
    parsedRecords.push(record);
  }

  return parsedRecords;
}

/**
 * Resolves a file path, checking cwd and case-insensitive matching if necessary.
 *
 * @param {string} filePath
 * @param {string} defaultRelativePath
 * @returns {string}
 */
function resolveFilePath(filePath, defaultRelativePath) {
  const target = filePath || defaultRelativePath;
  if (fs.existsSync(target)) {
    return target;
  }
  const fromCwd = path.resolve(process.cwd(), target);
  if (fs.existsSync(fromCwd)) {
    return fromCwd;
  }
  const dir = path.dirname(fromCwd);
  const base = path.basename(fromCwd).toLowerCase();
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir);
    const matched = files.find((f) => f.toLowerCase() === base);
    if (matched) {
      return path.join(dir, matched);
    }
  }
  return target;
}

/**
 * Case-insensitive property getter from a row object.
 *
 * @param {Object} row
 * @param {...string} possibleNames
 * @returns {string|undefined}
 */
function getColumnValue(row, ...possibleNames) {
  for (const name of possibleNames) {
    if (row[name] !== undefined) return row[name];
    const lower = name.toLowerCase();
    for (const key of Object.keys(row)) {
      if (key.toLowerCase() === lower) {
        return row[key];
      }
    }
  }
  return undefined;
}

/**
 * Parses the Subjects CSV file into a LinkedList of Subject instances.
 * Rule: If Sections > 1 (e.g., 2), clone and create separate Subject nodes
 * (section: 1, section: 2) and append them individually to the LinkedList.
 * If LockDay !== -1, set isLocked = true.
 *
 * @param {string} [filePath='data/Sample_Subjects_Input_Database.csv']
 * @returns {LinkedList} A LinkedList populated with Subject nodes
 */
export function parseSubjectsCSV(filePath = 'data/Sample_Subjects_Input_Database.csv') {
  const resolvedPath = resolveFilePath(filePath, 'data/sample_subjects_input_database.csv');
  const fileContent = fs.readFileSync(resolvedPath, 'utf-8');
  const records = parseCSVText(fileContent);

  const subjectList = new LinkedList();

  for (const record of records) {
    const courseId = (getColumnValue(record, 'CourseID', 'courseId', 'course_id') || '').trim();
    const courseName = (getColumnValue(record, 'CourseName', 'courseName', 'course_name') || '').trim();
    const teacherId = (getColumnValue(record, 'TeacherID', 'teacherId', 'teacher_id') || '').trim();
    const hours = parseInt(getColumnValue(record, 'Hours', 'hours') || '0', 10);
    const sectionsCount = parseInt(getColumnValue(record, 'Sections', 'sections') || '1', 10);
    const yearLevel = parseInt(getColumnValue(record, 'YearLevel', 'yearLevel', 'year_level') || '1', 10);
    const courseType = getColumnValue(record, 'CourseType', 'courseType', 'course_type') || 'Department';
    const lockDay = parseInt(getColumnValue(record, 'LockDay', 'lockDay', 'lock_day') || '-1', 10);
    const lockStartTime = parseInt(getColumnValue(record, 'LockStartTime', 'lockStartTime', 'lock_start_time') || '-1', 10);
    const rawJoint = (getColumnValue(record, 'IsJointSession', 'isJointSession', 'is_joint_session') || '').trim().toLowerCase();
    const isJointSession = rawJoint === 'true' || rawJoint === '1' || rawJoint === 'yes';
    const rawCoTeachers = (getColumnValue(record, 'CoTeachers', 'coTeachers', 'co_teachers') || '').trim();
    const coTeachers = rawCoTeachers
      ? rawCoTeachers.split(';').map((t) => t.trim()).filter(Boolean)
      : [];

    const isLocked = lockDay !== -1;
    const count = Number.isNaN(sectionsCount) || sectionsCount < 1 ? 1 : sectionsCount;

    // Instantiate distinct Subject instances for each section
    for (let s = 1; s <= count; s++) {
      const sectionSubject = new Subject({
        courseId,
        courseName,
        teacherId,
        section: s,
        hours,
        yearLevel,
        courseType,
        isLocked,
        reqDay: lockDay,
        reqStartTime: lockStartTime,
        assignedDay: null,
        assignedTime: null,
        isJointSession,
        coTeachers
      });
      subjectList.append(sectionSubject);
    }
  }

  return subjectList;
}

/**
 * Parses the Teachers CSV file into an array of teacher unavailability constraint objects.
 *
 * @param {string} [filePath='data/Sample_Teachers_Input_Database.csv']
 * @returns {Array<Object>} Array of teacher unavailability objects
 */
export function parseTeachersCSV(filePath = 'data/Sample_Teachers_Input_Database.csv') {
  const resolvedPath = resolveFilePath(filePath, 'data/sample_teachers_input_database.csv');
  const fileContent = fs.readFileSync(resolvedPath, 'utf-8');
  const records = parseCSVText(fileContent);

  const unavailabilities = [];

  for (const record of records) {
    const teacherId = (getColumnValue(record, 'TeacherID', 'teacherId', 'teacher_id') || '').trim();
    const teacherName = (getColumnValue(record, 'TeacherName', 'teacherName', 'teacher_name') || '').trim();
    const unavailableDay = parseInt(getColumnValue(record, 'UnavailableDay', 'unavailableDay', 'day') || '0', 10);
    const unavailableStartTime = parseInt(getColumnValue(record, 'UnavailableStartTime', 'unavailableStartTime', 'startTime') || '0', 10);
    const unavailableHours = parseInt(getColumnValue(record, 'UnavailableHours', 'unavailableHours', 'hours') || '0', 10);

    unavailabilities.push({
      teacherId,
      teacherName,
      unavailableDay,
      unavailableStartTime,
      unavailableHours,
      // Common aliases for ease of access in Phase 2
      day: unavailableDay,
      startTime: unavailableStartTime,
      hours: unavailableHours
    });
  }

  return unavailabilities;
}

export default {
  parseCSVText,
  parseSubjectsCSV,
  parseTeachersCSV
};
