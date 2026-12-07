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
 * Parses raw Subjects CSV text into a LinkedList of Subject instances.
 * When `options.strict === true`, validates required headers and field ranges
 * and throws descriptive Error messages on malformed input.
 *
 * @param {string} fileContent
 * @param {{ strict?: boolean }} [options={}]
 * @returns {LinkedList}
 */
export function parseSubjectsCSVText(fileContent, options = {}) {
  const strict = Boolean(options.strict);
  if (typeof fileContent !== 'string' || fileContent.trim().length === 0) {
    if (strict) {
      throw new Error('Subjects CSV content is empty.');
    }
    return new LinkedList();
  }

  const trimmed = fileContent.trim();
  const firstLine = trimmed.split(/\r?\n/)[0].toLowerCase();
  if (strict) {
    if (!firstLine.includes('courseid')) {
      throw new Error('Invalid subjects CSV format: Header must contain "CourseID".');
    }
    if (!firstLine.includes('teacherid') || !firstLine.includes('hours')) {
      throw new Error('Invalid subjects CSV format: Header must contain "CourseID", "TeacherID", and "Hours".');
    }
  }

  const records = parseCSVText(fileContent);
  if (strict && records.length === 0) {
    throw new Error('Invalid subjects CSV: File contains headers only with no subject rows.');
  }

  const subjectList = new LinkedList();

  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const rowNum = i + 2; // 1-based line number including header
    const courseId = (getColumnValue(record, 'CourseID', 'courseId', 'course_id') || '').trim();
    const courseName = (getColumnValue(record, 'CourseName', 'courseName', 'course_name') || '').trim();
    const teacherId = (getColumnValue(record, 'TeacherID', 'teacherId', 'teacher_id') || '').trim();
    const rawHours = getColumnValue(record, 'Hours', 'hours');
    const hours = parseInt(rawHours !== undefined && rawHours !== '' ? rawHours : '0', 10);
    const rawSections = getColumnValue(record, 'Sections', 'sections');
    const sectionsCount = parseInt(rawSections !== undefined && rawSections !== '' ? rawSections : '1', 10);
    const rawYear = getColumnValue(record, 'YearLevel', 'yearLevel', 'year_level');
    const yearLevel = parseInt(rawYear !== undefined && rawYear !== '' ? rawYear : '1', 10);
    const courseType = getColumnValue(record, 'CourseType', 'courseType', 'course_type') || 'Department';
    const rawLockDay = getColumnValue(record, 'LockDay', 'lockDay', 'lock_day');
    const lockDay = parseInt(rawLockDay !== undefined && rawLockDay !== '' ? rawLockDay : '-1', 10);
    const rawLockStart = getColumnValue(record, 'LockStartTime', 'lockStartTime', 'lock_start_time');
    const lockStartTime = parseInt(rawLockStart !== undefined && rawLockStart !== '' ? rawLockStart : '-1', 10);
    const rawJoint = (getColumnValue(record, 'IsJointSession', 'isJointSession', 'is_joint_session') || '').trim().toLowerCase();
    const isJointSession = rawJoint === 'true' || rawJoint === '1' || rawJoint === 'yes';
    const rawCoTeachers = (getColumnValue(record, 'CoTeachers', 'coTeachers', 'co_teachers') || '').trim();
    const coTeachers = rawCoTeachers
      ? rawCoTeachers.split(';').map((t) => t.trim()).filter(Boolean)
      : [];

    if (strict) {
      if (!courseId) {
        throw new Error(`Malformed subjects CSV at row ${rowNum}: Missing CourseID.`);
      }
      if (!teacherId) {
        throw new Error(`Malformed subjects CSV at row ${rowNum} (${courseId}): Missing TeacherID.`);
      }
      if (Number.isNaN(hours) || hours < 1 || hours > 16) {
        throw new Error(`Malformed subjects CSV at row ${rowNum} (${courseId}): Hours must be an integer between 1 and 16.`);
      }
      if (Number.isNaN(sectionsCount) || sectionsCount < 1) {
        throw new Error(`Malformed subjects CSV at row ${rowNum} (${courseId}): Sections must be an integer >= 1.`);
      }
      if (Number.isNaN(yearLevel) || yearLevel < 1 || yearLevel > 4) {
        throw new Error(`Malformed subjects CSV at row ${rowNum} (${courseId}): YearLevel must be between 1 and 4.`);
      }
      if (Number.isNaN(lockDay) || lockDay < -1 || lockDay > 4) {
        throw new Error(`Malformed subjects CSV at row ${rowNum} (${courseId}): LockDay must be -1 or 0..4.`);
      }
      if (lockDay !== -1 && (Number.isNaN(lockStartTime) || lockStartTime < 0 || lockStartTime + hours > 16)) {
        throw new Error(
          `Malformed subjects CSV at row ${rowNum} (${courseId}): LockStartTime (${rawLockStart}) with duration ${hours}h exceeds daily 16-slot bounds.`
        );
      }
    }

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
  return parseSubjectsCSVText(fileContent);
}

/**
 * Parses raw Teachers CSV text into an array of teacher unavailability constraint objects.
 * When `options.strict === true`, validates required headers and slot bounds.
 *
 * @param {string} fileContent
 * @param {{ strict?: boolean }} [options={}]
 * @returns {Array<Object>}
 */
export function parseTeachersCSVText(fileContent, options = {}) {
  const strict = Boolean(options.strict);
  if (typeof fileContent !== 'string' || fileContent.trim().length === 0) {
    if (strict) {
      throw new Error('Teachers CSV content is empty.');
    }
    return [];
  }

  const trimmed = fileContent.trim();
  const firstLine = trimmed.split(/\r?\n/)[0].toLowerCase();
  if (strict && !firstLine.includes('teacherid')) {
    throw new Error('Invalid teachers CSV format: Header must contain "TeacherID".');
  }

  const records = parseCSVText(fileContent);
  const unavailabilities = [];

  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const rowNum = i + 2;
    const teacherId = (getColumnValue(record, 'TeacherID', 'teacherId', 'teacher_id') || '').trim();
    const teacherName = (getColumnValue(record, 'TeacherName', 'teacherName', 'teacher_name') || '').trim();
    const rawDay = getColumnValue(record, 'UnavailableDay', 'unavailableDay', 'day');
    const unavailableDay = parseInt(rawDay !== undefined && rawDay !== '' ? rawDay : '0', 10);
    const rawStart = getColumnValue(record, 'UnavailableStartTime', 'unavailableStartTime', 'startTime');
    const unavailableStartTime = parseInt(rawStart !== undefined && rawStart !== '' ? rawStart : '0', 10);
    const rawHours = getColumnValue(record, 'UnavailableHours', 'unavailableHours', 'hours');
    const unavailableHours = parseInt(rawHours !== undefined && rawHours !== '' ? rawHours : '0', 10);

    if (strict) {
      if (!teacherId) {
        throw new Error(`Malformed teachers CSV at row ${rowNum}: Missing TeacherID.`);
      }
      if (Number.isNaN(unavailableDay) || unavailableDay < 0 || unavailableDay > 4) {
        throw new Error(`Malformed teachers CSV at row ${rowNum} (${teacherId}): UnavailableDay must be between 0 and 4.`);
      }
      if (Number.isNaN(unavailableStartTime) || unavailableStartTime < 0 || unavailableStartTime > 15) {
        throw new Error(`Malformed teachers CSV at row ${rowNum} (${teacherId}): UnavailableStartTime must be between 0 and 15.`);
      }
      if (Number.isNaN(unavailableHours) || unavailableHours < 0 || unavailableStartTime + unavailableHours > 16) {
        throw new Error(`Malformed teachers CSV at row ${rowNum} (${teacherId}): UnavailableHours exceeds daily 16-slot bounds.`);
      }
    }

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

/**
 * Parses the Teachers CSV file into an array of teacher unavailability constraint objects.
 *
 * @param {string} [filePath='data/Sample_Teachers_Input_Database.csv']
 * @returns {Array<Object>} Array of teacher unavailability objects
 */
export function parseTeachersCSV(filePath = 'data/Sample_Teachers_Input_Database.csv') {
  const resolvedPath = resolveFilePath(filePath, 'data/sample_teachers_input_database.csv');
  const fileContent = fs.readFileSync(resolvedPath, 'utf-8');
  return parseTeachersCSVText(fileContent);
}

export default {
  parseCSVText,
  parseSubjectsCSVText,
  parseSubjectsCSV,
  parseTeachersCSVText,
  parseTeachersCSV
};
