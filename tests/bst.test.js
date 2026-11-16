import { jest } from '@jest/globals';
import {
  BST,
  BSTNode,
  printTimetableByYear,
  printTimetableByTeacher,
  scheduleByYear,
  scheduleByTeacher,
  setActiveBST
} from '../src/models/BST.js';
import { Subject } from '../src/models/Subject.js';
import { parseSubjectsCSV, parseTeachersCSV } from '../src/core/csvParser.js';
import { preBlockTeacherUnavailability, resetTimetables } from '../src/core/bitmaskHelper.js';
import { prepareSubjects, solveSchedule } from '../src/core/scheduler.js';

describe('Phase 6: Binary Search Tree (BST) & Secondary Indexing', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('BST initializes with empty root, scheduleByYear array of size 5, and empty scheduleByTeacher object', () => {
    const bst = new BST();
    expect(bst.root).toBeNull();
    expect(bst.size).toBe(0);
    expect(Array.isArray(bst.scheduleByYear)).toBe(true);
    expect(bst.scheduleByYear).toHaveLength(5);
    for (let y = 0; y < 5; y++) {
      expect(Array.isArray(bst.scheduleByYear[y])).toBe(true);
      expect(bst.scheduleByYear[y]).toHaveLength(0);
    }
    expect(typeof bst.scheduleByTeacher).toBe('object');
    expect(Object.keys(bst.scheduleByTeacher)).toHaveLength(0);
  });

  test('BST correctly inserts subjects maintaining binary search tree invariant', () => {
    const bst = new BST();
    const s1 = new Subject({ courseId: 'ENE220', courseName: 'Comm Sys', yearLevel: 2 });
    const s2 = new Subject({ courseId: 'ENE210', courseName: 'Discrete', yearLevel: 2 });
    const s3 = new Subject({ courseId: 'ENE230', courseName: 'DSA', yearLevel: 2 });
    const s4 = new Subject({ courseId: 'GEN101', courseName: 'PE', yearLevel: 1 });
    const s5 = new Subject({ courseId: 'ENE310', courseName: 'Micro', yearLevel: 3 });

    bst.insert(s1);
    bst.insert(s2);
    bst.insert(s3);
    bst.insert(s4);
    bst.insert(s5);

    expect(bst.size).toBe(5);
    expect(bst.root.key).toBe('ENE220');

    // Left child of root should be ENE210 ('ENE210' < 'ENE220')
    expect(bst.root.left.key).toBe('ENE210');

    // Right child of root should be ENE230 ('ENE230' > 'ENE220')
    expect(bst.root.right.key).toBe('ENE230');

    // Right child of ENE230 should be GEN101
    expect(bst.root.right.right.key).toBe('GEN101');

    // Left child of GEN101 should be ENE310
    expect(bst.root.right.right.left.key).toBe('ENE310');
  });

  test('BST handles multiple sections with identical courseId under the same node', () => {
    const bst = new BST();
    const sec1 = new Subject({ courseId: 'ENE210', section: 1, yearLevel: 2 });
    const sec2 = new Subject({ courseId: 'ENE210', section: 2, yearLevel: 2 });

    bst.insert(sec1);
    bst.insert(sec2);

    expect(bst.size).toBe(2);
    const node = bst.search('ENE210');
    expect(node).not.toBeNull();
    expect(node.key).toBe('ENE210');
    expect(node.subjects).toHaveLength(2);
    expect(node.subjects[0].section).toBe(1);
    expect(node.subjects[1].section).toBe(2);
  });

  test('BST in-order traversal returns nodes sorted alphabetically by courseId', () => {
    const bst = new BST();
    const courses = ['GEN101', 'ENE490', 'ENE210', 'ENE310', 'ENE220', 'ENE230'];
    for (const c of courses) {
      bst.insert(new Subject({ courseId: c, yearLevel: 1 }));
    }

    const traversed = bst.inOrderTraversal();
    const keys = traversed.map((n) => n.key);
    expect(keys).toEqual(['ENE210', 'ENE220', 'ENE230', 'ENE310', 'ENE490', 'GEN101']);
  });

  test('search finds subjects in O(log n) time and returns null for missing keys', () => {
    const bst = new BST();
    const s1 = new Subject({ courseId: 'ENE220', courseName: 'Comm Sys', yearLevel: 2 });
    const s2 = new Subject({ courseId: 'ENE210', courseName: 'Discrete', yearLevel: 2 });
    const s3 = new Subject({ courseId: 'ENE230', courseName: 'DSA', yearLevel: 2 });

    bst.insertAll([s1, s2, s3]);

    // Search existing
    const found210 = bst.search('ENE210');
    expect(found210).not.toBeNull();
    expect(found210.key).toBe('ENE210');
    expect(found210.data.courseName).toBe('Discrete');

    const found230 = bst.find('ENE230');
    expect(found230).not.toBeNull();
    expect(found230.key).toBe('ENE230');

    // Search missing
    const notFound = bst.search('NONEXISTENT');
    expect(notFound).toBeNull();
  });

  test('Secondary Index scheduleByYear groups subjects by year level in O(1) time', () => {
    const bst = new BST();

    const y1 = new Subject({ courseId: 'GEN101', section: 1, yearLevel: 1 });
    const y2_a = new Subject({ courseId: 'ENE210', section: 1, yearLevel: 2 });
    const y2_b = new Subject({ courseId: 'ENE220', section: 1, yearLevel: 2 });
    const y2_c = new Subject({ courseId: 'ENE230', section: 1, yearLevel: 2 });
    const y3 = new Subject({ courseId: 'ENE310', section: 1, yearLevel: 3 });
    const y4 = new Subject({ courseId: 'ENE490', section: 1, yearLevel: 4 });

    bst.insertAll([y1, y2_a, y2_b, y2_c, y3, y4]);

    // O(1) array access via scheduleByYear
    expect(bst.scheduleByYear[1]).toEqual([y1]);
    expect(bst.scheduleByYear[2]).toEqual([y2_a, y2_b, y2_c]);
    expect(bst.scheduleByYear[3]).toEqual([y3]);
    expect(bst.scheduleByYear[4]).toEqual([y4]);

    // Access via getScheduleByYear method
    expect(bst.getScheduleByYear(2)).toHaveLength(3);
    expect(bst.getScheduleByYear(0)).toHaveLength(0);
  });

  test('Secondary Index scheduleByTeacher groups subjects by teacher ID in O(1) time', () => {
    const bst = new BST();

    const t1_a = new Subject({ courseId: 'ENE210', section: 1, teacherId: 'T_Wichai', yearLevel: 2 });
    const t1_b = new Subject({ courseId: 'ENE210', section: 2, teacherId: 'T_Wichai', yearLevel: 2 });
    const t2_a = new Subject({ courseId: 'ENE220', section: 1, teacherId: 'T_Sompong', yearLevel: 2 });
    const t3_a = new Subject({ courseId: 'GEN101', section: 1, teacherId: 'T_GEN', yearLevel: 1 });

    bst.insertAll([t1_a, t1_b, t2_a, t3_a]);

    // O(1) direct object lookup via scheduleByTeacher
    expect(bst.scheduleByTeacher['T_Wichai']).toEqual([t1_a, t1_b]);
    expect(bst.scheduleByTeacher['T_Sompong']).toEqual([t2_a]);
    expect(bst.scheduleByTeacher['T_GEN']).toEqual([t3_a]);

    // Access via getScheduleByTeacher method
    expect(bst.getScheduleByTeacher('T_Wichai')).toHaveLength(2);
    expect(bst.getScheduleByTeacher('T_Sompong')).toHaveLength(1);
    expect(bst.getScheduleByTeacher('NON_EXISTENT')).toHaveLength(0);
    expect(bst.getScheduleByTeacher('')).toHaveLength(0);
  });

  test('setActiveBST synchronizes module-level scheduleByYear and scheduleByTeacher', () => {
    const bst = new BST();
    const s1 = new Subject({ courseId: 'ENE230', section: 1, teacherId: 'T_Prayuth', yearLevel: 2 });
    bst.insert(s1);

    setActiveBST(bst);

    expect(scheduleByYear[2]).toContain(s1);
    expect(scheduleByTeacher['T_Prayuth']).toContain(s1);
  });

  test('printTimetableByYear formats and outputs timetable schedule for a year', () => {
    const bst = new BST();
    const s1 = new Subject({
      courseId: 'ENE210',
      courseName: 'Discrete Mathematics',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
      yearLevel: 2,
      hours: 3,
      assignedDay: 0,
      assignedTime: 8
    });
    const s2 = new Subject({
      courseId: 'ENE220',
      courseName: 'Communication Systems I',
      section: 1,
      teacherId: 'T_Sompong',
      reqRoom: 'N18_Room2',
      yearLevel: 2,
      hours: 3,
      isLocked: true,
      assignedDay: 2,
      assignedTime: 0
    });

    bst.insert(s1);
    bst.insert(s2);

    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const output = bst.printTimetableByYear(2);

    expect(logSpy).toHaveBeenCalled();
    expect(output).toContain('Timetable Schedule for Year Level: 2');
    expect(output).toContain('Monday');
    expect(output).toContain('ENE210 (Sec 1) - Discrete Mathematics');
    expect(output).toContain('Wednesday');
    expect(output).toContain('ENE220 (Sec 1) - Communication Systems I [LOCKED]');

    logSpy.mockRestore();
  });

  test('printTimetableByYear handles empty year schedule gracefully', () => {
    const bst = new BST();
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const output = printTimetableByYear(3, bst);

    expect(output).toContain('No subjects scheduled for Year 3.');
    logSpy.mockRestore();
  });

  test('printTimetableByTeacher formats and outputs timetable schedule for an individual teacher', () => {
    const bst = new BST();
    const s1 = new Subject({
      courseId: 'ENE210',
      courseName: 'Discrete Mathematics',
      section: 1,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
      yearLevel: 2,
      hours: 3,
      assignedDay: 0,
      assignedTime: 8
    });
    const s2 = new Subject({
      courseId: 'ENE210',
      courseName: 'Discrete Mathematics',
      section: 2,
      teacherId: 'T_Wichai',
      reqRoom: 'N18_Room1',
      yearLevel: 2,
      hours: 3,
      isLocked: false,
      assignedDay: 3,
      assignedTime: 2
    });

    bst.insert(s1);
    bst.insert(s2);

    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const output = bst.printTimetableByTeacher('T_Wichai');

    expect(logSpy).toHaveBeenCalled();
    expect(output).toContain('Timetable Schedule for Teacher: T_Wichai');
    expect(output).toContain('Monday');
    expect(output).toContain('ENE210 (Sec 1) - Discrete Mathematics');
    expect(output).toContain('Thursday');
    expect(output).toContain('ENE210 (Sec 2) - Discrete Mathematics');

    // Standalone printTimetableByTeacher invocation
    const standaloneOutput = printTimetableByTeacher('T_Wichai', bst);
    expect(standaloneOutput).toContain('Timetable Schedule for Teacher: T_Wichai');

    logSpy.mockRestore();
  });

  test('printTimetableByTeacher handles empty teacher schedule gracefully', () => {
    const bst = new BST();
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const output = printTimetableByTeacher('T_NonExistent', bst);

    expect(output).toContain('No subjects scheduled for Teacher T_NonExistent.');
    logSpy.mockRestore();
  });

  test('Full pipeline: Parse -> Pre-block -> Prepare -> Solve -> Index in BST -> Output', () => {
    // 1. Parse CSV databases
    const teachers = parseTeachersCSV('data/sample_teachers_input_database.csv');
    preBlockTeacherUnavailability(teachers);

    const subjectsList = parseSubjectsCSV('data/sample_subjects_input_database.csv');

    // 2. Prepare & Backtrack solve
    const remaining = prepareSubjects(subjectsList);
    const solved = solveSchedule(remaining);
    expect(solved).toBe(true);

    // 3. Index all scheduled subjects into BST
    const bst = new BST();
    for (const sub of subjectsList) {
      bst.insert(sub);
    }

    expect(bst.size).toBe(25);

    // 4. Verify O(log n) search on BST
    const ene230Node = bst.search('ENE230');
    expect(ene230Node).not.toBeNull();
    expect(ene230Node.subjects).toHaveLength(2); // 2 sections

    const gen101Node = bst.search('GEN101');
    expect(gen101Node).not.toBeNull();
    expect(gen101Node.subjects).toHaveLength(4); // 4 sections

    // 5. Verify Secondary Index scheduleByYear O(1)
    const year1Schedule = bst.getScheduleByYear(1);
    expect(year1Schedule).toHaveLength(12); // GEN101(4) + MTH101(1) + GEN111(1) + PHY101(2) + CPE100(2) + GEN201(2)

    const year2Schedule = bst.getScheduleByYear(2);
    // ENE210(2) + ENE220(1) + ENE230(2) + ENE206(1) = 6
    expect(year2Schedule).toHaveLength(6);

    const year3Schedule = bst.getScheduleByYear(3);
    // ENE310(1) + ENE321(1) + ENE350(1) + ENE390(1) = 4
    expect(year3Schedule).toHaveLength(4);

    const year4Schedule = bst.getScheduleByYear(4);
    // ENE490(1) + ENE480(1) + ENE499(1) = 3
    expect(year4Schedule).toHaveLength(3);

    // 6. Verify Secondary Index scheduleByTeacher O(1)
    const wichaiSchedule = bst.getScheduleByTeacher('T_Wichai');
    expect(wichaiSchedule).toHaveLength(3); // ENE210 Sec 1 & 2, ENE310 Sec 1
    const wichaiCourses = wichaiSchedule.map((s) => s.courseId);
    expect(wichaiCourses).toContain('ENE210');
    expect(wichaiCourses).toContain('ENE310');

    const sompongSchedule = bst.getScheduleByTeacher('T_Sompong');
    expect(sompongSchedule).toHaveLength(4); // ENE220, ENE230 (2), ENE490
    const sompongCourses = sompongSchedule.map((s) => s.courseId);
    expect(sompongCourses).toContain('ENE220');
    expect(sompongCourses).toContain('ENE230');
    expect(sompongCourses).toContain('ENE490');

    const manaSchedule = bst.getScheduleByTeacher('T_Mana');
    expect(manaSchedule).toHaveLength(4); // GEN101 Sec 1..4
    expect(manaSchedule[0].courseId).toBe('GEN101');

    // 7. Test output generation
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const year2Output = bst.printTimetableByYear(2);
    expect(year2Output).toContain('ENE210');
    expect(year2Output).toContain('ENE220');
    expect(year2Output).toContain('ENE230');

    const teacherOutput = bst.printTimetableByTeacher('T_Wichai');
    expect(teacherOutput).toContain('Timetable Schedule for Teacher: T_Wichai');
    expect(teacherOutput).toContain('ENE210');
    logSpy.mockRestore();
  });
});
