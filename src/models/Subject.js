/**
 * Parses a boolean flag from boolean, number, or string ('true'/'false').
 * @param {any} value
 * @param {boolean} [defaultValue=false]
 * @returns {boolean}
 */
function parseBooleanFlag(value, defaultValue = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === '') return false;
  }
  return defaultValue;
}

/**
 * Parses co-teachers from an array or semicolon-separated string (e.g. "T_A;T_B").
 * @param {string|Array<string>|any} value
 * @returns {string[]}
 */
function parseCoTeachers(value) {
  let rawList = [];
  if (Array.isArray(value)) {
    rawList = value;
  } else if (typeof value === 'string') {
    rawList = value.split(';');
  } else {
    return [];
  }

  const seen = new Set();
  const result = [];
  for (const entry of rawList) {
    const trimmed = entry !== undefined && entry !== null ? String(entry).trim() : '';
    if (trimmed) {
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    }
  }
  return result;
}

/**
 * Represents an academic subject / course section in the timetable scheduler.
 */
export class Subject {
  /**
   * @param {Object|string} params - An options object or courseId string.
   * @param {string} [courseName]
   * @param {string} [teacherId]
   * @param {number} [section=1]
   * @param {number} [hours=0]
   * @param {number} [yearLevel=1]
   * @param {'Compulsory'|'Department'} [courseType='Department']
   * @param {boolean} [isLocked=false]
   * @param {number} [reqDay=-1]
   * @param {number} [reqStartTime=-1]
   * @param {number|null} [assignedDay=null]
   * @param {number|null} [assignedTime=null]
   * @param {boolean} [isJointSession=false]
   * @param {string[]|string} [coTeachers=[]]
   */
  constructor(
    params = {},
    courseName,
    teacherId,
    section = 1,
    hours = 0,
    yearLevel = 1,
    courseType = 'Department',
    isLocked = false,
    reqDay = -1,
    reqStartTime = -1,
    assignedDay = null,
    assignedTime = null,
    isJointSession = false,
    coTeachers = []
  ) {
    if (typeof params === 'object' && params !== null) {
      this.courseId = params.courseId !== undefined && params.courseId !== null ? String(params.courseId).trim() : '';
      this.courseName = params.courseName !== undefined && params.courseName !== null ? String(params.courseName).trim() : '';
      this.teacherId = params.teacherId !== undefined && params.teacherId !== null ? String(params.teacherId).trim() : '';
      this.section = params.section !== undefined ? Number(params.section) : 1;
      this.hours = params.hours !== undefined ? Number(params.hours) : 0;
      this.yearLevel = params.yearLevel !== undefined ? Number(params.yearLevel) : 1;
      this.courseType = params.courseType ?? 'Department';
      this.isLocked = parseBooleanFlag(params.isLocked, false);
      this.reqDay = params.reqDay !== undefined ? Number(params.reqDay) : -1;
      this.reqStartTime = params.reqStartTime !== undefined ? Number(params.reqStartTime) : -1;
      this.assignedDay = params.assignedDay !== undefined && params.assignedDay !== null ? Number(params.assignedDay) : null;
      this.assignedTime = params.assignedTime !== undefined && params.assignedTime !== null ? Number(params.assignedTime) : null;
      this.isJointSession = parseBooleanFlag(params.isJointSession ?? params.IsJointSession, false);
      this.coTeachers = parseCoTeachers(params.coTeachers ?? params.CoTeachers);
    } else {
      this.courseId = params !== undefined && params !== null ? String(params).trim() : '';
      this.courseName = courseName !== undefined && courseName !== null ? String(courseName).trim() : '';
      this.teacherId = teacherId !== undefined && teacherId !== null ? String(teacherId).trim() : '';
      this.section = section !== undefined ? Number(section) : 1;
      this.hours = hours !== undefined ? Number(hours) : 0;
      this.yearLevel = yearLevel !== undefined ? Number(yearLevel) : 1;
      this.courseType = courseType ?? 'Department';
      this.isLocked = parseBooleanFlag(isLocked, false);
      this.reqDay = reqDay !== undefined ? Number(reqDay) : -1;
      this.reqStartTime = reqStartTime !== undefined ? Number(reqStartTime) : -1;
      this.assignedDay = assignedDay !== undefined && assignedDay !== null ? Number(assignedDay) : null;
      this.assignedTime = assignedTime !== undefined && assignedTime !== null ? Number(assignedTime) : null;
      this.isJointSession = parseBooleanFlag(isJointSession, false);
      this.coTeachers = parseCoTeachers(coTeachers);
    }
  }

  /**
   * Returns all unique teacher IDs (primary teacherId + coTeachers).
   * @returns {string[]}
   */
  getAllTeachers() {
    const seen = new Set();
    const list = [];
    for (const t of [this.teacherId, ...(this.coTeachers || [])]) {
      const trimmed = t !== undefined && t !== null ? String(t).trim() : '';
      if (trimmed) {
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(trimmed);
        }
      }
    }
    return list;
  }

  /**
   * Creates a duplicate of this Subject with optional overrides.
   * @param {Partial<Subject>} overrides
   * @returns {Subject}
   */
  clone(overrides = {}) {
    return new Subject({
      courseId: this.courseId,
      courseName: this.courseName,
      teacherId: this.teacherId,
      section: this.section,
      hours: this.hours,
      yearLevel: this.yearLevel,
      courseType: this.courseType,
      isLocked: this.isLocked,
      reqDay: this.reqDay,
      reqStartTime: this.reqStartTime,
      assignedDay: this.assignedDay,
      assignedTime: this.assignedTime,
      isJointSession: this.isJointSession,
      coTeachers: [...this.coTeachers],
      ...overrides
    });
  }
}

export default Subject;
