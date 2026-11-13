/**
 * Bitmask Helper for Timetable Scheduling using BigInt.
 *
 * Each day has a default of 16 slots (four 4-hour blocks: 0-3, 4-7, 8-11, 12-15).
 * A week of 5 days (days 0-4) maps slots to bit indices:
 *   bitIndex = day * SLOTS_PER_DAY + slotIndex
 *
 * BigInt enables arbitrary-precision bitwise operations without overflow.
 */

export const SLOTS_PER_DAY = 16;
export const TOTAL_DAYS = 5;

/**
 * Global/module-level timetable state trackers:
 * - teacherTimetable: { [teacherId: string]: BigInt }
 * - roomTimetable:    { [roomId: string]: BigInt }
 * - yearTimetable:    Array of BigInt of size 5 (indices 0..4, years 1..4 use 1..4)
 */
export const teacherTimetable = {};
export const roomTimetable = {};
export const yearTimetable = new Array(5).fill(0n);

/**
 * Resets all global timetable bitmasks to 0n.
 */
export function resetTimetables() {
  for (const key of Object.keys(teacherTimetable)) {
    delete teacherTimetable[key];
  }
  for (const key of Object.keys(roomTimetable)) {
    delete roomTimetable[key];
  }
  for (let i = 0; i < yearTimetable.length; i++) {
    yearTimetable[i] = 0n;
  }
}

/**
 * Creates a BigInt slot mask for a given day, start time, and duration (hours).
 *
 * @param {number} day - Day index (0 = Monday, ..., 4 = Friday)
 * @param {number} startTime - Start hour/slot within the day (e.g. 0, 4, 8, 12)
 * @param {number} [hours=1] - Duration in hours/slots
 * @param {number} [slotsPerDay=SLOTS_PER_DAY]
 * @returns {bigint} A BigInt bitmask with bits set for each slot
 */
export function createSlotMask(day, startTime, hours = 1, slotsPerDay = SLOTS_PER_DAY) {
  let mask = 0n;
  const d = Number(day);
  const start = Number(startTime);
  const duration = Number(hours);

  for (let h = 0; h < duration; h++) {
    const bitPos = BigInt(d * slotsPerDay + (start + h));
    mask |= 1n << bitPos;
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
    const teacherId = item.teacherId;
    if (!teacherId) continue;

    const day = item.unavailableDay ?? item.day ?? 0;
    const startTime = item.unavailableStartTime ?? item.startTime ?? 0;
    const hours = item.unavailableHours ?? item.hours ?? 1;

    const mask = createSlotMask(day, startTime, hours);
    teacherTimetable[teacherId] = (teacherTimetable[teacherId] || 0n) | mask;
  }
}

/**
 * Checks for timetable collisions across teacher, room, and year level timetables.
 * Performs a Bitwise AND (&) with the slotMask across all 3 timetables.
 * Returns true if any collision occurs (result !== 0n).
 *
 * @param {string} teacherId
 * @param {string} roomId
 * @param {number} yearLevel
 * @param {bigint|number} slotMask
 * @returns {boolean} True if collision detected, false if available
 */
export function checkCollision(teacherId, roomId, yearLevel, slotMask) {
  const mask = typeof slotMask === 'bigint' ? slotMask : BigInt(slotMask);

  const tMask = (teacherId && teacherTimetable[teacherId]) || 0n;
  const rMask = (roomId && roomTimetable[roomId]) || 0n;
  const yMask =
    yearLevel !== undefined && yearLevel !== null && yearLevel >= 0 && yearLevel < yearTimetable.length
      ? yearTimetable[yearLevel] || 0n
      : 0n;

  const combined = tMask | rMask | yMask;
  return (combined & mask) !== 0n;
}

/**
 * Determines which constraint caused the collision. Useful for Phase 5 error reporting.
 *
 * @param {string} teacherId
 * @param {string} roomId
 * @param {number} yearLevel
 * @param {bigint|number} slotMask
 * @returns {'Teacher Collision'|'Room Collision'|'Year Collision'|null}
 */
export function getCollisionDetails(teacherId, roomId, yearLevel, slotMask) {
  const mask = typeof slotMask === 'bigint' ? slotMask : BigInt(slotMask);

  const tMask = (teacherId && teacherTimetable[teacherId]) || 0n;
  if ((tMask & mask) !== 0n) return 'Teacher Collision';

  const rMask = (roomId && roomTimetable[roomId]) || 0n;
  if ((rMask & mask) !== 0n) return 'Room Collision';

  const yMask =
    yearLevel !== undefined && yearLevel !== null && yearLevel >= 0 && yearLevel < yearTimetable.length
      ? yearTimetable[yearLevel] || 0n
      : 0n;
  if ((yMask & mask) !== 0n) return 'Year Collision';

  return null;
}

/**
 * Assigns a slot by Bitwise ORing (|) the slotMask into teacherTimetable,
 * roomTimetable, and yearTimetable.
 *
 * Supports both:
 *   assignSlot(teacherId, roomId, yearLevel, slotMask)
 * and
 *   assignSlot(subjectInstance, slotMask)
 *
 * @param {string|Object} teacherIdOrSubject
 * @param {string|bigint|number} roomIdOrSlotMask
 * @param {number} [yearLevel]
 * @param {bigint|number} [slotMask]
 */
export function assignSlot(teacherIdOrSubject, roomIdOrSlotMask, yearLevel, slotMask) {
  let teacherId;
  let roomId;
  let year;
  let mask;

  if (typeof teacherIdOrSubject === 'object' && teacherIdOrSubject !== null) {
    teacherId = teacherIdOrSubject.teacherId;
    roomId = teacherIdOrSubject.reqRoom || teacherIdOrSubject.roomId;
    year = teacherIdOrSubject.yearLevel;
    mask = typeof roomIdOrSlotMask === 'bigint' ? roomIdOrSlotMask : BigInt(roomIdOrSlotMask);
  } else {
    teacherId = teacherIdOrSubject;
    roomId = roomIdOrSlotMask;
    year = yearLevel;
    mask = typeof slotMask === 'bigint' ? slotMask : BigInt(slotMask);
  }

  if (teacherId) {
    teacherTimetable[teacherId] = (teacherTimetable[teacherId] || 0n) | mask;
  }
  if (roomId) {
    roomTimetable[roomId] = (roomTimetable[roomId] || 0n) | mask;
  }
  if (year !== undefined && year !== null && year >= 0 && year < yearTimetable.length) {
    yearTimetable[year] = (yearTimetable[year] || 0n) | mask;
  }
}

/**
 * Removes a slot from teacherTimetable, roomTimetable, and yearTimetable using Bitwise AND NOT (& ~).
 * Used for backtracking (Phase 4) and drag-and-drop validation (Phase 5).
 *
 * Supports both:
 *   removeSlot(teacherId, roomId, yearLevel, slotMask)
 * and
 *   removeSlot(subjectInstance, slotMask)
 *
 * @param {string|Object} teacherIdOrSubject
 * @param {string|bigint|number} roomIdOrSlotMask
 * @param {number} [yearLevel]
 * @param {bigint|number} [slotMask]
 */
export function removeSlot(teacherIdOrSubject, roomIdOrSlotMask, yearLevel, slotMask) {
  let teacherId;
  let roomId;
  let year;
  let mask;

  if (typeof teacherIdOrSubject === 'object' && teacherIdOrSubject !== null) {
    teacherId = teacherIdOrSubject.teacherId;
    roomId = teacherIdOrSubject.reqRoom || teacherIdOrSubject.roomId;
    year = teacherIdOrSubject.yearLevel;
    mask = typeof roomIdOrSlotMask === 'bigint' ? roomIdOrSlotMask : BigInt(roomIdOrSlotMask);
  } else {
    teacherId = teacherIdOrSubject;
    roomId = roomIdOrSlotMask;
    year = yearLevel;
    mask = typeof slotMask === 'bigint' ? slotMask : BigInt(slotMask);
  }

  if (teacherId && teacherTimetable[teacherId] !== undefined) {
    teacherTimetable[teacherId] &= ~mask;
  }
  if (roomId && roomTimetable[roomId] !== undefined) {
    roomTimetable[roomId] &= ~mask;
  }
  if (year !== undefined && year !== null && year >= 0 && year < yearTimetable.length) {
    yearTimetable[year] = (yearTimetable[year] || 0n) & ~mask;
  }
}

export default {
  SLOTS_PER_DAY,
  TOTAL_DAYS,
  teacherTimetable,
  roomTimetable,
  yearTimetable,
  resetTimetables,
  createSlotMask,
  preBlockTeacherUnavailability,
  checkCollision,
  getCollisionDetails,
  assignSlot,
  removeSlot
};
