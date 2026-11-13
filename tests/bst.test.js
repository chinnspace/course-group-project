import { jest } from '@jest/globals';
import { BST, BSTNode, printTimetableByYear, setActiveBST } from '../src/models/BST.js';
import { Subject } from '../src/models/Subject.js';
import { parseSubjectsCSV, parseTeachersCSV } from '../src/core/csvParser.js';
import { preBlockTeacherUnavailability, resetTimetables } from '../src/core/bitmaskHelper.js';
import { prepareSubjects, solveSchedule } from '../src/core/scheduler.js';

describe('Phase 6: Binary Search Tree (BST) & Secondary Indexing', () => {
  beforeEach(() => {
    resetTimetables();
  });

  test('BST initializes with empty root and scheduleByYear array of size 5', () => {
    const bst = new BST();
    expect(bst.root).toBeNull();
    expect(bst.size).toBe(0);
    expect(Array.isArray(bst.scheduleByYear)).toBe(true);
    expect(bst.scheduleByYear).toHaveLength(5);
    for (let y = 0; y < 5; y++) {
      expect(Array.isArray(bst.scheduleByYear[y])).toBe(true);
      expect(bst.scheduleByYear[y]).toHaveLength(0);
    }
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

    expect(bst.size).toBe(11);

    // 4. Verify O(log n) search on BST
    const ene230Node = bst.search('ENE230');
    expect(ene230Node).not.toBeNull();
    expect(ene230Node.subjects).toHaveLength(2); // 2 sections

    const gen101Node = bst.search('GEN101');
    expect(gen101Node).not.toBeNull();
    expect(gen101Node.subjects).toHaveLength(4); // 4 sections

    // 5. Verify Secondary Index scheduleByYear O(1)
    const year1Schedule = bst.getScheduleByYear(1);
    expect(year1Schedule).toHaveLength(4); // GEN101 4 sections

    const year2Schedule = bst.getScheduleByYear(2);
    // ENE210(2) + ENE220(1) + ENE230(2) = 5
    expect(year2Schedule).toHaveLength(5);

    const year3Schedule = bst.getScheduleByYear(3);
    expect(year3Schedule).toHaveLength(1); // ENE310

    const year4Schedule = bst.getScheduleByYear(4);
    expect(year4Schedule).toHaveLength(1); // ENE490

    // 6. Test output generation
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const year2Output = bst.printTimetableByYear(2);
    expect(year2Output).toContain('ENE210');
    expect(year2Output).toContain('ENE220');
    expect(year2Output).toContain('ENE230');
    logSpy.mockRestore();
  });
});
