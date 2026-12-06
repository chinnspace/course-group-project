import { Subject } from '../src/models/Subject.js';
import { LinkedList, Node } from '../src/models/LinkedList.js';
import { parseSubjectsCSV, parseTeachersCSV, parseCSVText } from '../src/core/csvParser.js';

describe('Phase 1: Subject Model', () => {
  test('should correctly instantiate a Subject using an options object', () => {
    const subject = new Subject({
      courseId: 'ENE230',
      courseName: 'Data Structures & Algorithms',
      teacherId: 'T_Sompong',
      section: 1,
      hours: 3,
      yearLevel: 2,
      courseType: 'Department',
      isLocked: false,
      reqDay: -1,
      reqStartTime: -1,
      assignedDay: null,
      assignedTime: null
    });

    expect(subject.courseId).toBe('ENE230');
    expect(subject.courseName).toBe('Data Structures & Algorithms');
    expect(subject.teacherId).toBe('T_Sompong');
    expect(subject.section).toBe(1);
    expect(subject.hours).toBe(3);
    expect(subject.yearLevel).toBe(2);
    expect(subject.courseType).toBe('Department');
    expect(subject.isLocked).toBe(false);
    expect(subject.reqDay).toBe(-1);
    expect(subject.reqStartTime).toBe(-1);
    expect(subject.assignedDay).toBeNull();
    expect(subject.assignedTime).toBeNull();
  });

  test('should correctly instantiate with default values', () => {
    const subject = new Subject({ courseId: 'TEST101' });

    expect(subject.courseId).toBe('TEST101');
    expect(subject.courseName).toBe('');
    expect(subject.teacherId).toBe('');
    expect(subject.section).toBe(1);
    expect(subject.hours).toBe(0);
    expect(subject.yearLevel).toBe(1);
    expect(subject.courseType).toBe('Department');
    expect(subject.isLocked).toBe(false);
    expect(subject.reqDay).toBe(-1);
    expect(subject.reqStartTime).toBe(-1);
    expect(subject.assignedDay).toBeNull();
    expect(subject.assignedTime).toBeNull();
  });

  test('should clone a Subject with property overrides', () => {
    const original = new Subject({
      courseId: 'ENE210',
      courseName: 'Discrete Mathematics',
      teacherId: 'T_Wichai',
      section: 1,
      hours: 3,
      yearLevel: 2,
      courseType: 'Department',
      isLocked: false
    });

    const clone = original.clone({ section: 2 });

    expect(clone).not.toBe(original);
    expect(clone.section).toBe(2);
    expect(clone.courseId).toBe('ENE210');
    expect(clone.courseName).toBe('Discrete Mathematics');
    expect(clone.teacherId).toBe('T_Wichai');
    expect(clone.hours).toBe(3);
  });
});

describe('Phase 1: LinkedList Model', () => {
  test('should initialize an empty linked list', () => {
    const list = new LinkedList();
    expect(list.head).toBeNull();
    expect(list.tail).toBeNull();
    expect(list.size).toBe(0);
    expect(list.length).toBe(0);
    expect(list.isEmpty()).toBe(true);
    expect(list.toArray()).toEqual([]);
  });

  test('should append items in O(1) time and maintain head and tail', () => {
    const list = new LinkedList();
    const s1 = new Subject({ courseId: 'ENE210', section: 1 });
    const s2 = new Subject({ courseId: 'ENE210', section: 2 });
    const s3 = new Subject({ courseId: 'ENE220', section: 1 });

    list.append(s1);
    expect(list.head.data).toBe(s1);
    expect(list.tail.data).toBe(s1);
    expect(list.size).toBe(1);

    list.append(s2);
    expect(list.head.data).toBe(s1);
    expect(list.head.next.data).toBe(s2);
    expect(list.tail.data).toBe(s2);
    expect(list.size).toBe(2);

    list.append(s3);
    expect(list.head.data).toBe(s1);
    expect(list.tail.data).toBe(s3);
    expect(list.size).toBe(3);

    const arr = list.toArray();
    expect(arr).toHaveLength(3);
    expect(arr[0].courseId).toBe('ENE210');
    expect(arr[0].section).toBe(1);
    expect(arr[1].section).toBe(2);
    expect(arr[2].courseId).toBe('ENE220');
  });

  test('should support prepend, find, iteration, and clear', () => {
    const list = new LinkedList();
    const s1 = new Subject({ courseId: 'SUBJ_B', section: 1 });
    const s0 = new Subject({ courseId: 'SUBJ_A', section: 1 });

    list.append(s1);
    list.prepend(s0);

    expect(list.head.data.courseId).toBe('SUBJ_A');
    expect(list.tail.data.courseId).toBe('SUBJ_B');
    expect(list.size).toBe(2);

    // Iteration via for...of
    const collected = [];
    for (const item of list) {
      collected.push(item.courseId);
    }
    expect(collected).toEqual(['SUBJ_A', 'SUBJ_B']);

    // Find
    const found = list.find((sub) => sub.courseId === 'SUBJ_B');
    expect(found).toBe(s1);

    const notFound = list.find((sub) => sub.courseId === 'NONEXISTENT');
    expect(notFound).toBeNull();

    // Clear
    list.clear();
    expect(list.isEmpty()).toBe(true);
    expect(list.head).toBeNull();
    expect(list.tail).toBeNull();
    expect(list.size).toBe(0);
  });
});

describe('Phase 1: CSV Parser', () => {
  const subjectsPath = 'data/sample_subjects_input_database.csv';
  const teachersPath = 'data/sample_teachers_input_database.csv';

  test('parseCSVText should parse raw CSV text properly', () => {
    const sample = 'ColA,ColB\n"Value, 1",Value 2\r\nValue 3,Value 4';
    const parsed = parseCSVText(sample);
    expect(parsed).toEqual([
      { ColA: 'Value, 1', ColB: 'Value 2' },
      { ColA: 'Value 3', ColB: 'Value 4' }
    ]);
  });

  test('parseSubjectsCSV should read CSV and return a LinkedList of Subjects', () => {
    const list = parseSubjectsCSV(subjectsPath);

    expect(list).toBeInstanceOf(LinkedList);
    // Total 25 section nodes across all courses in sample database
    expect(list.size).toBe(25);
  });

  test('parseSubjectsCSV should clone multiple sections into distinct nodes with section: 1, 2, ...', () => {
    const list = parseSubjectsCSV(subjectsPath);
    const subjects = list.toArray();

    // Check ENE210 (2 sections)
    const ene210Sections = subjects.filter((s) => s.courseId === 'ENE210');
    expect(ene210Sections).toHaveLength(2);
    expect(ene210Sections[0].section).toBe(1);
    expect(ene210Sections[1].section).toBe(2);
    expect(ene210Sections[0].teacherId).toBe('T_Wichai');
    expect(ene210Sections[1].teacherId).toBe('T_Wichai');
    expect(ene210Sections[0].hours).toBe(3);
    expect(ene210Sections[1].hours).toBe(3);

    // Check GEN101 (4 sections)
    const gen101Sections = subjects.filter((s) => s.courseId === 'GEN101');
    expect(gen101Sections).toHaveLength(4);
    expect(gen101Sections.map((s) => s.section)).toEqual([1, 2, 3, 4]);
    gen101Sections.forEach((s) => {
      expect(s.teacherId).toBe('T_Mana');
      expect(s.hours).toBe(2);
      expect(s.courseType).toBe('Compulsory');
      expect(s.isLocked).toBe(true);
      expect(s.reqDay).toBe(4);
      expect(s.reqStartTime).toBe(12);
    });
  });

  test('parseSubjectsCSV should set isLocked = true when LockDay !== -1', () => {
    const list = parseSubjectsCSV(subjectsPath);
    const subjects = list.toArray();

    // ENE210: LockDay is -1 -> isLocked should be false
    const ene210 = subjects.find((s) => s.courseId === 'ENE210');
    expect(ene210.isLocked).toBe(false);
    expect(ene210.reqDay).toBe(-1);
    expect(ene210.reqStartTime).toBe(-1);

    // ENE220: LockDay is 2, LockStartTime is 0 -> isLocked should be true
    const ene220 = subjects.find((s) => s.courseId === 'ENE220');
    expect(ene220.isLocked).toBe(true);
    expect(ene220.reqDay).toBe(2);
    expect(ene220.reqStartTime).toBe(0);
    expect(ene220.courseType).toBe('Compulsory');

    // ENE490: LockDay is 4, LockStartTime is 4 -> isLocked should be true
    const ene490 = subjects.find((s) => s.courseId === 'ENE490');
    expect(ene490.isLocked).toBe(true);
    expect(ene490.reqDay).toBe(4);
    expect(ene490.reqStartTime).toBe(4);
  });

  test('parseTeachersCSV should parse teacher unavailability constraints into an array of objects', () => {
    const unavailabilities = parseTeachersCSV(teachersPath);

    expect(Array.isArray(unavailabilities)).toBe(true);
    expect(unavailabilities).toHaveLength(10);

    expect(unavailabilities[0]).toMatchObject({
      teacherId: 'T_Wichai',
      teacherName: 'Dr. Wichai',
      unavailableDay: 4,
      unavailableStartTime: 0,
      unavailableHours: 4
    });

    expect(unavailabilities[1]).toMatchObject({
      teacherId: 'T_Sompong',
      teacherName: 'Asst. Prof. Sompong',
      unavailableDay: 0,
      unavailableStartTime: 12,
      unavailableHours: 4
    });

    expect(unavailabilities[2]).toMatchObject({
      teacherId: 'T_Sompong',
      teacherName: 'Asst. Prof. Sompong',
      unavailableDay: 2,
      unavailableStartTime: 8,
      unavailableHours: 2
    });

    expect(unavailabilities[3]).toMatchObject({
      teacherId: 'T_Mana',
      teacherName: 'Ajarn Mana',
      unavailableDay: 1,
      unavailableStartTime: 0,
      unavailableHours: 8
    });

    expect(unavailabilities[9]).toMatchObject({
      teacherId: 'T_Piti',
      teacherName: 'Prof. Dr. Piti',
      unavailableDay: 2,
      unavailableStartTime: 0,
      unavailableHours: 16
    });
  });

  test('Subject model supports isJointSession and coTeachers with defaults and cloning', () => {
    const defaultSub = new Subject({ courseId: 'DEF101' });
    expect(defaultSub.isJointSession).toBe(false);
    expect(defaultSub.coTeachers).toEqual([]);
    expect(defaultSub.getAllTeachers()).toEqual([]);

    const jointSub = new Subject({
      courseId: 'JOINT202',
      teacherId: 'T_Primary',
      isJointSession: 'true',
      coTeachers: ' T_A ; T_B ; T_Primary '
    });
    expect(jointSub.isJointSession).toBe(true);
    expect(jointSub.coTeachers).toEqual(['T_A', 'T_B', 'T_Primary']);
    expect(jointSub.getAllTeachers()).toEqual(['T_Primary', 'T_A', 'T_B']);

    const falseFlagSub = new Subject({ courseId: 'NOJOINT', isJointSession: 'false' });
    expect(falseFlagSub.isJointSession).toBe(false);

    const cloned = jointSub.clone({ section: 2 });
    expect(cloned.isJointSession).toBe(true);
    expect(cloned.coTeachers).toEqual(['T_A', 'T_B', 'T_Primary']);
    expect(cloned.coTeachers).not.toBe(jointSub.coTeachers);
  });

  test('parseSubjectsCSV parses IsJointSession and CoTeachers columns from sample CSV', () => {
    const list = parseSubjectsCSV(subjectsPath);
    const subjects = list.toArray();

    // GEN101 has IsJointSession = true
    const gen101 = subjects.filter((s) => s.courseId === 'GEN101');
    expect(gen101).toHaveLength(4);
    gen101.forEach((s) => {
      expect(s.isJointSession).toBe(true);
      expect(s.coTeachers).toEqual([]);
    });

    // ENE499 has CoTeachers = T_Piti
    const ene499 = subjects.find((s) => s.courseId === 'ENE499');
    expect(ene499.isJointSession).toBe(false);
    expect(ene499.coTeachers).toEqual(['T_Piti']);
  });
});
