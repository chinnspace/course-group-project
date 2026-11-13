import {
  SLOTS_PER_DAY,
  TOTAL_DAYS,
  teacherTimetable,
  roomTimetable,
  yearTimetable,
  createSlotMask,
  checkCollision,
  getCollisionDetails,
  assignSlot,
  removeSlot
} from './bitmaskHelper.js';

/**
 * Checks if a room is a specialized laboratory or facility room.
 * Specialized rooms represent stricter spatial constraints.
 *
 * @param {string} room
 * @returns {boolean}
 */
export function isSpecializedRoom(room) {
  if (!room) return false;
  const lower = room.toLowerCase();
  return lower.includes('lab') || lower.includes('field') || lower.includes('special');
}

/**
 * Calculates the number of collision-free time slots available for a subject
 * given the current state of teacher, room, and year timetables (MRV metric).
 *
 * @param {import('../models/Subject.js').Subject} subject
 * @param {number} [slotsPerDay=SLOTS_PER_DAY]
 * @param {number} [totalDays=TOTAL_DAYS]
 * @returns {number} Count of valid collision-free slot placements
 */
export function getRemainingValidSlotsCount(subject, slotsPerDay = SLOTS_PER_DAY, totalDays = TOTAL_DAYS) {
  let count = 0;
  for (let day = 0; day < totalDays; day++) {
    for (let start = 0; start <= slotsPerDay - subject.hours; start++) {
      const mask = createSlotMask(day, start, subject.hours, slotsPerDay);
      if (!checkCollision(subject.teacherId, subject.reqRoom, subject.yearLevel, mask)) {
        count++;
      }
    }
  }
  return count;
}

/**
 * MRV (Minimum Remaining Values) comparison function.
 *
 * Heuristics order (Fail-First Principle):
 * 1. Longer duration (hours) comes first (harder to fit contiguous block).
 * 2. Specialized room constraints come before general rooms.
 * 3. Fewer remaining valid slots (MRV) come first.
 * 4. Course ID and section for deterministic tie-breaking.
 *
 * @param {import('../models/Subject.js').Subject} a
 * @param {import('../models/Subject.js').Subject} b
 * @returns {number} Negative if a should precede b, positive if b should precede a
 */
export function compareMRV(a, b) {
  // 1. Longer hours first
  if (b.hours !== a.hours) {
    return b.hours - a.hours;
  }

  // 2. Specialized room constraints first
  const specializedA = isSpecializedRoom(a.reqRoom);
  const specializedB = isSpecializedRoom(b.reqRoom);
  if (specializedA !== specializedB) {
    return specializedA ? -1 : 1;
  }

  // 3. Stricter room requirement (non-empty vs empty room)
  const hasRoomA = Boolean(a.reqRoom);
  const hasRoomB = Boolean(b.reqRoom);
  if (hasRoomA !== hasRoomB) {
    return hasRoomA ? -1 : 1;
  }

  // 4. Actual remaining valid slots count (fewer slots = more constrained = first)
  const slotsA = getRemainingValidSlotsCount(a);
  const slotsB = getRemainingValidSlotsCount(b);
  if (slotsA !== slotsB) {
    return slotsA - slotsB;
  }

  // 5. Deterministic tie-breaker
  const idCompare = (a.courseId || '').localeCompare(b.courseId || '');
  if (idCompare !== 0) return idCompare;
  return (a.section || 0) - (b.section || 0);
}

/**
 * In-place QuickSort implementation for Subject arrays.
 *
 * @param {Array} arr
 * @param {Function} [comparator=compareMRV]
 * @returns {Array} Sorted array
 */
export function quickSort(arr, comparator = compareMRV) {
  if (!Array.isArray(arr) || arr.length <= 1) return arr;

  const pivot = arr[Math.floor(arr.length / 2)];
  const left = [];
  const middle = [];
  const right = [];

  for (const item of arr) {
    const cmp = comparator(item, pivot);
    if (cmp < 0) {
      left.push(item);
    } else if (cmp > 0) {
      right.push(item);
    } else {
      middle.push(item);
    }
  }

  return [...quickSort(left, comparator), ...middle, ...quickSort(right, comparator)];
}

/**
 * Phase 3: Traverses the linked list, immediately assigns locked subjects into
 * bitmasks, records assignedDay/assignedTime, filters out locked or already-assigned
 * subjects, optionally filters by target teacher IDs, and sorts remaining
 * unassigned subjects using MRV heuristics.
 *
 * @param {import('../models/LinkedList.js').LinkedList} linkedList
 * @param {Array<string>|Function} [targetTeacherIds=[]] - Target teacher IDs to filter by (or custom comparator)
 * @param {Function} [comparator=compareMRV] - Custom comparator or default MRV comparator
 * @returns {Array<import('../models/Subject.js').Subject>} Sorted array of remaining unassigned subjects
 */
export function prepareSubjects(
  linkedList,
  targetTeacherIds = [],
  comparator = compareMRV
) {
  let teacherFilter = targetTeacherIds;
  let comp = comparator;

  // Backward compatibility: If second argument is a function, treat as comparator
  if (typeof targetTeacherIds === 'function') {
    comp = targetTeacherIds;
    teacherFilter = [];
  }

  const teacherSet =
    Array.isArray(teacherFilter) && teacherFilter.length > 0
      ? new Set(teacherFilter.map((t) => String(t).toUpperCase()))
      : null;

  const lockedSubjects = [];
  const remainingSubjects = [];

  // 1. Traverse the Linked List
  let current = linkedList ? linkedList.head : null;
  while (current) {
    const subject = current.data;

    // If isLocked === true (Compulsory subjects with fixed times)
    if (subject.isLocked) {
      if (subject.reqDay !== -1 && subject.reqStartTime !== -1) {
        const slotMask = createSlotMask(subject.reqDay, subject.reqStartTime, subject.hours);
        assignSlot(subject, slotMask);
        subject.assignedDay = subject.reqDay;
        subject.assignedTime = subject.reqStartTime;
        lockedSubjects.push(subject);
      }
      current = current.next;
      continue;
    }

    // Filter out already scheduled subjects from previous batches (assignedDay !== -1 && !== null)
    const isAlreadyAssigned =
      subject.assignedDay !== -1 &&
      subject.assignedDay !== null &&
      subject.assignedDay !== undefined;

    if (isAlreadyAssigned) {
      current = current.next;
      continue;
    }

    // Teacher Filter Rule: If targetTeacherIds is provided and non-empty, keep ONLY matching teachers
    if (teacherSet !== null) {
      const subjectTeacherId = String(subject.teacherId || '').toUpperCase();
      if (!teacherSet.has(subjectTeacherId)) {
        current = current.next;
        continue;
      }
    }

    remainingSubjects.push(subject);
    current = current.next;
  }

  // 2. Sort remaining subjects using MRV heuristics
  const sortedRemaining = quickSort(remainingSubjects, comp);

  // Attach metadata so callers can access locked subjects if desired
  sortedRemaining.lockedSubjects = lockedSubjects;
  sortedRemaining.remainingSubjects = sortedRemaining;

  return sortedRemaining;
}

/**
 * Generates an ordered list of candidate start times for a subject within a day.
 * Prioritizes standard block interval starts (0, 4, 8, 12), followed by remaining
 * hourly slots, ensuring standard scheduling style while retaining full coverage.
 *
 * @param {number} maxStart - Maximum allowed start time (slotsPerDay - subject.hours)
 * @returns {number[]}
 */
function getCandidateStartTimes(maxStart) {
  const preferred = [0, 4, 8, 12];
  const candidates = [];
  const seen = new Set();

  for (const p of preferred) {
    if (p <= maxStart) {
      candidates.push(p);
      seen.add(p);
    }
  }

  for (let s = 0; s <= maxStart; s++) {
    if (!seen.has(s)) {
      candidates.push(s);
      seen.add(s);
    }
  }

  return candidates;
}

/**
 * Phase 4: Recursive Backtracking Algorithm for Automated Timetable Scheduling.
 *
 * Iterates through available time slots for each subject in `subjectsArray`.
 * Uses Bitwise collision detection (`checkCollision`) and slot assignment (`assignSlot`).
 * If a dead end is reached, backtracks by clearing the assigned slot mask (`removeSlot`)
 * and explores alternative slots.
 *
 * @param {Array<import('../models/Subject.js').Subject>} subjectsArray - List of subjects to schedule
 * @param {number} [index=0] - Current subject index in the recursion
 * @param {Object} [options={}] - Optional configuration
 * @param {number} [options.slotsPerDay=SLOTS_PER_DAY]
 * @param {number} [options.totalDays=TOTAL_DAYS]
 * @returns {boolean} True if a complete valid schedule was found, false otherwise
 */
export function solveSchedule(subjectsArray, index = 0, options = {}) {
  // Base case: All subjects have been scheduled successfully
  if (!subjectsArray || index >= subjectsArray.length) {
    return true;
  }

  const subject = subjectsArray[index];

  // If the subject is already locked and assigned, skip to next
  if (subject.isLocked && subject.assignedDay !== null && subject.assignedTime !== null) {
    return solveSchedule(subjectsArray, index + 1, options);
  }

  const slotsPerDay = options.slotsPerDay || SLOTS_PER_DAY;
  const totalDays = options.totalDays || TOTAL_DAYS;
  const maxStart = slotsPerDay - subject.hours;

  if (maxStart < 0) {
    // Subject duration exceeds total daily capacity
    return false;
  }

  const startTimes = getCandidateStartTimes(maxStart);

  // Iterate through available days and time slots
  for (let day = 0; day < totalDays; day++) {
    for (const start of startTimes) {
      // 1. Convert Day/Time to a BigInt slot mask
      const slotMask = createSlotMask(day, start, subject.hours, slotsPerDay);

      // 2. Check collision across teacher, room, and year level
      if (!checkCollision(subject.teacherId, subject.reqRoom, subject.yearLevel, slotMask)) {
        // 3. Assign slot in the 3 timetables and record in Subject object
        assignSlot(subject, slotMask);
        subject.assignedDay = day;
        subject.assignedTime = start;

        // 4. Recurse for the next subject
        const success = solveSchedule(subjectsArray, index + 1, options);
        if (success) {
          return true;
        }

        // 5. Backtrack: Remove slot mask and reset assignment
        removeSlot(subject, slotMask);
        subject.assignedDay = null;
        subject.assignedTime = null;
      }
    }
  }

  // Dead end reached for all combinations at this level
  return false;
}

/**
 * Phase 5: Post-Tuning (Manual Drag-and-Drop validation).
 *
 * Simulates a UI drag-and-drop action:
 * 1. Removes the subject's current slot from the bitmasks.
 * 2. Generates the newSlotMask.
 * 3. Checks for collisions across teacher, room, and year level.
 * 4. If it collides, reverts the bitmasks to the original state
 *    and returns a detailed error ('Teacher Collision', 'Room Collision', or 'Year Collision').
 * 5. If valid, applies the new mask, updates the subject, and returns success.
 *
 * @param {import('../models/Subject.js').Subject} subject
 * @param {number} newDay - Target day index (0..TOTAL_DAYS - 1)
 * @param {number} newStartTime - Target start hour/slot
 * @param {string} [newRoom] - Optional target room (defaults to subject.reqRoom)
 * @param {Object} [options={}]
 * @returns {{ valid: boolean, success: boolean, error: string|null }}
 */
export function validateMove(subject, newDay, newStartTime, newRoom, options = {}) {
  if (!subject) {
    return { valid: false, success: false, error: 'Invalid Subject' };
  }

  const slotsPerDay = options.slotsPerDay || SLOTS_PER_DAY;
  const totalDays = options.totalDays || TOTAL_DAYS;
  const targetRoom = newRoom !== undefined ? newRoom : subject.reqRoom;

  // Validate bounds
  if (
    newDay < 0 ||
    newDay >= totalDays ||
    newStartTime < 0 ||
    newStartTime + subject.hours > slotsPerDay
  ) {
    return { valid: false, success: false, error: 'Out of Bounds Collision' };
  }

  const oldDay = subject.assignedDay;
  const oldStartTime = subject.assignedTime;
  const oldRoom = subject.reqRoom;
  const hasPreviousSlot =
    oldDay !== null &&
    oldDay !== undefined &&
    oldDay >= 0 &&
    oldStartTime !== null &&
    oldStartTime !== undefined &&
    oldStartTime >= 0;
  let oldSlotMask = null;

  // 1. Remove subject's current slot from bitmasks (so it does not collide with itself)
  if (hasPreviousSlot) {
    oldSlotMask = createSlotMask(oldDay, oldStartTime, subject.hours, slotsPerDay);
    removeSlot(subject.teacherId, oldRoom, subject.yearLevel, oldSlotMask);
  }

  // 2. Generate newSlotMask
  const newSlotMask = createSlotMask(newDay, newStartTime, subject.hours, slotsPerDay);

  // 3. Check for collision across all 3 timetables
  const collisionError = getCollisionDetails(
    subject.teacherId,
    targetRoom,
    subject.yearLevel,
    newSlotMask
  );

  if (collisionError) {
    // 4. Collision occurred: Revert bitmasks to original state
    if (hasPreviousSlot) {
      assignSlot(subject.teacherId, oldRoom, subject.yearLevel, oldSlotMask);
    }
    return {
      valid: false,
      success: false,
      error: collisionError
    };
  }

  // 5. Valid move: Apply new mask to bitmasks and update subject properties
  assignSlot(subject.teacherId, targetRoom, subject.yearLevel, newSlotMask);
  subject.assignedDay = newDay;
  subject.assignedTime = newStartTime;
  if (newRoom !== undefined) {
    subject.reqRoom = newRoom;
  }

  return {
    valid: true,
    success: true,
    error: null
  };
}

/**
 * Post-Tuning Swap: Swaps the time slots of two scheduled subjects.
 * Reverts both if the swap results in any collision.
 *
 * @param {import('../models/Subject.js').Subject} subjectA
 * @param {import('../models/Subject.js').Subject} subjectB
 * @param {Object} [options={}]
 * @returns {{ valid: boolean, success: boolean, error: string|null }}
 */
export function swapSubjects(subjectA, subjectB, options = {}) {
  if (!subjectA || !subjectB) {
    return { valid: false, success: false, error: 'Invalid Subjects' };
  }

  const slotsPerDay = options.slotsPerDay || SLOTS_PER_DAY;

  const dayA = subjectA.assignedDay;
  const timeA = subjectA.assignedTime;
  const roomA = subjectA.reqRoom;

  const dayB = subjectB.assignedDay;
  const timeB = subjectB.assignedTime;
  const roomB = subjectB.reqRoom;

  if (
    dayA === null ||
    timeA === null ||
    dayB === null ||
    timeB === null ||
    dayA < 0 ||
    timeA < 0 ||
    dayB < 0 ||
    timeB < 0
  ) {
    return { valid: false, success: false, error: 'Unassigned Subject' };
  }

  const maskA = createSlotMask(dayA, timeA, subjectA.hours, slotsPerDay);
  const maskB = createSlotMask(dayB, timeB, subjectB.hours, slotsPerDay);

  // Remove both slots temporarily
  removeSlot(subjectA.teacherId, roomA, subjectA.yearLevel, maskA);
  removeSlot(subjectB.teacherId, roomB, subjectB.yearLevel, maskB);

  // Check if A fits into B's slot
  const newMaskA = createSlotMask(dayB, timeB, subjectA.hours, slotsPerDay);
  const collA = getCollisionDetails(subjectA.teacherId, roomA, subjectA.yearLevel, newMaskA);

  if (collA) {
    // Revert both
    assignSlot(subjectA.teacherId, roomA, subjectA.yearLevel, maskA);
    assignSlot(subjectB.teacherId, roomB, subjectB.yearLevel, maskB);
    return { valid: false, success: false, error: `Subject A: ${collA}` };
  }

  // Tentatively assign A into B's slot
  assignSlot(subjectA.teacherId, roomA, subjectA.yearLevel, newMaskA);

  // Check if B fits into A's slot
  const newMaskB = createSlotMask(dayA, timeA, subjectB.hours, slotsPerDay);
  const collB = getCollisionDetails(subjectB.teacherId, roomB, subjectB.yearLevel, newMaskB);

  if (collB) {
    // Revert A from new slot, and restore both to original slots
    removeSlot(subjectA.teacherId, roomA, subjectA.yearLevel, newMaskA);
    assignSlot(subjectA.teacherId, roomA, subjectA.yearLevel, maskA);
    assignSlot(subjectB.teacherId, roomB, subjectB.yearLevel, maskB);
    return { valid: false, success: false, error: `Subject B: ${collB}` };
  }

  // Both fit! Assign B into A's slot
  assignSlot(subjectB.teacherId, roomB, subjectB.yearLevel, newMaskB);

  subjectA.assignedDay = dayB;
  subjectA.assignedTime = timeB;

  subjectB.assignedDay = dayA;
  subjectB.assignedTime = timeA;

  return { valid: true, success: true, error: null };
}

export default {
  isSpecializedRoom,
  getRemainingValidSlotsCount,
  compareMRV,
  quickSort,
  prepareSubjects,
  solveSchedule,
  validateMove,
  swapSubjects
};
