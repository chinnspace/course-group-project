import {
  resetTimetables,
  createSlotMask,
  checkCollision,
  assignSlot,
  teacherTimetable,
  yearTimetable,
  preBlockTeacherUnavailability,
  preBlockConstraints
} from '../src/core/bitmaskHelper.js';
import { Subject } from '../src/models/Subject.js';
import { LinkedList } from '../src/models/LinkedList.js';
import { parseSubjectsCSV, parseTeachersCSV } from '../src/core/csvParser.js';
import {
  prepareSubjects,
  compareMRV,
  quickSort,
  getRemainingValidSlotsCount,
  scoreCandidateSlot,
  solveSchedule,
  validateMove,
  swapSubjects
} from '../src/core/scheduler.js';

describe('Phase 3: Sorting and Preparation (MRV Heuristics)', () => {
  const subjectsPath = 'data/sample_subjects_input_database.csv';
  const teachersPath = 'data/sample_teachers_input_database.csv';

  beforeEach(() => {
    resetTimetables();
  });

  test('prepareSubjects pre-assigns locked subjects into bitmasks and records assignedDay/assignedTime', () => {
    const list = parseSubjectsCSV(subjectsPath);

    // Prior to prepareSubjects, assignedDay & assignedTime are null
    for (const subject of list) {
      expect(subject.assignedDay).toBeNull();
      expect(subject.assignedTime).toBeNull();
    }

    const remaining = prepareSubjects(list);

    // Verify locked subjects were assigned
    const allSubjects = list.toArray();
    const locked = allSubjects.filter((s) => s.isLocked);

    // There should be 9 locked subjects: GEN101 (4), MTH101 (1), GEN111 (1), ENE220 (1), ENE321 (1), ENE490 (1)
    expect(locked).toHaveLength(9);

    for (const sub of locked) {
      expect(sub.assignedDay).toBe(sub.reqDay);
      expect(sub.assignedTime).toBe(sub.reqStartTime);
      expect(sub.assignedDay).not.toBeNull();
      expect(sub.assignedTime).not.toBeNull();
    }

    // Verify specific locked subjects have their bitmasks populated
    // ENE220: LockDay = 2, LockStartTime = 0, Hours = 3, Teacher = T_Sompong, Year = 2
    const maskENE220 = createSlotMask(2, 0, 3);
    expect((teacherTimetable['T_Sompong'] & maskENE220) === maskENE220).toBe(true);
    expect((yearTimetable[2] & maskENE220) === maskENE220).toBe(true);

    // ENE490: LockDay = 4, LockStartTime = 4, Hours = 2, Teacher = T_Sompong, Year = 4
    const maskENE490 = createSlotMask(4, 4, 2);
    expect((teacherTimetable['T_Sompong'] & maskENE490) === maskENE490).toBe(true);
    expect((yearTimetable[4] & maskENE490) === maskENE490).toBe(true);

    // GEN101: LockDay = 4, LockStartTime = 12, Hours = 2, Teacher = T_Mana, Year = 1
    const maskGEN101 = createSlotMask(4, 12, 2);
    expect((teacherTimetable['T_Mana'] & maskGEN101) === maskGEN101).toBe(true);
    expect((yearTimetable[1] & maskGEN101) === maskGEN101).toBe(true);

    // Collision should now trigger on these pre-assigned slots
    expect(checkCollision('T_Sompong', 1, maskENE220)).toBe(true);
    expect(checkCollision('OtherTeacher', 2, maskENE220)).toBe(true);
    expect(checkCollision('OtherTeacher', 1, maskENE220)).toBe(false);
  });

  test('prepareSubjects collects only unlocked subjects into a standard JavaScript array', () => {
    const list = parseSubjectsCSV(subjectsPath);
    const remaining = prepareSubjects(list);

    expect(Array.isArray(remaining)).toBe(true);
    // Total 25 nodes - 9 locked = 16 remaining
    expect(remaining).toHaveLength(16);

    // All collected remaining subjects must have isLocked === false
    for (const sub of remaining) {
      expect(sub.isLocked).toBe(false);
      expect(sub.assignedDay).toBeNull();
      expect(sub.assignedTime).toBeNull();
    }

    // Must contain ENE210 (sec 1, 2), ENE230 (sec 1, 2), ENE310 (sec 1)
    const courseIds = remaining.map((s) => `${s.courseId}_sec${s.section}`);
    expect(courseIds).toContain('ENE210_sec1');
    expect(courseIds).toContain('ENE210_sec2');
    expect(courseIds).toContain('ENE230_sec1');
    expect(courseIds).toContain('ENE230_sec2');
    expect(courseIds).toContain('ENE310_sec1');
  });

  test('prepareSubjects filters subjects by targetTeacherIds rule', () => {
    const list = parseSubjectsCSV(subjectsPath);

    // 1. Target only 'T_Wichai'
    const wichaiOnly = prepareSubjects(list, ['T_Wichai']);
    expect(wichaiOnly).toHaveLength(3); // ENE210 sec 1, sec 2, ENE310 sec 1
    for (const sub of wichaiOnly) {
      expect(sub.teacherId).toBe('T_Wichai');
      expect(sub.isLocked).toBe(false);
    }

    // 2. Target only 'T_Sompong'
    const sompongOnly = prepareSubjects(list, ['T_Sompong']);
    expect(sompongOnly).toHaveLength(2); // ENE230 sec 1, sec 2 (ENE220 and ENE490 are locked compulsory)
    for (const sub of sompongOnly) {
      expect(sub.teacherId).toBe('T_Sompong');
      expect(sub.isLocked).toBe(false);
    }

    // 3. Target non-existent teacher -> returns empty array
    const none = prepareSubjects(list, ['T_NonExistent']);
    expect(none).toHaveLength(0);

    // 4. Empty targetTeacherIds -> returns all 16 unlocked subjects
    const all = prepareSubjects(list, []);
    expect(all).toHaveLength(16);
  });

  test('prepareSubjects skips already-assigned subjects from previous batch (assignedDay !== -1)', () => {
    const list = new LinkedList();
    const sUnassigned1 = new Subject({
      courseId: 'SUB1',
      teacherId: 'T_A',
      hours: 3,
      isLocked: false,
      assignedDay: null,
      assignedTime: null
    });
    const sAlreadyAssigned = new Subject({
      courseId: 'SUB2',
      teacherId: 'T_A',
      hours: 3,
      isLocked: false,
      assignedDay: 1, // Already scheduled on Tuesday
      assignedTime: 4
    });
    const sUnassigned2 = new Subject({
      courseId: 'SUB3',
      teacherId: 'T_B',
      hours: 3,
      isLocked: false,
      assignedDay: -1, // Unassigned marker
      assignedTime: -1
    });

    list.append(sUnassigned1);
    list.append(sAlreadyAssigned);
    list.append(sUnassigned2);

    const remaining = prepareSubjects(list);

    // sAlreadyAssigned must be filtered out because assignedDay !== -1 and !== null
    expect(remaining).toHaveLength(2);
    const remainingIds = remaining.map((s) => s.courseId);
    expect(remainingIds).toContain('SUB1');
    expect(remainingIds).toContain('SUB3');
    expect(remainingIds).not.toContain('SUB2');
  });

  test('MRV sorting prioritizes subjects with longer hours', () => {
    const list = new LinkedList();
    const sShort = new Subject({ courseId: 'SHORT', hours: 2, isLocked: false });
    const sMedium = new Subject({ courseId: 'MED', hours: 3, isLocked: false });
    const sLong = new Subject({ courseId: 'LONG', hours: 4, isLocked: false });

    list.append(sShort);
    list.append(sLong);
    list.append(sMedium);

    const sorted = prepareSubjects(list);

    expect(sorted[0].courseId).toBe('LONG'); // 4 hours
    expect(sorted[1].courseId).toBe('MED'); // 3 hours
    expect(sorted[2].courseId).toBe('SHORT'); // 2 hours
  });

  test('MRV sorting prioritizes subjects with fewer remaining valid slots (heavier constraints)', () => {
    // Teacher T_Busy is blocked on days 0, 1, 2, 3
    teacherTimetable['T_Busy'] =
      createSlotMask(0, 0, 16) |
      createSlotMask(1, 0, 16) |
      createSlotMask(2, 0, 16) |
      createSlotMask(3, 0, 16);

    // Teacher T_Free has no blocks
    teacherTimetable['T_Free'] = 0n;

    const sConstrained = new Subject({
      courseId: 'CONSTRAINED',
      teacherId: 'T_Busy',
      hours: 3,
      yearLevel: 1,
      isLocked: false
    });

    const sUnconstrained = new Subject({
      courseId: 'FREE',
      teacherId: 'T_Free',
      hours: 3,
      yearLevel: 1,
      isLocked: false
    });

    const slotsConstrained = getRemainingValidSlotsCount(sConstrained);
    const slotsFree = getRemainingValidSlotsCount(sUnconstrained);

    expect(slotsConstrained).toBeLessThan(slotsFree);

    const list = new LinkedList();
    list.append(sUnconstrained);
    list.append(sConstrained);

    const sorted = prepareSubjects(list);

    // The subject with fewer remaining slots should come first (MRV)
    expect(sorted[0].courseId).toBe('CONSTRAINED');
    expect(sorted[1].courseId).toBe('FREE');
  });

  test('quickSort correctly sorts subjects in O(N log N) time', () => {
    const subjects = [
      new Subject({ courseId: 'SUB_1', hours: 1 }),
      new Subject({ courseId: 'SUB_4', hours: 4 }),
      new Subject({ courseId: 'SUB_2', hours: 2 }),
      new Subject({ courseId: 'SUB_3', hours: 3 })
    ];

    const sorted = quickSort(subjects, compareMRV);

    expect(sorted.map((s) => s.hours)).toEqual([4, 3, 2, 1]);
  });
});

describe('Phase 4: The Backtracking Algorithm', () => {
  const subjectsPath = 'data/sample_subjects_input_database.csv';
  const teachersPath = 'data/sample_teachers_input_database.csv';

  beforeEach(() => {
    resetTimetables();
  });

  test('solveSchedule solves the full schedule from the sample CSV database without collisions', () => {
    // 1. Pre-block teachers
    const teachers = parseTeachersCSV(teachersPath);
    preBlockTeacherUnavailability(teachers);

    // 2. Prepare subjects (locks compulsory courses and collects remaining)
    const subjectsList = parseSubjectsCSV(subjectsPath);
    const remaining = prepareSubjects(subjectsList);

    // 3. Run Backtracking algorithm
    const success = solveSchedule(remaining);
    expect(success).toBe(true);

    const allSubjects = subjectsList.toArray();
    expect(allSubjects).toHaveLength(25);

    // Verify all subjects have been assigned valid days and times
    for (const sub of allSubjects) {
      expect(sub.assignedDay).not.toBeNull();
      expect(sub.assignedTime).not.toBeNull();
      expect(sub.assignedDay).toBeGreaterThanOrEqual(0);
      expect(sub.assignedDay).toBeLessThan(5);
      expect(sub.assignedTime).toBeGreaterThanOrEqual(0);
    }

    // Helper: checks whether two intervals on the same day overlap
    const intervalsOverlap = (s1, s2) => {
      if (s1.assignedDay !== s2.assignedDay) return false;
      const end1 = s1.assignedTime + s1.hours;
      const end2 = s2.assignedTime + s2.hours;
      return !(end1 <= s2.assignedTime || end2 <= s1.assignedTime);
    };

    // Helper: checks whether two distinct class assignments overlap
    const shouldNotOverlap = (s1, s2) => {
      // Multiple sections of locked compulsory course (GEN101 at the field) share the same locked time
      if (s1.courseId === s2.courseId && s1.isLocked) return false;
      return true;
    };

    // Verify Constraint 1: No two distinct subjects with the same teacher overlap
    for (let i = 0; i < allSubjects.length; i++) {
      for (let j = i + 1; j < allSubjects.length; j++) {
        const s1 = allSubjects[i];
        const s2 = allSubjects[j];
        if (shouldNotOverlap(s1, s2) && s1.teacherId && s2.teacherId && s1.teacherId === s2.teacherId) {
          expect(intervalsOverlap(s1, s2)).toBe(false);
        }
      }
    }

    // Verify Constraint 2: No two distinct subjects with the same year level overlap
    for (let i = 0; i < allSubjects.length; i++) {
      for (let j = i + 1; j < allSubjects.length; j++) {
        const s1 = allSubjects[i];
        const s2 = allSubjects[j];
        if (shouldNotOverlap(s1, s2) && s1.yearLevel && s2.yearLevel && s1.yearLevel === s2.yearLevel) {
          expect(intervalsOverlap(s1, s2)).toBe(false);
        }
      }
    }

    // Verify Constraint 3: No subject overlaps with pre-blocked teacher unavailability
    for (const sub of allSubjects) {
      for (const unavail of teachers) {
        if (sub.teacherId === unavail.teacherId && sub.assignedDay === unavail.unavailableDay) {
          const subEnd = sub.assignedTime + sub.hours;
          const unavailEnd = unavail.unavailableStartTime + unavail.unavailableHours;
          const overlaps = !(subEnd <= unavail.unavailableStartTime || unavailEnd <= sub.assignedTime);
          expect(overlaps).toBe(false);
        }
      }
    }
  });

  test('solveSchedule backtracks when a branch encounters a collision dead-end', () => {
    // Subject A and Subject B share teacher T1 and both need 4 hours.
    // We constrain the timetable to only 1 day (options: { totalDays: 1, slotsPerDay: 8 })
    const subjectA = new Subject({
      courseId: 'SUB_A',
      teacherId: 'T1',
      yearLevel: 1,
      hours: 4
    });
    const subjectB = new Subject({
      courseId: 'SUB_B',
      teacherId: 'T1',
      yearLevel: 2,
      hours: 4
    });

    const subjects = [subjectA, subjectB];

    // Total day has 8 slots. Subject A takes 4 slots, Subject B takes 4 slots.
    // There are only two possible valid schedules:
    // Slot 0..3 and Slot 4..7!
    const success = solveSchedule(subjects, 0, { totalDays: 1, slotsPerDay: 8 });
    expect(success).toBe(true);

    expect(subjectA.assignedDay).toBe(0);
    expect(subjectB.assignedDay).toBe(0);
    expect(Math.abs(subjectA.assignedTime - subjectB.assignedTime)).toBeGreaterThanOrEqual(4);
  });

  test('solveSchedule returns false and resets assignments on impossible constraints', () => {
    // 3 subjects of 4 hours = 12 hours total for the same teacher
    // But day only has 8 slots total, so 3 subjects cannot fit!
    const s1 = new Subject({ courseId: 'IMP_1', teacherId: 'T_Solo', hours: 4, yearLevel: 1 });
    const s2 = new Subject({ courseId: 'IMP_2', teacherId: 'T_Solo', hours: 4, yearLevel: 2 });
    const s3 = new Subject({ courseId: 'IMP_3', teacherId: 'T_Solo', hours: 4, yearLevel: 3 });

    const subjects = [s1, s2, s3];
    const success = solveSchedule(subjects, 0, { totalDays: 1, slotsPerDay: 8 });

    expect(success).toBe(false);

    // Verify all subjects were cleanly reset during backtracking
    expect(s1.assignedDay).toBeNull();
    expect(s1.assignedTime).toBeNull();
    expect(s2.assignedDay).toBeNull();
    expect(s2.assignedTime).toBeNull();
    expect(s3.assignedDay).toBeNull();
    expect(s3.assignedTime).toBeNull();
  });

  test('Multiple sections of the same subject are scheduled into distinct non-overlapping slots', () => {
    // ENE210 sec 1 and sec 2 both taught by T_Wichai for Year 2
    const sec1 = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      yearLevel: 2,
      hours: 3
    });
    const sec2 = new Subject({
      courseId: 'ENE210',
      section: 2,
      teacherId: 'T_Wichai',
      yearLevel: 2,
      hours: 3
    });

    const success = solveSchedule([sec1, sec2]);
    expect(success).toBe(true);

    expect(sec1.assignedDay).not.toBeNull();
    expect(sec2.assignedDay).not.toBeNull();

    // If on the same day, times must not overlap
    if (sec1.assignedDay === sec2.assignedDay) {
      expect(Math.abs(sec1.assignedTime - sec2.assignedTime)).toBeGreaterThanOrEqual(3);
    }
  });

  test('Teacher Double-Booking Across Sections: distinct instances and immediate bitmask update prevents double booking', () => {
    // 1. Verify csvParser creates distinct Subject instances for multiple sections
    const list = parseSubjectsCSV(subjectsPath);
    const ene210Sections = list.toArray().filter((s) => s.courseId === 'ENE210');
    expect(ene210Sections).toHaveLength(2);
    expect(ene210Sections[0]).not.toBe(ene210Sections[1]);
    expect(ene210Sections[0].section).toBe(1);
    expect(ene210Sections[1].section).toBe(2);

    // 2. Schedule two sections constrained to 1 day with 6 slots
    // Section 1 needs 3 slots, Section 2 needs 3 slots.
    // They share teacher T_Wichai and Year 2.
    // Section 1 takes 0..2, Section 2 must be pushed to 3..5 because teacherTimetable updates immediately
    const s1 = ene210Sections[0];
    const s2 = ene210Sections[1];

    const success = solveSchedule([s1, s2], 0, { totalDays: 1, slotsPerDay: 6 });
    expect(success).toBe(true);

    expect(s1.assignedDay).toBe(0);
    expect(s2.assignedDay).toBe(0);
    expect(Math.abs(s1.assignedTime - s2.assignedTime)).toBeGreaterThanOrEqual(3);

    // Check that teacherTimetable has bits set for both sections
    const mask1 = createSlotMask(0, s1.assignedTime, 3, 6);
    const mask2 = createSlotMask(0, s2.assignedTime, 3, 6);
    expect((teacherTimetable['T_Wichai'] & (mask1 | mask2)) === (mask1 | mask2)).toBe(true);
  });

  test('Regression: One teacher teaching 2 sections of the same course and another course with limited slots never overlaps', () => {
    // Teacher T_Prof teaches:
    // 1. CS101 Section 1 (2 hours, Year 1)
    // 2. CS101 Section 2 (2 hours, Year 2 - distinct year level)
    // 3. CS201 Section 1 (2 hours, Year 3 - another course by the same teacher)
    // teacherId has varying whitespace to also verify normalization
    const sec1 = new Subject({
      courseId: 'CS101',
      section: 1,
      teacherId: ' T_Prof ',
      yearLevel: 1,
      hours: 2
    });
    const sec2 = new Subject({
      courseId: 'CS101',
      section: 2,
      teacherId: 'T_Prof',
      yearLevel: 2,
      hours: 2
    });
    const otherCourse = new Subject({
      courseId: 'CS201',
      section: 1,
      teacherId: 'T_Prof ',
      yearLevel: 3,
      hours: 2
    });

    // 1. Verify all 3 are distinct instances
    expect(sec1).not.toBe(sec2);
    expect(sec1).not.toBe(otherCourse);
    expect(sec2).not.toBe(otherCourse);

    // 2. Constrain schedule to only 1 day with exactly 6 slots
    // Available slots: 0, 1, 2, 3, 4, 5 (total 6 hours)
    // Since each subject needs 2 hours, exactly 3 subjects fit: [0..2], [2..4], [4..6]
    const success = solveSchedule([sec1, sec2, otherCourse], 0, { totalDays: 1, slotsPerDay: 6 });
    expect(success).toBe(true);

    // 3. Verify all subjects have been assigned valid times on Day 0
    expect(sec1.assignedDay).toBe(0);
    expect(sec2.assignedDay).toBe(0);
    expect(otherCourse.assignedDay).toBe(0);

    expect(sec1.assignedTime).not.toBeNull();
    expect(sec2.assignedTime).not.toBeNull();
    expect(otherCourse.assignedTime).not.toBeNull();

    // Helper: checks whether two intervals overlap
    const intervalsOverlap = (a, b) => {
      if (a.assignedDay !== b.assignedDay) return false;
      const endA = a.assignedTime + a.hours;
      const endB = b.assignedTime + b.hours;
      return !(endA <= b.assignedTime || endB <= a.assignedTime);
    };

    // Assert that section 1 and section 2 NEVER share overlapping (assignedDay, assignedTime) ranges
    expect(intervalsOverlap(sec1, sec2)).toBe(false);
    expect(Math.abs(sec1.assignedTime - sec2.assignedTime)).toBeGreaterThanOrEqual(2);

    // Assert that otherCourse also never overlaps with section 1 or section 2
    expect(intervalsOverlap(sec1, otherCourse)).toBe(false);
    expect(intervalsOverlap(sec2, otherCourse)).toBe(false);

    // Check teacherTimetable bitmask has all 6 slots reserved for T_Prof
    const expectedMask = createSlotMask(0, 0, 6, 6);
    expect((teacherTimetable['T_Prof'] & expectedMask) === expectedMask).toBe(true);
  });

  test('Regression: Multi-section course scheduled beyond bit 31 (Day 2-4) strictly avoids teacher double-booking', () => {
    // Teacher T_Multi teaches 2 sections of MATH200 on Day 3 (bits 48-63 > 31)
    const sec1 = new Subject({
      courseId: 'MATH200',
      section: 1,
      teacherId: 'T_Multi',
      yearLevel: 1,
      hours: 3
    });
    const sec2 = new Subject({
      courseId: 'MATH200',
      section: 2,
      teacherId: 'T_Multi',
      yearLevel: 2,
      hours: 3
    });

    // Block days 0, 1, 2, 4 for teacher T_Multi so they can only be placed on Day 3
    teacherTimetable['T_Multi'] =
      createSlotMask(0, 0, 16) |
      createSlotMask(1, 0, 16) |
      createSlotMask(2, 0, 16) |
      createSlotMask(4, 0, 16);

    const success = solveSchedule([sec1, sec2]);
    expect(success).toBe(true);

    expect(sec1.assignedDay).toBe(3);
    expect(sec2.assignedDay).toBe(3);

    const end1 = sec1.assignedTime + sec1.hours;
    const end2 = sec2.assignedTime + sec2.hours;
    const overlaps = !(end1 <= sec2.assignedTime || end2 <= sec1.assignedTime);
    expect(overlaps).toBe(false);
    expect(Math.abs(sec1.assignedTime - sec2.assignedTime)).toBeGreaterThanOrEqual(3);
  });

  test('preBlockConstraints immediately reserves bits in teacherTimetable and yearTimetable for isLocked subjects', () => {
    const lockedCourse = new Subject({
      courseId: 'LOCKED101',
      teacherId: 'T_HardLock',
      hours: 3,
      yearLevel: 2,
      isLocked: true,
      reqDay: 1,
      reqStartTime: 4
    });

    // Before preBlockConstraints, bitmask is clean
    const mask = createSlotMask(1, 4, 3);
    expect((teacherTimetable['T_HardLock'] || 0n) & mask).toBe(0n);
    expect((yearTimetable[2] || 0n) & mask).toBe(0n);

    preBlockConstraints([lockedCourse]);

    // After preBlockConstraints, bits are immediately reserved in both timetables
    expect((teacherTimetable['T_HardLock'] & mask) === mask).toBe(true);
    expect((yearTimetable[2] & mask) === mask).toBe(true);
    expect(lockedCourse.assignedDay).toBe(1);
    expect(lockedCourse.assignedTime).toBe(4);

    // Collision check detects hard lock immediately
    expect(checkCollision('T_HardLock', 1, mask)).toBe(true);
    expect(checkCollision('OtherTeacher', 2, mask)).toBe(true);
  });

  test('preBlockConstraints throws validation error when locked compulsory subject collides with existing assignment (e.g. multi-section locked subject)', () => {
    const sec1 = new Subject({
      courseId: 'CS101',
      section: 1,
      teacherId: 'T_Colliding',
      hours: 2,
      yearLevel: 1,
      isLocked: true,
      reqDay: 2,
      reqStartTime: 4
    });

    const sec2 = new Subject({
      courseId: 'CS101',
      section: 2,
      teacherId: 'T_Colliding',
      hours: 2,
      yearLevel: 1,
      isLocked: true,
      reqDay: 2,
      reqStartTime: 4
    });

    expect(() => {
      preBlockConstraints([sec1, sec2]);
    }).toThrow('Pre-assignment conflict for CS101 Sec 2: Teacher or Year collision');
  });

  test('preBlockConstraints throws validation error when locked subject collides with teacher unavailability', () => {
    const unavailableConstraints = [
      {
        teacherId: 'T_Busy',
        unavailableDay: 3,
        unavailableStartTime: 2,
        unavailableHours: 3
      }
    ];

    const lockedCourse = new Subject({
      courseId: 'PHY201',
      section: 1,
      teacherId: 'T_Busy',
      hours: 2,
      yearLevel: 2,
      isLocked: true,
      reqDay: 3,
      reqStartTime: 3
    });

    expect(() => {
      preBlockConstraints([lockedCourse], unavailableConstraints);
    }).toThrow('Pre-assignment conflict for PHY201 Sec 1: Teacher or Year collision');
  });
});

describe('Phase 5: Post-Tuning (Manual Drag-and-Drop validation)', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('validateMove successfully moves a subject to a valid, free slot', () => {
    const subject = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      yearLevel: 2,
      hours: 3
    });

    // Schedule initially on Day 0, Start 0
    solveSchedule([subject]);
    expect(subject.assignedDay).toBe(0);
    expect(subject.assignedTime).toBe(0);

    const oldMask = createSlotMask(0, 0, 3);
    expect((teacherTimetable['T_Wichai'] & oldMask) === oldMask).toBe(true);

    // Drag-and-drop to Day 3, Start 4
    const result = validateMove(subject, 3, 4);

    expect(result.valid).toBe(true);
    expect(result.success).toBe(true);
    expect(result.error).toBeNull();

    // Verify properties were updated
    expect(subject.assignedDay).toBe(3);
    expect(subject.assignedTime).toBe(4);

    // Verify old slot mask was removed and new slot mask was assigned
    const newMask = createSlotMask(3, 4, 3);
    expect((teacherTimetable['T_Wichai'] & oldMask) === 0n).toBe(true);
    expect((yearTimetable[2] & oldMask) === 0n).toBe(true);

    expect((teacherTimetable['T_Wichai'] & newMask) === newMask).toBe(true);
    expect((yearTimetable[2] & newMask) === newMask).toBe(true);
  });

  test('validateMove allows in-place move without self-collision', () => {
    const subject = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      yearLevel: 2,
      hours: 3
    });

    solveSchedule([subject]);
    const currentDay = subject.assignedDay;
    const currentTime = subject.assignedTime;

    // Move to the exact same slot
    const result = validateMove(subject, currentDay, currentTime);

    expect(result.valid).toBe(true);
    expect(result.success).toBe(true);
    expect(result.error).toBeNull();
    expect(subject.assignedDay).toBe(currentDay);
    expect(subject.assignedTime).toBe(currentTime);
  });

  test('validateMove detects Teacher Collision and reverts state', () => {
    // Pre-block teacher T_Wichai on Day 4, Start 0, Hours 4
    preBlockTeacherUnavailability([
      { teacherId: 'T_Wichai', unavailableDay: 4, unavailableStartTime: 0, unavailableHours: 4 }
    ]);

    const subject = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      yearLevel: 2,
      hours: 3
    });

    // Schedule on Day 0, Start 0
    solveSchedule([subject]);
    const oldDay = subject.assignedDay;
    const oldTime = subject.assignedTime;
    const oldMask = createSlotMask(oldDay, oldTime, 3);

    // Try moving to Day 4, Start 0 (where T_Wichai is unavailable)
    const result = validateMove(subject, 4, 0);

    expect(result.valid).toBe(false);
    expect(result.success).toBe(false);
    expect(result.error).toBe('Teacher Collision');

    // Subject must retain original position
    expect(subject.assignedDay).toBe(oldDay);
    expect(subject.assignedTime).toBe(oldTime);

    // Old slot must still be assigned in bitmasks
    expect((teacherTimetable['T_Wichai'] & oldMask) === oldMask).toBe(true);
    expect((yearTimetable[2] & oldMask) === oldMask).toBe(true);
  });

  test('validateMove detects Year Collision and reverts state', () => {
    // Two different Year 2 subjects with different teachers
    const subjectA = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      yearLevel: 2,
      hours: 3
    });
    const subjectB = new Subject({
      courseId: 'ENE230',
      section: 1,
      teacherId: 'T_Sompong',
      yearLevel: 2,
      hours: 3
    });

    solveSchedule([subjectA, subjectB]);

    const targetDay = subjectA.assignedDay;
    const targetTime = subjectA.assignedTime;

    // Try moving Subject B to the same time as Subject A for Year 2
    const result = validateMove(subjectB, targetDay, targetTime);

    expect(result.valid).toBe(false);
    expect(result.success).toBe(false);
    expect(result.error).toBe('Year Collision');
  });

  test('validateMove strictly rejects moving locked compulsory subjects with guard clause', () => {
    const lockedSubject = new Subject({
      courseId: 'ENE220',
      section: 1,
      teacherId: 'T_Sompong',
      yearLevel: 2,
      hours: 3,
      isLocked: true,
      reqDay: 2,
      reqStartTime: 0,
      assignedDay: 2,
      assignedTime: 0
    });

    const result = validateMove(lockedSubject, 1, 4);
    expect(result.valid).toBe(false);
    expect(result.success).toBe(false);
    expect(result.error).toBe('Cannot move a locked compulsory subject.');

    // Assignment must not change
    expect(lockedSubject.assignedDay).toBe(2);
    expect(lockedSubject.assignedTime).toBe(0);
  });

  test('validateMove rejects out-of-bounds moves', () => {
    const subject = new Subject({
      courseId: 'ENE210',
      hours: 3,
      teacherId: 'T_Wichai',
      yearLevel: 2
    });
    solveSchedule([subject]);

    // Beyond 16 slots in day (start 14 + 3 = 17 > 16)
    const resultOverflow = validateMove(subject, 0, 14);
    expect(resultOverflow.valid).toBe(false);
    expect(resultOverflow.error).toBe('Out of Bounds Collision');

    // Negative day
    const resultNegativeDay = validateMove(subject, -1, 0);
    expect(resultNegativeDay.valid).toBe(false);
    expect(resultNegativeDay.error).toBe('Out of Bounds Collision');
  });

  test('swapSubjects swaps two compatible subjects successfully', () => {
    const subA = new Subject({
      courseId: 'SUB_A',
      teacherId: 'T_Alpha',
      yearLevel: 1,
      hours: 2
    });
    const subB = new Subject({
      courseId: 'SUB_B',
      teacherId: 'T_Beta',
      yearLevel: 3,
      hours: 2
    });

    solveSchedule([subA, subB]);

    const dayA = subA.assignedDay;
    const timeA = subA.assignedTime;
    const dayB = subB.assignedDay;
    const timeB = subB.assignedTime;

    const swapResult = swapSubjects(subA, subB);
    expect(swapResult.valid).toBe(true);
    expect(swapResult.success).toBe(true);

    expect(subA.assignedDay).toBe(dayB);
    expect(subA.assignedTime).toBe(timeB);

    expect(subB.assignedDay).toBe(dayA);
    expect(subB.assignedTime).toBe(timeA);
  });
});

describe('Phase 10: Joint Sessions, CoTeachers & Soft Constraint Scoring', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('preBlockConstraints allows multiple sections of same courseId to share locked slot when isJointSession === true while blocking other courses & coTeachers', () => {
    const sec1 = new Subject({
      courseId: 'GEN101',
      section: 1,
      teacherId: 'T_Lead',
      coTeachers: ['T_AssistA', 'T_AssistB'],
      hours: 2,
      yearLevel: 1,
      isLocked: true,
      reqDay: 4,
      reqStartTime: 12,
      isJointSession: true
    });

    const sec2 = new Subject({
      courseId: 'GEN101',
      section: 2,
      teacherId: 'T_Lead',
      coTeachers: ['T_AssistA', 'T_AssistB'],
      hours: 2,
      yearLevel: 1,
      isLocked: true,
      reqDay: 4,
      reqStartTime: 12,
      isJointSession: true
    });

    // Should NOT throw for joint session sharing exact LockDay and LockStartTime
    expect(() => preBlockConstraints([sec1, sec2])).not.toThrow();

    expect(sec1.assignedDay).toBe(4);
    expect(sec1.assignedTime).toBe(12);
    expect(sec2.assignedDay).toBe(4);
    expect(sec2.assignedTime).toBe(12);

    const jointMask = createSlotMask(4, 12, 2);

    // Primary teacher, both coTeachers, and Year 1 must all be blocked at Day 4 Slot 12..13
    expect(checkCollision('T_Lead', 3, jointMask)).toBe(true);
    expect(checkCollision('T_AssistA', 3, jointMask)).toBe(true);
    expect(checkCollision('T_AssistB', 3, jointMask)).toBe(true);
    expect(checkCollision('OtherTeacher', 1, jointMask)).toBe(true);

    // A DIFFERENT course colliding with a coTeacher at the same locked slot must still throw
    const otherCourse = new Subject({
      courseId: 'OTHER202',
      section: 1,
      teacherId: 'T_AssistA',
      hours: 2,
      yearLevel: 2,
      isLocked: true,
      reqDay: 4,
      reqStartTime: 12,
      isJointSession: true
    });

    expect(() => preBlockConstraints([otherCourse])).toThrow(
      'Pre-assignment conflict for OTHER202 Sec 1: Teacher or Year collision'
    );
  });

  test('CoTeachers are respected during auto-scheduling to prevent co-teacher double booking', () => {
    // T_Co is unavailable on Day 0 slots 0..11, only free at 12..15
    preBlockTeacherUnavailability([
      {
        teacherId: 'T_Co',
        unavailableDay: 0,
        unavailableStartTime: 0,
        unavailableHours: 12
      }
    ]);

    const teamCourse = new Subject({
      courseId: 'CAP400',
      teacherId: 'T_Main',
      coTeachers: 'T_Co',
      hours: 3,
      yearLevel: 4
    });

    const success = solveSchedule([teamCourse], 0, { totalDays: 1, slotsPerDay: 16 });
    expect(success).toBe(true);
    expect(teamCourse.assignedDay).toBe(0);
    // Must be pushed to >= 12 because T_Co is blocked 0..11
    expect(teamCourse.assignedTime).toBeGreaterThanOrEqual(12);
  });

  test('Soft Constraint (a) Lunch Break Protection: avoids lunch slots (12:00-13:00 / 12:30-13:30) when morning or afternoon slots are free', () => {
    // Block morning slots 0..7 on Day 0 for Year 2 so the solver must choose between lunch (8..10) and afternoon (12..15)
    const morningMask = createSlotMask(0, 0, 8);
    assignSlot('T_Other', 2, morningMask);

    const course = new Subject({
      courseId: 'SOFT_LUNCH',
      teacherId: 'T_Soft',
      yearLevel: 2,
      hours: 2
    });

    const lunchScore = scoreCandidateSlot(course, 0, 8, { totalDays: 1, slotsPerDay: 16 });
    const afternoonScore = scoreCandidateSlot(course, 0, 12, { totalDays: 1, slotsPerDay: 16 });
    expect(afternoonScore).toBeGreaterThan(lunchScore);

    const success = solveSchedule([course], 0, { totalDays: 1, slotsPerDay: 16 });
    expect(success).toBe(true);
    expect(course.assignedDay).toBe(0);
    // Must avoid lunch slots [8, 9] (and 10) and choose afternoon (>= 11)
    expect(course.assignedTime).toBeGreaterThanOrEqual(11);
  });

  test('Soft Constraint (a) Lunch Break Fallback: still schedules during lunch if no other slots exist', () => {
    // Block 0..7 and 10..15, leaving ONLY lunch slots 8..9 free
    assignSlot('T_Tight', 1, createSlotMask(0, 0, 8));
    assignSlot('T_Tight', 1, createSlotMask(0, 10, 6));

    const course = new Subject({
      courseId: 'ONLY_LUNCH',
      teacherId: 'T_Tight',
      yearLevel: 1,
      hours: 2
    });

    const success = solveSchedule([course], 0, { totalDays: 1, slotsPerDay: 16 });
    expect(success).toBe(true);
    expect(course.assignedDay).toBe(0);
    expect(course.assignedTime).toBe(8);
  });

  test('Soft Constraint (b) Consecutive Hours Limit: avoids extending beyond 4 consecutive slots without a break when gap slots exist', () => {
    // Pre-assign a 4-slot morning block (slots 0..3) on Day 0 for T_Break / Year 3
    assignSlot('T_Break', 3, createSlotMask(0, 0, 4));

    const course = new Subject({
      courseId: 'SOFT_BREAK',
      teacherId: 'T_Break',
      yearLevel: 3,
      hours: 2
    });

    // Placing at slot 4 creates 6 consecutive slots; placing at slot 12 leaves a break
    const adjacentScore = scoreCandidateSlot(course, 0, 4, { totalDays: 1, slotsPerDay: 16 });
    const withBreakScore = scoreCandidateSlot(course, 0, 12, { totalDays: 1, slotsPerDay: 16 });
    expect(withBreakScore).toBeGreaterThan(adjacentScore);

    const success = solveSchedule([course], 0, { totalDays: 1, slotsPerDay: 16 });
    expect(success).toBe(true);
    expect(course.assignedDay).toBe(0);
    // Must leave at least a 1-slot break (startTime >= 5) instead of attaching directly at slot 4
    expect(course.assignedTime).toBeGreaterThan(4);
  });

  test('Soft Constraint (c) Weekly Distribution: spreads courses evenly across Monday-Friday instead of cramming into Monday/Tuesday', () => {
    const courses = [
      new Subject({ courseId: 'DIST_1', teacherId: 'T_D1', yearLevel: 2, hours: 3 }),
      new Subject({ courseId: 'DIST_2', teacherId: 'T_D2', yearLevel: 2, hours: 3 }),
      new Subject({ courseId: 'DIST_3', teacherId: 'T_D3', yearLevel: 2, hours: 3 }),
      new Subject({ courseId: 'DIST_4', teacherId: 'T_D4', yearLevel: 2, hours: 3 }),
      new Subject({ courseId: 'DIST_5', teacherId: 'T_D5', yearLevel: 2, hours: 3 })
    ];

    const success = solveSchedule(courses, 0, { totalDays: 5, slotsPerDay: 16 });
    expect(success).toBe(true);

    // All 5 courses for Year 2 should be distributed across all 5 distinct days (Mon-Fri)
    const assignedDays = new Set(courses.map((c) => c.assignedDay));
    expect(assignedDays.size).toBe(5);
  });
});
