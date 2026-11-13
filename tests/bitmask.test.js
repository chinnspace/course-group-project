import {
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
} from '../src/core/bitmaskHelper.js';
import { Subject } from '../src/models/Subject.js';
import { parseTeachersCSV } from '../src/core/csvParser.js';

describe('Phase 2: Bitmask Helper & Slot Masks', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('createSlotMask should generate correct BigInt bitmasks', () => {
    // Day 0, Start 0, Hours 1 -> bit 0 (1n)
    const maskSingle = createSlotMask(0, 0, 1);
    expect(maskSingle).toBe(1n);

    // Day 0, Start 0, Hours 3 -> bits 0, 1, 2 (7n = 0b111n)
    const maskThreeHours = createSlotMask(0, 0, 3);
    expect(maskThreeHours).toBe(7n);

    // Day 1, Start 4, Hours 2 -> bits (1 * 16 + 4) and (1 * 16 + 5) = bits 20 and 21
    const maskDayOne = createSlotMask(1, 4, 2);
    const expectedDayOne = (1n << 20n) | (1n << 21n);
    expect(maskDayOne).toBe(expectedDayOne);

    // Day 4, Start 12, Hours 2 -> bits (4 * 16 + 12) and (4 * 16 + 13) = bits 76 and 77
    const maskDayFour = createSlotMask(4, 12, 2);
    const expectedDayFour = (1n << 76n) | (1n << 77n);
    expect(maskDayFour).toBe(expectedDayFour);
  });

  test('resetTimetables should clear all global timetables', () => {
    teacherTimetable['T_Wichai'] = 15n;
    roomTimetable['Room_1'] = 7n;
    yearTimetable[1] = 3n;

    resetTimetables();

    expect(teacherTimetable['T_Wichai']).toBeUndefined();
    expect(roomTimetable['Room_1']).toBeUndefined();
    expect(yearTimetable[1]).toBe(0n);
    expect(yearTimetable.every((y) => y === 0n)).toBe(true);
  });
});

describe('Phase 2: Teacher Pre-blocking', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('preBlockTeacherUnavailability should block teacher unavailable days and hours into teacherTimetable', () => {
    const unavailabilities = [
      { teacherId: 'T_Wichai', unavailableDay: 4, unavailableStartTime: 0, unavailableHours: 4 },
      { teacherId: 'T_Sompong', unavailableDay: 0, unavailableStartTime: 12, unavailableHours: 4 },
      { teacherId: 'T_Sompong', unavailableDay: 2, unavailableStartTime: 8, unavailableHours: 2 },
      { teacherId: 'T_Mana', unavailableDay: 1, unavailableStartTime: 0, unavailableHours: 8 }
    ];

    preBlockTeacherUnavailability(unavailabilities);

    // T_Wichai: Day 4, Start 0, Hours 4 -> bits 64, 65, 66, 67
    const expectedWichai = createSlotMask(4, 0, 4);
    expect(teacherTimetable['T_Wichai']).toBe(expectedWichai);

    // T_Sompong: Day 0 [12..16) and Day 2 [8..10)
    const expectedSompongDay0 = createSlotMask(0, 12, 4);
    const expectedSompongDay2 = createSlotMask(2, 8, 2);
    const expectedSompong = expectedSompongDay0 | expectedSompongDay2;
    expect(teacherTimetable['T_Sompong']).toBe(expectedSompong);

    // T_Mana: Day 1, Start 0, Hours 8
    const expectedMana = createSlotMask(1, 0, 8);
    expect(teacherTimetable['T_Mana']).toBe(expectedMana);
  });

  test('preBlockTeacherUnavailability works seamlessly with parseTeachersCSV', () => {
    const teacherData = parseTeachersCSV('data/sample_teachers_input_database.csv');
    preBlockTeacherUnavailability(teacherData);

    expect(typeof teacherTimetable['T_Wichai']).toBe('bigint');
    expect(typeof teacherTimetable['T_Sompong']).toBe('bigint');
    expect(typeof teacherTimetable['T_Mana']).toBe('bigint');

    // T_Wichai should be blocked on Day 4, Start 0, Hours 4
    const wichaiBlockedMask = createSlotMask(4, 0, 2);
    expect((teacherTimetable['T_Wichai'] & wichaiBlockedMask) !== 0n).toBe(true);

    // T_Wichai should be available on Day 4, Start 4, Hours 2
    const wichaiFreeMask = createSlotMask(4, 4, 2);
    expect((teacherTimetable['T_Wichai'] & wichaiFreeMask) === 0n).toBe(true);
  });
});

describe('Phase 2: Collision Detection', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('checkCollision returns true on teacher collision', () => {
    teacherTimetable['T_Wichai'] = createSlotMask(4, 0, 4);

    const collidingSlot = createSlotMask(4, 2, 2);
    const freeSlot = createSlotMask(4, 4, 2);

    expect(checkCollision('T_Wichai', 'Room_1', 2, collidingSlot)).toBe(true);
    expect(checkCollision('T_Wichai', 'Room_1', 2, freeSlot)).toBe(false);
  });

  test('checkCollision returns true on room collision', () => {
    roomTimetable['ComputerLab'] = createSlotMask(1, 4, 3);

    const collidingSlot = createSlotMask(1, 5, 2);
    const freeSlot = createSlotMask(1, 0, 3);

    expect(checkCollision('T_Free', 'ComputerLab', 1, collidingSlot)).toBe(true);
    expect(checkCollision('T_Free', 'ComputerLab', 1, freeSlot)).toBe(false);
    // Same slot in a different free room has no collision
    expect(checkCollision('T_Free', 'Room_Other', 1, collidingSlot)).toBe(false);
  });

  test('checkCollision returns true on yearLevel collision', () => {
    yearTimetable[2] = createSlotMask(2, 0, 3);

    const collidingSlot = createSlotMask(2, 1, 2);
    const freeSlot = createSlotMask(2, 4, 3);

    // Year 2 has collision
    expect(checkCollision('T_Free', 'Room_Free', 2, collidingSlot)).toBe(true);
    // Year 3 does not collide at the same slot
    expect(checkCollision('T_Free', 'Room_Free', 3, collidingSlot)).toBe(false);
    // Year 2 is free at another slot
    expect(checkCollision('T_Free', 'Room_Free', 2, freeSlot)).toBe(false);
  });

  test('checkCollision returns false when all 3 timetables are free', () => {
    const slot = createSlotMask(3, 0, 3);
    expect(checkCollision('T_Unassigned', 'Room_Clean', 1, slot)).toBe(false);
  });

  test('getCollisionDetails correctly identifies collision type', () => {
    teacherTimetable['T1'] = createSlotMask(0, 0, 2);
    roomTimetable['R1'] = createSlotMask(1, 0, 2);
    yearTimetable[2] = createSlotMask(2, 0, 2);

    expect(getCollisionDetails('T1', 'R2', 1, createSlotMask(0, 1, 1))).toBe('Teacher Collision');
    expect(getCollisionDetails('T2', 'R1', 1, createSlotMask(1, 1, 1))).toBe('Room Collision');
    expect(getCollisionDetails('T2', 'R2', 2, createSlotMask(2, 1, 1))).toBe('Year Collision');
    expect(getCollisionDetails('T2', 'R2', 1, createSlotMask(3, 0, 2))).toBeNull();
  });
});

describe('Phase 2: Slot Assignment & Backtracking Support', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('assignSlot updates teacher, room, and year timetables', () => {
    const slotMask = createSlotMask(2, 0, 3);

    assignSlot('T_Sompong', 'N18_Room2', 2, slotMask);

    expect(teacherTimetable['T_Sompong']).toBe(slotMask);
    expect(roomTimetable['N18_Room2']).toBe(slotMask);
    expect(yearTimetable[2]).toBe(slotMask);

    // Collision should now trigger for all 3
    expect(checkCollision('T_Sompong', 'OtherRoom', 1, slotMask)).toBe(true);
    expect(checkCollision('OtherTeacher', 'N18_Room2', 1, slotMask)).toBe(true);
    expect(checkCollision('OtherTeacher', 'OtherRoom', 2, slotMask)).toBe(true);
  });

  test('assignSlot accepts Subject instance directly', () => {
    const subject = new Subject({
      courseId: 'ENE220',
      courseName: 'Communication Systems I',
      teacherId: 'T_Sompong',
      reqRoom: 'N18_Room2',
      yearLevel: 2
    });

    const slotMask = createSlotMask(2, 0, 3);
    assignSlot(subject, slotMask);

    expect(teacherTimetable['T_Sompong']).toBe(slotMask);
    expect(roomTimetable['N18_Room2']).toBe(slotMask);
    expect(yearTimetable[2]).toBe(slotMask);
  });

  test('removeSlot clears the mask from all 3 timetables for backtracking', () => {
    const slot1 = createSlotMask(2, 0, 3);
    const slot2 = createSlotMask(2, 4, 3);

    assignSlot('T_Sompong', 'N18_Room2', 2, slot1);
    assignSlot('T_Sompong', 'N18_Room2', 2, slot2);

    expect(teacherTimetable['T_Sompong']).toBe(slot1 | slot2);

    // Remove slot2 (backtrack)
    removeSlot('T_Sompong', 'N18_Room2', 2, slot2);

    expect(teacherTimetable['T_Sompong']).toBe(slot1);
    expect(roomTimetable['N18_Room2']).toBe(slot1);
    expect(yearTimetable[2]).toBe(slot1);

    // slot2 should now be collision-free
    expect(checkCollision('T_Sompong', 'N18_Room2', 2, slot2)).toBe(false);
    // slot1 should still collide
    expect(checkCollision('T_Sompong', 'N18_Room2', 2, slot1)).toBe(true);
  });
});
