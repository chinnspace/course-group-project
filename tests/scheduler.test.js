import {
  resetTimetables,
  createSlotMask,
  checkCollision,
  teacherTimetable,
  roomTimetable,
  yearTimetable,
  preBlockTeacherUnavailability
} from '../src/core/bitmaskHelper.js';
import { Subject } from '../src/models/Subject.js';
import { LinkedList } from '../src/models/LinkedList.js';
import { parseSubjectsCSV, parseTeachersCSV } from '../src/core/csvParser.js';
import {
  prepareSubjects,
  compareMRV,
  quickSort,
  isSpecializedRoom,
  getRemainingValidSlotsCount,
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

  test('isSpecializedRoom identifies laboratory and specialized rooms', () => {
    expect(isSpecializedRoom('ComputerLab')).toBe(true);
    expect(isSpecializedRoom('MicroLab')).toBe(true);
    expect(isSpecializedRoom('Field')).toBe(true);
    expect(isSpecializedRoom('SpecialLab_2')).toBe(true);
    expect(isSpecializedRoom('N18_Room1')).toBe(false);
    expect(isSpecializedRoom('LectureHall')).toBe(false);
    expect(isSpecializedRoom('')).toBe(false);
    expect(isSpecializedRoom(null)).toBe(false);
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
    // ENE220: LockDay = 2, LockStartTime = 0, Hours = 3, Teacher = T_Sompong, Room = N18_Room2, Year = 2
    const maskENE220 = createSlotMask(2, 0, 3);
    expect((teacherTimetable['T_Sompong'] & maskENE220) === maskENE220).toBe(true);
    expect((roomTimetable['N18_Room2'] & maskENE220) === maskENE220).toBe(true);
    expect((yearTimetable[2] & maskENE220) === maskENE220).toBe(true);

    // ENE490: LockDay = 4, LockStartTime = 4, Hours = 2, Teacher = T_Sompong, Room = N18_Room1, Year = 4
    const maskENE490 = createSlotMask(4, 4, 2);
    expect((teacherTimetable['T_Sompong'] & maskENE490) === maskENE490).toBe(true);
    expect((roomTimetable['N18_Room1'] & maskENE490) === maskENE490).toBe(true);
    expect((yearTimetable[4] & maskENE490) === maskENE490).toBe(true);

    // GEN101: LockDay = 4, LockStartTime = 12, Hours = 2, Teacher = T_Mana, Room = Field, Year = 1
    const maskGEN101 = createSlotMask(4, 12, 2);
    expect((teacherTimetable['T_Mana'] & maskGEN101) === maskGEN101).toBe(true);
    expect((roomTimetable['Field'] & maskGEN101) === maskGEN101).toBe(true);
    expect((yearTimetable[1] & maskGEN101) === maskGEN101).toBe(true);

    // Collision should now trigger on these pre-assigned slots
    expect(checkCollision('T_Sompong', 'OtherRoom', 1, maskENE220)).toBe(true);
    expect(checkCollision('OtherTeacher', 'N18_Room2', 1, maskENE220)).toBe(true);
    expect(checkCollision('OtherTeacher', 'OtherRoom', 2, maskENE220)).toBe(true);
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

  test('MRV sorting prioritizes stricter room constraints (labs before lecture rooms)', () => {
    const list = new LinkedList();
    const sLecture = new Subject({
      courseId: 'LEC',
      hours: 3,
      reqRoom: 'N18_Room1',
      isLocked: false
    });
    const sLab = new Subject({
      courseId: 'LAB',
      hours: 3,
      reqRoom: 'ComputerLab',
      isLocked: false
    });

    list.append(sLecture);
    list.append(sLab);

    const sorted = prepareSubjects(list);

    expect(sorted[0].courseId).toBe('LAB');
    expect(sorted[1].courseId).toBe('LEC');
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
      reqRoom: 'Room_A',
      yearLevel: 1,
      isLocked: false
    });

    const sUnconstrained = new Subject({
      courseId: 'FREE',
      teacherId: 'T_Free',
      hours: 3,
      reqRoom: 'Room_A',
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

    // Verify Constraint 2: No two distinct subjects in the same room overlap
    for (let i = 0; i < allSubjects.length; i++) {
      for (let j = i + 1; j < allSubjects.length; j++) {
        const s1 = allSubjects[i];
        const s2 = allSubjects[j];
        if (shouldNotOverlap(s1, s2) && s1.reqRoom && s2.reqRoom && s1.reqRoom === s2.reqRoom) {
          expect(intervalsOverlap(s1, s2)).toBe(false);
        }
      }
    }

    // Verify Constraint 3: No two distinct subjects with the same year level overlap
    for (let i = 0; i < allSubjects.length; i++) {
      for (let j = i + 1; j < allSubjects.length; j++) {
        const s1 = allSubjects[i];
        const s2 = allSubjects[j];
        if (shouldNotOverlap(s1, s2) && s1.yearLevel && s2.yearLevel && s1.yearLevel === s2.yearLevel) {
          expect(intervalsOverlap(s1, s2)).toBe(false);
        }
      }
    }

    // Verify Constraint 4: No subject overlaps with pre-blocked teacher unavailability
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
    // Subject A and Subject B share Room_X and both need 3 hours.
    // Teacher T1 has subjects A and C.
    // We constrain the timetable to only 1 day (options: { totalDays: 1, slotsPerDay: 8 })
    const subjectA = new Subject({
      courseId: 'SUB_A',
      teacherId: 'T1',
      reqRoom: 'Room_X',
      yearLevel: 1,
      hours: 4
    });
    const subjectB = new Subject({
      courseId: 'SUB_B',
      teacherId: 'T2',
      reqRoom: 'Room_X',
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
    // ENE210 sec 1 and sec 2 both taught by T_Wichai in N18_Room1 for Year 2
    const sec1 = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
      yearLevel: 2,
      hours: 3
    });
    const sec2 = new Subject({
      courseId: 'ENE210',
      section: 2,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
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
      reqRoom: 'N18_Room1',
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
    expect((roomTimetable['N18_Room1'] & oldMask) === 0n).toBe(true);
    expect((yearTimetable[2] & oldMask) === 0n).toBe(true);

    expect((teacherTimetable['T_Wichai'] & newMask) === newMask).toBe(true);
    expect((roomTimetable['N18_Room1'] & newMask) === newMask).toBe(true);
    expect((yearTimetable[2] & newMask) === newMask).toBe(true);
  });

  test('validateMove allows in-place move without self-collision', () => {
    const subject = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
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

  test('validateMove allows changing room during move', () => {
    const subject = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
      yearLevel: 2,
      hours: 3
    });

    solveSchedule([subject]);
    const result = validateMove(subject, 1, 4, 'ComputerLab');

    expect(result.valid).toBe(true);
    expect(result.success).toBe(true);
    expect(subject.reqRoom).toBe('ComputerLab');
    expect(subject.assignedDay).toBe(1);
    expect(subject.assignedTime).toBe(4);

    const mask = createSlotMask(1, 4, 3);
    expect((roomTimetable['ComputerLab'] & mask) === mask).toBe(true);
    expect((roomTimetable['N18_Room1'] & mask) === 0n).toBe(true);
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
      reqRoom: 'N18_Room1',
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
    expect((roomTimetable['N18_Room1'] & oldMask) === oldMask).toBe(true);
    expect((yearTimetable[2] & oldMask) === oldMask).toBe(true);
  });

  test('validateMove detects Room Collision and reverts state', () => {
    // Subject A is in ComputerLab at Day 1, Start 0..2
    const subjectA = new Subject({
      courseId: 'ENE230',
      section: 1,
      teacherId: 'T_Sompong',
      reqRoom: 'ComputerLab',
      yearLevel: 2,
      hours: 3
    });
    // Subject B is in MicroLab at Day 1, Start 4..6
    const subjectB = new Subject({
      courseId: 'ENE310',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'MicroLab',
      yearLevel: 3,
      hours: 3
    });

    solveSchedule([subjectA, subjectB]);

    const oldDayB = subjectB.assignedDay;
    const oldTimeB = subjectB.assignedTime;

    // Try moving Subject B into ComputerLab at the same time as Subject A (collides with Subject A on room)
    const result = validateMove(subjectB, subjectA.assignedDay, subjectA.assignedTime, 'ComputerLab');

    expect(result.valid).toBe(false);
    expect(result.success).toBe(false);
    expect(result.error).toBe('Room Collision');

    // Subject B retains its original assignment and room
    expect(subjectB.reqRoom).toBe('MicroLab');
    expect(subjectB.assignedDay).toBe(oldDayB);
    expect(subjectB.assignedTime).toBe(oldTimeB);
  });

  test('validateMove detects Year Collision and reverts state', () => {
    // Two different Year 2 subjects with different teachers and different rooms
    const subjectA = new Subject({
      courseId: 'ENE210',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
      yearLevel: 2,
      hours: 3
    });
    const subjectB = new Subject({
      courseId: 'ENE230',
      section: 1,
      teacherId: 'T_Sompong',
      reqRoom: 'ComputerLab',
      yearLevel: 2,
      hours: 3
    });

    solveSchedule([subjectA, subjectB]);

    const targetDay = subjectA.assignedDay;
    const targetTime = subjectA.assignedTime;

    // Try moving Subject B to the same time as Subject A for Year 2 (in a free room Room_Z)
    const result = validateMove(subjectB, targetDay, targetTime, 'Room_Z');

    expect(result.valid).toBe(false);
    expect(result.success).toBe(false);
    expect(result.error).toBe('Year Collision');

    // Subject B retains original assignment
    expect(subjectB.reqRoom).toBe('ComputerLab');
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
      reqRoom: 'Room_1',
      yearLevel: 1,
      hours: 2
    });
    const subB = new Subject({
      courseId: 'SUB_B',
      teacherId: 'T_Beta',
      reqRoom: 'Room_2',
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
