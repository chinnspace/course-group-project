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
    assignedTime = null
  ) {
    if (typeof params === 'object' && params !== null) {
      this.courseId = params.courseId !== undefined && params.courseId !== null ? String(params.courseId).trim() : '';
      this.courseName = params.courseName !== undefined && params.courseName !== null ? String(params.courseName).trim() : '';
      this.teacherId = params.teacherId !== undefined && params.teacherId !== null ? String(params.teacherId).trim() : '';
      this.section = params.section !== undefined ? Number(params.section) : 1;
      this.hours = params.hours !== undefined ? Number(params.hours) : 0;
      this.yearLevel = params.yearLevel !== undefined ? Number(params.yearLevel) : 1;
      this.courseType = params.courseType ?? 'Department';
      this.isLocked = Boolean(params.isLocked);
      this.reqDay = params.reqDay !== undefined ? Number(params.reqDay) : -1;
      this.reqStartTime = params.reqStartTime !== undefined ? Number(params.reqStartTime) : -1;
      this.assignedDay = params.assignedDay !== undefined && params.assignedDay !== null ? Number(params.assignedDay) : null;
      this.assignedTime = params.assignedTime !== undefined && params.assignedTime !== null ? Number(params.assignedTime) : null;
    } else {
      this.courseId = params !== undefined && params !== null ? String(params).trim() : '';
      this.courseName = courseName !== undefined && courseName !== null ? String(courseName).trim() : '';
      this.teacherId = teacherId !== undefined && teacherId !== null ? String(teacherId).trim() : '';
      this.section = section !== undefined ? Number(section) : 1;
      this.hours = hours !== undefined ? Number(hours) : 0;
      this.yearLevel = yearLevel !== undefined ? Number(yearLevel) : 1;
      this.courseType = courseType ?? 'Department';
      this.isLocked = Boolean(isLocked);
      this.reqDay = reqDay !== undefined ? Number(reqDay) : -1;
      this.reqStartTime = reqStartTime !== undefined ? Number(reqStartTime) : -1;
      this.assignedDay = assignedDay !== undefined && assignedDay !== null ? Number(assignedDay) : null;
      this.assignedTime = assignedTime !== undefined && assignedTime !== null ? Number(assignedTime) : null;
    }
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
      ...overrides
    });
  }
}

export default Subject;
