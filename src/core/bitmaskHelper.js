/**
 * Bitmask Helper for Timetable Scheduling using BigInt.
 *
 * Each day has a default of 16 slots (four 4-hour blocks: 0-3, 4-7, 8-11, 12-15).
 * A week of 5 days (days 0-4) maps slots to bit indices:
 *   bitIndex = day * SLOTS_PER_DAY + slotIndex
 *
 * 2D Bitmasking Model:
 * - Teacher Timetable: Tracks time slot occupancy per teacher to prevent double-booking.
 * - Year Level Timetable: Tracks time slot occupancy per cohort/year level to prevent class clashes.
 *
 * BigInt enables arbitrary-precision bitwise operations without overflow.
 */

export const SLOTS_PER_DAY = 16;
export const TOTAL_DAYS = 5;

/**
 * Global/module-level timetable state trackers (2D: Teacher, Year Level):
 * - teacherTimetable: { [teacherId: string]: BigInt }
 * - yearTimetable:    Array of BigInt of size 5 (indices 0..4, years 1..4 use 1..4)
 */
export const teacherTimetable = {};
export const yearTimetable = new Array(5).fill(0n);

/**
 * Resets all global timetable bitmasks to 0n.
 */
export function resetTimetables() {
  for (const key of Object.keys(teacherTimetable)) {
    delete teacherTimetable[key];
  }
  for (let i = 0; i < yearTimetable.length; i++) {
    yearTimetable[i] = 0n;
  }
}

/**
 * Normalizes teacherId by trimming whitespace.
 *
 * @param {string|any} teacherId
 * @returns {string} Trimmed string or empty string
 */
export function normalizeTeacherId(teacherId) {
  if (teacherId === undefined || teacherId === null) return '';
  return String(teacherId).trim();
}

/**
 * Resolves a teacherId to an existing key in teacherTimetable (case-insensitively)
 * or returns the trimmed teacherId.
 *
 * @param {string|any} teacherId
 * @returns {string}
 */
export function findTeacherKey(teacherId) {
  const trimmed = normalizeTeacherId(teacherId);
  if (!trimmed) return '';
  if (teacherTimetable[trimmed] !== undefined) return trimmed;
  const lower = trimmed.toLowerCase();
  for (const existingKey of Object.keys(teacherTimetable)) {
    if (existingKey.trim().toLowerCase() === lower) {
      return existingKey;
    }
  }
  return trimmed;
}

/**
 * Creates a BigInt slot mask for a given day, start time, and duration (hours).
 * Strictly uses BigInt literals (1n << BigInt(...)) so slots beyond bit 31 never overflow to 0n.
 *
 * @param {number|bigint} day - Day index (0 = Monday, ..., 4 = Friday)
 * @param {number|bigint} startTime - Start hour/slot within the day (e.g. 0, 4, 8, 12)
 * @param {number|bigint} [hours=1] - Duration in hours/slots
 * @param {number|bigint} [slotsPerDay=SLOTS_PER_DAY]
 * @returns {bigint} A BigInt bitmask with bits set for each slot
 */
export function createSlotMask(day, startTime, hours = 1, slotsPerDay = SLOTS_PER_DAY) {
  let mask = 0n;
  const d = BigInt(day ?? 0);
  const start = BigInt(startTime ?? 0);
  const duration = BigInt(hours ?? 1);
  const spd = BigInt(slotsPerDay || SLOTS_PER_DAY);

  for (let h = 0n; h < duration; h++) {
    const bitPos = d * spd + start + h;
    mask |= 1n << BigInt(bitPos);
  }
  return mask;
}

/**
 * Converts a list of teacher unavailability constraints into BigInt masks
 * and Bitwise ORs (|) them into `teacherTimetable`.
 *
 * @param {Array<Object>} unavailabilityList - List of unavailability objects from parseTeachersCSV
 */
export function preBlockTeacherUnavailability(unavailabilityList = []) {
  for (const item of unavailabilityList) {
    if (!item || !item.teacherId) continue;
    const teacherId = findTeacherKey(item.teacherId);
    if (!teacherId) continue;

    const day = item.unavailableDay ?? item.day ?? 0;
    const startTime = item.unavailableStartTime ?? item.startTime ?? 0;
    const hours = item.unavailableHours ?? item.hours ?? 1;

    const mask = createSlotMask(day, startTime, hours);
    teacherTimetable[teacherId] = (teacherTimetable[teacherId] || 0n) | mask;
  }
}

/**
 * Extracts all unique normalized teacher IDs from a Subject, array, or single teacherId.
 * Includes primary teacherId and any coTeachers.
 *
 * @param {string|Array<string>|Object} input
 * @returns {string[]}
 */
export function getSubjectTeachers(input) {
  if (!input) return [];
  let raw = [];
  if (typeof input === 'object' && !Array.isArray(input)) {
    raw = [input.teacherId, ...(Array.isArray(input.coTeachers) ? input.coTeachers : [])];
  } else if (Array.isArray(input)) {
    raw = input;
  } else {
    raw = [input];
  }

  const seen = new Set();
  const result = [];
  for (const t of raw) {
    const trimmed = normalizeTeacherId(t);
    if (trimmed) {
      const lower = trimmed.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        result.push(trimmed);
      }
    }
  }
  return result;
}

/**
 * Normalizes overloaded bitmask function arguments:
 * - (subjectObj, slotMask)
 * - (teacherIdOrTeachersArray, yearLevel, slotMask)
 *
 * @private
 */
function parseBitmaskArgs(teacherIdOrSubject, yearLevelOrSlotMask, slotMask) {
  if (typeof teacherIdOrSubject === 'object' && teacherIdOrSubject !== null && !Array.isArray(teacherIdOrSubject)) {
    return {
      teachers: getSubjectTeachers(teacherIdOrSubject),
      year: teacherIdOrSubject.yearLevel,
      mask: typeof yearLevelOrSlotMask === 'bigint' ? yearLevelOrSlotMask : BigInt(yearLevelOrSlotMask)
    };
  }
  return {
    teachers: getSubjectTeachers(teacherIdOrSubject),
    year: yearLevelOrSlotMask,
    mask: typeof slotMask === 'bigint' ? slotMask : BigInt(slotMask)
  };
}

/**
 * Enforces hard locks and pre-blocks constraints:
 * Ensures every subject with isLocked === true immediately reserves its bits
 * in both teacherTimetable and yearTimetable before backtracking starts.
 * If isJointSession === true, multiple sections of the same courseId are allowed
 * to share the exact same LockDay and LockStartTime without throwing a conflict,
 * while still blocking teacher(s) (including coTeachers) and year level against
 * other courses or teacher unavailabilities.
 * Also supports optional teacher unavailability list.
 *
 * @param {Array<import('../models/Subject.js').Subject>|import('../models/LinkedList.js').LinkedList|Array<Object>} subjectsOrConstraints
 * @param {Array<Object>} [maybeTeachersOrSubjects=[]]
 */
export function preBlockConstraints(subjectsOrConstraints = [], maybeTeachersOrSubjects = []) {
  let subjects = [];
  let teachers = [];

  const extractList = (arg) => {
    if (!arg) return [];
    if (typeof arg.toArray === 'function') return arg.toArray();
    if (Array.isArray(arg)) return arg;
    if (typeof arg === 'object' && arg.head) {
      const res = [];
      let cur = arg.head;
      while (cur) {
        if (cur.data) res.push(cur.data);
        cur = cur.next;
      }
      return res;
    }
    return [];
  };

  const list1 = extractList(subjectsOrConstraints);
  const list2 = extractList(maybeTeachersOrSubjects);

  if (list1.length > 0 && (list1[0].unavailableDay !== undefined || list1[0].unavailableStartTime !== undefined)) {
    teachers = list1;
    subjects = list2;
  } else if (list2.length > 0 && (list2[0].unavailableDay !== undefined || list2[0].unavailableStartTime !== undefined)) {
    subjects = list1;
    teachers = list2;
  } else {
    subjects = list1;
    teachers = list2;
  }

  // Pre-block teacher unavailabilities if provided
  if (teachers.length > 0) {
    preBlockTeacherUnavailability(teachers);
  }

  // Tracks bits placed by earlier sections of an isJointSession course at a fixed (courseId, day, startTime)
  const jointSessionMasks = new Map();

  // Immediately reserve bits in both teacherTimetable and yearTimetable for all locked subjects
  for (const subject of subjects) {
    if (subject && subject.isLocked) {
      const day = subject.reqDay !== null && subject.reqDay !== undefined && subject.reqDay !== -1
        ? Number(subject.reqDay)
        : (subject.assignedDay !== null && subject.assignedDay !== undefined && subject.assignedDay !== -1
          ? Number(subject.assignedDay)
          : null);

      const startTime = subject.reqStartTime !== null && subject.reqStartTime !== undefined && subject.reqStartTime !== -1
        ? Number(subject.reqStartTime)
        : (subject.assignedTime !== null && subject.assignedTime !== undefined && subject.assignedTime !== -1
          ? Number(subject.assignedTime)
          : null);

      if (day !== null && startTime !== null && day >= 0 && startTime >= 0) {
        const hours = subject.hours || 1;
        const slotMask = createSlotMask(day, startTime, hours);
        const subjectTeachers = getSubjectTeachers(subject);
        const sec = subject.section !== undefined && subject.section !== null && subject.section !== ''
          ? ` Sec ${subject.section}`
          : '';

        if (subject.isJointSession && subject.courseId) {
          const jointKey = `${String(subject.courseId).trim().toUpperCase()}|${day}|${startTime}`;
          let entry = jointSessionMasks.get(jointKey);
          if (!entry) {
            entry = { teacherMasks: {}, yearMasks: {} };
            jointSessionMasks.set(jointKey, entry);
          }

          // Check teachers against external timetables (excluding bits placed by same joint session)
          for (const teacher of subjectTeachers) {
            const tKey = findTeacherKey(teacher);
            const tCurrent = (tKey && teacherTimetable[tKey]) || 0n;
            const tJointOwn = entry.teacherMasks[tKey.toLowerCase()] || 0n;
            if (((tCurrent & ~tJointOwn) & slotMask) !== 0n) {
              throw new Error(`Pre-assignment conflict for ${subject.courseId}${sec}: Teacher or Year collision`);
            }
          }

          // Check year level against external timetables (excluding bits placed by same joint session)
          const year = subject.yearLevel;
          if (year !== undefined && year !== null && year >= 0 && year < yearTimetable.length) {
            const yCurrent = yearTimetable[year] || 0n;
            const yJointOwn = entry.yearMasks[year] || 0n;
            if (((yCurrent & ~yJointOwn) & slotMask) !== 0n) {
              throw new Error(`Pre-assignment conflict for ${subject.courseId}${sec}: Teacher or Year collision`);
            }
          }

          // Reserve bits for all teachers and year level
          assignSlot(subjectTeachers, subject.yearLevel, slotMask);

          // Record joint session ownership for subsequent sections of the same courseId
          for (const teacher of subjectTeachers) {
            const tKey = findTeacherKey(teacher);
            if (tKey) {
              const lower = tKey.toLowerCase();
              entry.teacherMasks[lower] = (entry.teacherMasks[lower] || 0n) | slotMask;
            }
          }
          if (year !== undefined && year !== null && year >= 0 && year < yearTimetable.length) {
            entry.yearMasks[year] = (entry.yearMasks[year] || 0n) | slotMask;
          }
        } else {
          // Standard non-joint locked subject: any existing bit collision must throw
          if (checkCollision(subjectTeachers, subject.yearLevel, slotMask)) {
            throw new Error(`Pre-assignment conflict for ${subject.courseId}${sec}: Teacher or Year collision`);
          }
          assignSlot(subjectTeachers, subject.yearLevel, slotMask);
        }

        subject.assignedDay = day;
        subject.assignedTime = startTime;
      }
    }
  }
}

/**
 * Checks for timetable collisions across 2D constraints: teacher(s) and year level timetables.
 * Performs a Bitwise AND (&) with the slotMask across both timetables.
 * Returns true if any collision occurs (result !== 0n).
 *
 * Supports:
 *   checkCollision(teacherIdOrTeachersArray, yearLevel, slotMask)
 *   checkCollision(subjectInstance, slotMask)
 *
 * @param {string|string[]|Object} teacherIdOrSubject
 * @param {number|bigint} yearLevelOrSlotMask
 * @param {bigint|number} [slotMask]
 * @returns {boolean} True if collision detected, false if available
 */
export function checkCollision(teacherIdOrSubject, yearLevelOrSlotMask, slotMask) {
  const { teachers, year, mask } = parseBitmaskArgs(teacherIdOrSubject, yearLevelOrSlotMask, slotMask);

  const yMask =
    year !== undefined && year !== null && year >= 0 && year < yearTimetable.length
      ? yearTimetable[year] || 0n
      : 0n;

  if ((yMask & mask) !== 0n) {
    return true;
  }

  for (const teacher of teachers) {
    const tKey = findTeacherKey(teacher);
    const tMask = (tKey && teacherTimetable[tKey]) || 0n;
    if ((tMask & mask) !== 0n) {
      return true;
    }
  }

  return false;
}

/**
 * Determines which constraint caused the collision (2D: Teacher Collision or Year Collision).
 *
 * @param {string|string[]|Object} teacherIdOrSubject
 * @param {number|bigint} yearLevelOrSlotMask
 * @param {bigint|number} [slotMask]
 * @returns {'Teacher Collision'|'Year Collision'|null}
 */
export function getCollisionDetails(teacherIdOrSubject, yearLevelOrSlotMask, slotMask) {
  const { teachers, year, mask } = parseBitmaskArgs(teacherIdOrSubject, yearLevelOrSlotMask, slotMask);

  for (const teacher of teachers) {
    const tKey = findTeacherKey(teacher);
    const tMask = (tKey && teacherTimetable[tKey]) || 0n;
    if ((tMask & mask) !== 0n) return 'Teacher Collision';
  }

  const yMask =
    year !== undefined && year !== null && year >= 0 && year < yearTimetable.length
      ? yearTimetable[year] || 0n
      : 0n;
  if ((yMask & mask) !== 0n) return 'Year Collision';

  return null;
}

/**
 * Assigns a slot by Bitwise ORing (|) the slotMask into teacherTimetable and yearTimetable.
 *
 * Supports:
 *   assignSlot(teacherIdOrTeachersArray, yearLevel, slotMask)
 * and
 *   assignSlot(subjectInstance, slotMask)
 *
 * @param {string|string[]|Object} teacherIdOrSubject
 * @param {number|bigint} yearLevelOrSlotMask
 * @param {bigint|number} [slotMask]
 */
export function assignSlot(teacherIdOrSubject, yearLevelOrSlotMask, slotMask) {
  const { teachers, year, mask } = parseBitmaskArgs(teacherIdOrSubject, yearLevelOrSlotMask, slotMask);

  for (const rawTeacherId of teachers) {
    const teacherId = findTeacherKey(rawTeacherId);
    if (teacherId) {
      teacherTimetable[teacherId] = (teacherTimetable[teacherId] || 0n) | mask;
    }
  }
  if (year !== undefined && year !== null && year >= 0 && year < yearTimetable.length) {
    yearTimetable[year] = (yearTimetable[year] || 0n) | mask;
  }
}

/**
 * Removes a slot from teacherTimetable and yearTimetable using Bitwise AND NOT (& ~).
 * Used for backtracking (Phase 4) and drag-and-drop validation (Phase 5).
 *
 * Supports:
 *   removeSlot(teacherIdOrTeachersArray, yearLevel, slotMask)
 * and
 *   removeSlot(subjectInstance, slotMask)
 *
 * @param {string|string[]|Object} teacherIdOrSubject
 * @param {number|bigint} yearLevelOrSlotMask
 * @param {bigint|number} [slotMask]
 */
export function removeSlot(teacherIdOrSubject, yearLevelOrSlotMask, slotMask) {
  const { teachers, year, mask } = parseBitmaskArgs(teacherIdOrSubject, yearLevelOrSlotMask, slotMask);

  for (const rawTeacherId of teachers) {
    const teacherId = findTeacherKey(rawTeacherId);
    if (teacherId && teacherTimetable[teacherId] !== undefined) {
      teacherTimetable[teacherId] &= ~mask;
    }
  }
  if (year !== undefined && year !== null && year >= 0 && year < yearTimetable.length) {
    yearTimetable[year] = (yearTimetable[year] || 0n) & ~mask;
  }
}

export default {
  SLOTS_PER_DAY,
  TOTAL_DAYS,
  teacherTimetable,
  yearTimetable,
  resetTimetables,
  createSlotMask,
  normalizeTeacherId,
  findTeacherKey,
  getSubjectTeachers,
  preBlockTeacherUnavailability,
  preBlockConstraints,
  checkCollision,
  getCollisionDetails,
  assignSlot,
  removeSlot
};
