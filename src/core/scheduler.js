import {
  SLOTS_PER_DAY,
  TOTAL_DAYS,
  teacherTimetable,
  yearTimetable,
  createSlotMask,
  findTeacherKey,
  getSubjectTeachers,
  checkCollision,
  getCollisionDetails,
  assignSlot,
  removeSlot,
  preBlockConstraints
} from './bitmaskHelper.js';

/**
 * Calculates the number of collision-free time slots available for a subject
 * given the current state of 2D teacher(s) and year level timetables (MRV metric).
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
      if (!checkCollision(subject, mask)) {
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
 * 2. Fewer remaining valid slots (MRV) come first.
 * 3. Course ID and section for deterministic tie-breaking.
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

  // 2. Actual remaining valid slots count (fewer slots = more constrained = first)
  const slotsA = getRemainingValidSlotsCount(a);
  const slotsB = getRemainingValidSlotsCount(b);
  if (slotsA !== slotsB) {
    return slotsA - slotsB;
  }

  // 3. Deterministic tie-breaker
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
      // Re-reserve slot mask in bitmasks so subsequent batches respect this assignment
      const slotMask = createSlotMask(subject.assignedDay, subject.assignedTime, subject.hours);
      assignSlot(subject, slotMask);
      current = current.next;
      continue;
    }

    // Teacher Filter Rule: If targetTeacherIds is provided and non-empty, keep ONLY matching teachers (primary or co-teachers)
    if (teacherSet !== null) {
      const teachersUpper = getSubjectTeachers(subject).map((t) => t.toUpperCase());
      if (!teachersUpper.some((t) => teacherSet.has(t))) {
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
 * Extracts the day-local BigInt bitmask (bits 0..slotsPerDay-1) for a specific day.
 *
 * @param {bigint} fullMask
 * @param {number} day
 * @param {number} slotsPerDay
 * @returns {bigint}
 */
function getDaySliceMask(fullMask, day, slotsPerDay) {
  if (!fullMask) return 0n;
  const spd = BigInt(slotsPerDay);
  const dayMask = (1n << spd) - 1n;
  return (fullMask >> (BigInt(day) * spd)) & dayMask;
}

/**
 * Counts the number of set bits in a BigInt bitmask.
 *
 * @param {bigint} mask
 * @returns {number}
 */
function countSetBits(mask) {
  let count = 0;
  let m = mask;
  while (m > 0n) {
    m &= m - 1n;
    count++;
  }
  return count;
}

/**
 * Returns the length of the longest run of consecutive set bits in a day mask.
 *
 * @param {bigint} dayMask
 * @returns {number}
 */
function getMaxConsecutiveBits(dayMask) {
  let count = 0;
  let m = dayMask;
  while (m > 0n) {
    m &= m >> 1n;
    count++;
  }
  return count;
}

/**
 * Scores a candidate (day, startTime) placement for a subject based on Soft Constraints:
 * a) Lunch Break Protection: Penalizes slots overlapping 12:00 - 13:00 (slots 8, 9 in 30m grid)
 *    or 12:30 - 13:30 (slot 10 in 30m grid / slot 4 in 1h UI grid) unless no other slots exist.
 * b) Consecutive Hours Limit: Penalizes schedules giving a teacher or year level more than
 *    3-4 consecutive slots/hours without a break.
 * c) Weekly Distribution: Rewards spreading courses evenly across Monday-Friday rather than
 *    cramming into Monday/Tuesday.
 *
 * Higher scores represent better slots.
 *
 * @param {import('../models/Subject.js').Subject} subject
 * @param {number} day
 * @param {number} startTime
 * @param {Object} [options={}]
 * @param {number} [options.slotsPerDay=SLOTS_PER_DAY]
 * @param {number} [options.totalDays=TOTAL_DAYS]
 * @param {number[]} [options.lunchSlots] - Optional explicit lunch slot indices
 * @returns {number} Heuristic score (higher is better)
 */
export function scoreCandidateSlot(subject, day, startTime, options = {}) {
  const slotsPerDay = options.slotsPerDay || SLOTS_PER_DAY;
  const hours = subject.hours || 1;
  const candidateDayMask = ((1n << BigInt(hours)) - 1n) << BigInt(startTime);

  let score = 0;

  // a) Lunch Break Protection
  if (Array.isArray(options.lunchSlots)) {
    for (const ls of options.lunchSlots) {
      if (ls >= 0 && ls < slotsPerDay && (candidateDayMask & (1n << BigInt(ls))) !== 0n) {
        score -= 150;
      }
    }
  } else if (slotsPerDay >= 12) {
    // 16-slot system:
    // - 30-min backend convention (08:00 start): 12:00-13:00 = slots 8, 9; 13:00-13:30 = slot 10
    // - 1-hr UI convention (08:30 start): 12:30-13:30 = slot 4
    if ((candidateDayMask & (1n << 8n)) !== 0n) score -= 150;
    if ((candidateDayMask & (1n << 9n)) !== 0n) score -= 150;
    if ((candidateDayMask & (1n << 10n)) !== 0n) score -= 50;
    if ((candidateDayMask & (1n << 4n)) !== 0n) score -= 90;
  } else if (slotsPerDay >= 7) {
    // Compact 7..11-slot 1-hr grid: slot 4 corresponds to 12:00-13:00 / 12:30-13:30 lunch
    if ((candidateDayMask & (1n << 4n)) !== 0n) score -= 150;
  }

  // b) Consecutive Hours Limit (> 3-4 consecutive slots without a break)
  // & c) Weekly Distribution (spread evenly across Monday-Friday)
  const year = subject.yearLevel;
  const yDayMask =
    year !== undefined && year !== null && year >= 0 && year < yearTimetable.length
      ? getDaySliceMask(yearTimetable[year] || 0n, day, slotsPerDay)
      : 0n;

  const yBeforeRun = getMaxConsecutiveBits(yDayMask);
  const yAfterRun = getMaxConsecutiveBits(yDayMask | candidateDayMask);
  if (yAfterRun > 4 && yAfterRun > yBeforeRun) {
    score -= (yAfterRun - 4) * 60;
  } else if (yBeforeRun > 0 && yAfterRun === 4 && yAfterRun > yBeforeRun) {
    score -= 15;
  }

  // Weekly distribution penalty for existing year-level load on this day
  const yDayLoad = countSetBits(yDayMask);
  score -= yDayLoad * 25;

  // Evaluate teacher(s) consecutive hours and daily teaching load
  const teachers = getSubjectTeachers(subject);
  for (const teacher of teachers) {
    const tKey = findTeacherKey(teacher);
    const tDayMask = getDaySliceMask((tKey && teacherTimetable[tKey]) || 0n, day, slotsPerDay);

    const tBeforeRun = getMaxConsecutiveBits(tDayMask);
    const tAfterRun = getMaxConsecutiveBits(tDayMask | candidateDayMask);
    if (tAfterRun > 4 && tAfterRun > tBeforeRun) {
      score -= (tAfterRun - 4) * 60;
    } else if (tBeforeRun > 0 && tAfterRun === 4 && tAfterRun > tBeforeRun) {
      score -= 15;
    }

    const tDayLoad = countSetBits(tDayMask);
    score -= tDayLoad * 15;
  }

  // d) Standard block-alignment & deterministic tie-breaker
  if (startTime % 4 === 0) {
    score += 10;
  } else if (startTime % 2 === 0) {
    score += 4;
  }
  score -= day * 0.5;
  score -= startTime * 0.1;

  return score;
}

/**
 * Phase 4: Recursive Backtracking Algorithm for Automated Timetable Scheduling.
 *
 * Iterates through candidate time slots ordered by Soft Constraint scoring (`scoreCandidateSlot`).
 * Uses 2D Bitwise collision detection (`checkCollision`) and slot assignment (`assignSlot`).
 * If a dead end is reached, backtracks by clearing the assigned slot mask (`removeSlot`)
 * and explores alternative slots.
 *
 * @param {Array<import('../models/Subject.js').Subject>} subjectsArray - List of subjects to schedule
 * @param {number} [index=0] - Current subject index in the recursion
 * @param {Object} [options={}] - Optional configuration
 * @param {number} [options.slotsPerDay=SLOTS_PER_DAY]
 * @param {number} [options.totalDays=TOTAL_DAYS]
 * @param {number[]} [options.lunchSlots]
 * @returns {boolean} True if a complete valid schedule was found, false otherwise
 */
export function solveSchedule(subjectsArray, index = 0, options = {}) {
  // Base case: All subjects have been scheduled successfully
  if (!subjectsArray || index >= subjectsArray.length) {
    return true;
  }

  // Enforce Hard Lock: Ensure every subject with isLocked === true immediately reserves
  // its bits in both teacherTimetable and yearTimetable before backtracking starts
  if (index === 0 && Array.isArray(subjectsArray)) {
    preBlockConstraints(subjectsArray);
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

  // Gather all collision-free (day, startTime) candidates and score them via Soft Constraints
  const candidates = [];
  for (let day = 0; day < totalDays; day++) {
    for (let start = 0; start <= maxStart; start++) {
      const slotMask = createSlotMask(day, start, subject.hours, slotsPerDay);
      if (!checkCollision(subject, slotMask)) {
        const score = scoreCandidateSlot(subject, day, start, options);
        candidates.push({ day, start, slotMask, score });
      }
    }
  }

  // Prune immediately if no valid collision-free slot exists
  if (candidates.length === 0) {
    return false;
  }

  // Sort candidates by highest Soft Constraint score first (descending)
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.day !== b.day) return a.day - b.day;
    return a.start - b.start;
  });

  // Try candidates in soft-constraint preference order
  for (const candidate of candidates) {
    const { day, start, slotMask } = candidate;

    // 1. Assign slot in the 2D timetables (teacher(s) & year level)
    assignSlot(subject, slotMask);
    subject.assignedDay = day;
    subject.assignedTime = start;

    // 2. Recurse for the next subject
    const success = solveSchedule(subjectsArray, index + 1, options);
    if (success) {
      return true;
    }

    // 3. Backtrack: Remove slot mask and reset assignment
    removeSlot(subject, slotMask);
    subject.assignedDay = null;
    subject.assignedTime = null;
  }

  // Dead end reached for all combinations at this level
  return false;
}

/**
 * Phase 5: Post-Tuning (Manual Drag-and-Drop validation).
 *
 * Simulates a UI drag-and-drop action:
 * 1. Checks if the subject is locked (hard lock cannot be moved).
 * 2. Removes the subject's current slot from the bitmasks.
 * 3. Generates the newSlotMask.
 * 4. Checks for collisions across teacher(s) and year level.
 * 5. If it collides, reverts the bitmasks to the original state
 *    and returns a detailed error ('Teacher Collision' or 'Year Collision').
 * 6. If valid, applies the new mask, updates the subject, and returns success.
 *
 * @param {import('../models/Subject.js').Subject} subject
 * @param {number} newDay - Target day index (0..TOTAL_DAYS - 1)
 * @param {number} newStartTime - Target start hour/slot
 * @param {Object} [options={}]
 * @returns {{ valid: boolean, success: boolean, error: string|null }}
 */
export function validateMove(subject, newDay, newStartTime, options = {}) {
  if (!subject) {
    return { valid: false, success: false, error: 'Invalid Subject' };
  }

  // Enforce Hard Lock guard clause at the very top:
  if (subject.isLocked) {
    return { valid: false, success: false, error: 'Cannot move a locked compulsory subject.' };
  }

  const slotsPerDay = options.slotsPerDay || SLOTS_PER_DAY;
  const totalDays = options.totalDays || TOTAL_DAYS;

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
    removeSlot(subject, oldSlotMask);
  }

  // 2. Generate newSlotMask
  const newSlotMask = createSlotMask(newDay, newStartTime, subject.hours, slotsPerDay);

  // 3. Check for collision across teacher(s) and year level
  const collisionError = getCollisionDetails(subject, newSlotMask);

  if (collisionError) {
    // 4. Collision occurred: Revert bitmasks to original state
    if (hasPreviousSlot) {
      assignSlot(subject, oldSlotMask);
    }
    return {
      valid: false,
      success: false,
      error: collisionError
    };
  }

  // 5. Valid move: Apply new mask to bitmasks and update subject properties
  assignSlot(subject, newSlotMask);
  subject.assignedDay = newDay;
  subject.assignedTime = newStartTime;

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

  const dayB = subjectB.assignedDay;
  const timeB = subjectB.assignedTime;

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
  removeSlot(subjectA, maskA);
  removeSlot(subjectB, maskB);

  // Check if A fits into B's slot
  const newMaskA = createSlotMask(dayB, timeB, subjectA.hours, slotsPerDay);
  const collA = getCollisionDetails(subjectA, newMaskA);

  if (collA) {
    // Revert both
    assignSlot(subjectA, maskA);
    assignSlot(subjectB, maskB);
    return { valid: false, success: false, error: `Subject A: ${collA}` };
  }

  // Tentatively assign A into B's slot
  assignSlot(subjectA, newMaskA);

  // Check if B fits into A's slot
  const newMaskB = createSlotMask(dayA, timeA, subjectB.hours, slotsPerDay);
  const collB = getCollisionDetails(subjectB, newMaskB);

  if (collB) {
    // Revert A from new slot, and restore both to original slots
    removeSlot(subjectA, newMaskA);
    assignSlot(subjectA, maskA);
    assignSlot(subjectB, maskB);
    return { valid: false, success: false, error: `Subject B: ${collB}` };
  }

  // Both fit! Assign B into A's slot
  assignSlot(subjectB, newMaskB);

  subjectA.assignedDay = dayB;
  subjectA.assignedTime = timeB;

  subjectB.assignedDay = dayA;
  subjectB.assignedTime = timeA;

  return { valid: true, success: true, error: null };
}

export { preBlockConstraints };

export default {
  getRemainingValidSlotsCount,
  compareMRV,
  quickSort,
  prepareSubjects,
  scoreCandidateSlot,
  solveSchedule,
  validateMove,
  swapSubjects,
  preBlockConstraints
};
