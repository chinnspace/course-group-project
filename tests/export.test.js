import fs from 'fs';
import os from 'os';
import path from 'path';
import { Subject } from '../src/models/Subject.js';
import { BST } from '../src/models/BST.js';
import { LinkedList } from '../src/models/LinkedList.js';
import { parseSubjectsCSV, parseTeachersCSV } from '../src/core/csvParser.js';
import {
  resetTimetables,
  preBlockTeacherUnavailability,
  teacherTimetable,
  yearTimetable,
  createSlotMask
} from '../src/core/bitmaskHelper.js';
import { prepareSubjects, solveSchedule } from '../src/core/scheduler.js';
import {
  exportScheduleToCSV,
  saveScheduleState,
  loadScheduleState
} from '../src/core/exportHelper.js';
import { app, executeAutoSchedule } from '../src/server.js';
import http from 'http';

function request(method, url, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = new http.IncomingMessage();
    req.method = method.toUpperCase();
    req.url = url;
    req.headers = {
      'content-type': 'application/json',
      accept: '*/*',
      ...headers
    };
    if (body !== null) {
      req.body = body;
    }

    const res = new http.ServerResponse(req);
    let outputData = '';

    res.write = (chunk) => {
      outputData += chunk;
      return true;
    };

    res.end = (chunk) => {
      if (chunk) outputData += chunk;
      let parsed = outputData;
      try {
        parsed = JSON.parse(outputData);
      } catch {
        parsed = outputData;
      }
      resolve({
        status: res.statusCode,
        statusCode: res.statusCode,
        body: parsed,
        text: outputData,
        headers: res.getHeaders ? res.getHeaders() : {}
      });
    };

    try {
      app(req, res);
    } catch (err) {
      reject(err);
    }
  });
}

describe('Phase 8: State Persistence and File Exporting', () => {
  const testJsonPath = 'data/test_schedule_persistence.json';
  let suiteTmpDir;
  let originalUserDataPath;

  beforeAll(() => {
    originalUserDataPath = process.env.USER_DATA_PATH;
    suiteTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartschedule-export-suite-'));
    process.env.USER_DATA_PATH = suiteTmpDir;
  });

  beforeEach(() => {
    resetTimetables();
  });

  afterAll(() => {
    if (originalUserDataPath === undefined) {
      delete process.env.USER_DATA_PATH;
    } else {
      process.env.USER_DATA_PATH = originalUserDataPath;
    }
    if (suiteTmpDir) {
      fs.rmSync(suiteTmpDir, { recursive: true, force: true });
    }
    if (fs.existsSync(testJsonPath)) {
      fs.unlinkSync(testJsonPath);
    }
  });

  test('exportScheduleToCSV formats timetable data into valid CSV string', () => {
    const sub1 = new Subject({
      courseId: 'ENE210',
      courseName: 'Discrete Mathematics',
      teacherId: 'T_Wichai',
      section: 1,
      hours: 3,
      yearLevel: 2,
      courseType: 'Department',
      assignedDay: 0,
      assignedTime: 8,
      isLocked: false
    });

    const sub2 = new Subject({
      courseId: 'ENE220',
      courseName: 'Communication Systems I',
      teacherId: 'T_Sompong',
      section: 1,
      hours: 3,
      yearLevel: 2,
      courseType: 'Compulsory',
      assignedDay: 2,
      assignedTime: 0,
      isLocked: true
    });

    const bst = new BST();
    bst.insert(sub1);
    bst.insert(sub2);

    const csvOutput = exportScheduleToCSV(2, bst);
    const lines = csvOutput.split('\r\n');

    expect(lines.length).toBe(3); // Header + 2 rows
    expect(lines[0]).toContain('CourseID,CourseName,TeacherID,Section,Hours,YearLevel');

    // Row 1 (ENE210 on Monday at slot 8 -> 12:00)
    expect(lines[1]).toContain('ENE210');
    expect(lines[1]).toContain('Discrete Mathematics');
    expect(lines[1]).toContain('Monday');
    expect(lines[1]).toContain('12:00');

    // Row 2 (ENE220 on Wednesday at slot 0 -> 08:00)
    expect(lines[2]).toContain('ENE220');
    expect(lines[2]).toContain('Wednesday');
    expect(lines[2]).toContain('08:00');
    expect(lines[2]).toContain('true'); // IsLocked
  });

  test('exportScheduleToCSV properly escapes commas and quotes in values', () => {
    const sub = new Subject({
      courseId: 'TEST101',
      courseName: 'Advanced "Math, Logic" & Algorithms',
      teacherId: 'Dr. John, Jr.',
      section: 1,
      hours: 3,
      yearLevel: 1,
      assignedDay: 1,
      assignedTime: 0
    });

    const csvOutput = exportScheduleToCSV(1, [sub]);
    expect(csvOutput).toContain('"Advanced ""Math, Logic"" & Algorithms"');
    expect(csvOutput).toContain('"Dr. John, Jr."');
  });

  test('saveScheduleState serializes BigInt bitmasks to strings and writes JSON file', () => {
    // 1. Solve a real schedule
    const teachers = parseTeachersCSV('data/sample_teachers_input_database.csv');
    preBlockTeacherUnavailability(teachers);

    const subjectsList = parseSubjectsCSV('data/sample_subjects_input_database.csv');
    const remaining = prepareSubjects(subjectsList);
    solveSchedule(remaining);

    // 2. Save schedule state
    const result = saveScheduleState(testJsonPath, subjectsList);
    expect(result.success).toBe(true);
    expect(result.savedCount).toBe(25);
    expect(fs.existsSync(testJsonPath)).toBe(true);

    // 3. Inspect saved JSON content
    const raw = fs.readFileSync(testJsonPath, 'utf-8');
    const parsed = JSON.parse(raw);

    expect(parsed.totalSubjects).toBe(25);
    expect(parsed.subjects).toHaveLength(25);
    expect(parsed.bitmasks).toBeDefined();

    // Verify BigInts were serialized to strings
    for (const [tId, maskStr] of Object.entries(parsed.bitmasks.teacherTimetable)) {
      expect(typeof maskStr).toBe('string');
      expect(() => BigInt(maskStr)).not.toThrow();
    }
    for (const maskStr of parsed.bitmasks.yearTimetable) {
      expect(typeof maskStr).toBe('string');
      expect(() => BigInt(maskStr)).not.toThrow();
    }
  });

  test('loadScheduleState restores BigInt bitmasks, Subject objects, BST and Secondary Index', () => {
    // Ensure test JSON file exists
    if (!fs.existsSync(testJsonPath)) {
      const teachers = parseTeachersCSV('data/sample_teachers_input_database.csv');
      preBlockTeacherUnavailability(teachers);
      const subjectsList = parseSubjectsCSV('data/sample_subjects_input_database.csv');
      const remaining = prepareSubjects(subjectsList);
      solveSchedule(remaining);
      saveScheduleState(testJsonPath, subjectsList);
    }

    // Reset current memory to ensure we are truly testing state restoration
    resetTimetables();
    expect(Object.keys(teacherTimetable)).toHaveLength(0);

    // Load from JSON
    const loaded = loadScheduleState(testJsonPath);
    expect(loaded.success).toBe(true);
    expect(loaded.subjects).toHaveLength(25);

    // Verify BigInt bitmasks were deserialized back to BigInt
    expect(typeof teacherTimetable['T_Wichai']).toBe('bigint');
    expect(typeof teacherTimetable['T_Sompong']).toBe('bigint');
    expect(typeof yearTimetable[2]).toBe('bigint');
    expect(yearTimetable[2]).not.toBe(0n);

    // Verify reconstructed BST
    expect(loaded.bst).toBeInstanceOf(BST);
    expect(loaded.bst.size).toBe(25);

    // Verify O(log n) BST search on restored BST
    const ene230 = loaded.bst.search('ENE230');
    expect(ene230).not.toBeNull();
    expect(ene230.subjects).toHaveLength(2); // 2 sections
    expect(ene230.data.assignedDay).not.toBeNull();
    expect(ene230.data.assignedTime).not.toBeNull();

    // Verify Secondary Index scheduleByYear
    const year2 = loaded.bst.getScheduleByYear(2);
    expect(year2).toHaveLength(6); // ENE210(2) + ENE220(1) + ENE230(2) + ENE206(1)
  });

  test('GET /api/export/csv/:year triggers downloadable CSV response with attachment header', async () => {
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');

    const res = await request('GET', '/api/export/csv/2');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('timetable_year_2.csv');
    expect(res.text).toContain('CourseID,CourseName,TeacherID,Section');
    expect(res.text).toContain('ENE210');
    expect(res.text).toContain('ENE220');
  });

  test('GET /api/export/csv/all exports all years combined', async () => {
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');

    const res = await request('GET', '/api/export/csv/all');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('timetable_all_years.csv');
    expect(res.text).toContain('GEN101'); // Year 1
    expect(res.text).toContain('ENE210'); // Year 2
    expect(res.text).toContain('ENE310'); // Year 3
    expect(res.text).toContain('ENE490'); // Year 4
  });

  test('POST /api/schedule/save and POST /api/schedule/load REST endpoints work seamlessly', async () => {
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');

    const saveRes = await request('POST', '/api/schedule/save', { filePath: testJsonPath });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);
    expect(saveRes.body.savedCount).toBe(25);

    // Reset timetables
    resetTimetables();

    const loadRes = await request('POST', '/api/schedule/load', { filePath: testJsonPath });
    expect(loadRes.status).toBe(200);
    expect(loadRes.body.success).toBe(true);
    expect(loadRes.body.totalSubjects).toBe(25);

    // Verify year 2 is restored
    const yearRes = await request('GET', '/api/schedule/year/2');
    expect(yearRes.status).toBe(200);
    expect(yearRes.body.subjects).toHaveLength(6);
  });

  test('GET /api/export/csv/teacher/:teacherId downloads CSV filtered by specific teacher', async () => {
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');

    const res = await request('GET', '/api/export/csv/teacher/T_Wichai');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('timetable_teacher_T_Wichai.csv');
    expect(res.text).toContain('ENE210');
    expect(res.text).toContain('ENE310');
    expect(res.text).not.toContain('GEN101');
  });

  test('GET /api/workspace/export and POST /api/workspace/load restore subjects, locks, BigInt bitmasks, and BST indexes', async () => {
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');

    const exportRes = await request('GET', '/api/workspace/export?download=1');
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-disposition']).toContain('workspace.json');
    expect(exportRes.body.totalSubjects).toBe(25);
    expect(Array.isArray(exportRes.body.subjects)).toBe(true);
    expect(exportRes.body.locks).toBeDefined();
    expect(exportRes.body.bitmasks).toBeDefined();

    // Load a custom workspace state and ensure bitmasks + BST indexes rebuild accurately
    resetTimetables();
    const customWorkspace = {
      version: '2.0',
      subjects: [
        {
          courseId: 'WS101',
          courseName: 'Workspace Systems',
          teacherId: 'T_WsAlpha',
          coTeachers: ['T_WsCo'],
          section: 1,
          hours: 3,
          yearLevel: 1,
          courseType: 'Department',
          isLocked: false,
          assignedDay: 2,
          assignedTime: 4,
          isJointSession: false
        },
        {
          courseId: 'WS102',
          courseName: 'Workspace Algorithms',
          teacherId: 'T_WsBeta',
          section: 1,
          hours: 2,
          yearLevel: 1,
          courseType: 'Compulsory',
          isLocked: true,
          reqDay: 0,
          reqStartTime: 0,
          assignedDay: 0,
          assignedTime: 0
        }
      ],
      locks: {
        subjectLocks: [
          { courseId: 'WS102', section: 1, day: 0, startTime: 0, hours: 2, yearLevel: 1, teacherId: 'T_WsBeta' }
        ],
        teacherBlocks: [
          { teacherId: 'T_WsBeta', day: 4, startTime: 0, hours: 4 }
        ]
      }
    };

    const loadRes = await request('POST', '/api/workspace/load', customWorkspace);
    expect(loadRes.status).toBe(200);
    expect(loadRes.body.success).toBe(true);
    expect(loadRes.body.totalSubjects).toBe(2);
    expect(loadRes.body.scheduledCount).toBe(2);

    // Verify BST and Secondary Indexes rebuilt
    const year1Res = await request('GET', '/api/schedule/year/1');
    expect(year1Res.status).toBe(200);
    expect(year1Res.body.subjects.map((s) => s.courseId)).toEqual(['WS101', 'WS102']);

    const coTeacherRes = await request('GET', '/api/schedule/teacher/T_WsCo');
    expect(coTeacherRes.status).toBe(200);
    expect(coTeacherRes.body.subjects).toHaveLength(1);
    expect(coTeacherRes.body.subjects[0].courseId).toBe('WS101');

    // Verify BigInt bitmasks rebuilt: moving WS101 to Year 1's WS102 slot (Day 0, Slot 0) must collide!
    const collideRes = await request('POST', '/api/schedule/move', {
      courseId: 'WS101',
      section: 1,
      newDay: 0,
      newStartTime: 0
    });
    expect(collideRes.status).toBe(409);
    expect(collideRes.body.error).toBe('Year Collision');
  });

  test('POST /api/upload accepts CSVs (multipart & JSON) and dynamically reloads scheduler state without server restart', async () => {
    const tmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartschedule-upload-test-'));
    const prevUserDataPath = process.env.USER_DATA_PATH;
    process.env.USER_DATA_PATH = tmpUploadDir;

    try {
      // 1. Reject invalid upload
      const badRes = await request('POST', '/api/upload', { subjectsCsv: 'BadHeader\n1' });
      expect(badRes.status).toBe(400);
      expect(badRes.body.success).toBe(false);

      // 2. Multipart upload with both subjects.csv and teachers.csv
      const subjectsCsv = [
        'CourseID,CourseName,TeacherID,Hours,Sections,YearLevel,CourseType,LockDay,LockStartTime,IsJointSession,CoTeachers',
        'DYN101,Dynamic Systems,T_Dyn,3,1,1,Department,-1,-1,false,'
      ].join('\n');

      const teachersCsv = [
        'TeacherID,TeacherName,UnavailableDay,UnavailableStartTime,UnavailableHours',
        'T_Dyn,Dr. Dynamic,0,0,16'
      ].join('\n');

      const boundary = '----TestBoundary12345';
      const multipartPayload = Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="subjects"; filename="subjects.csv"\r\n` +
        `Content-Type: text/csv\r\n\r\n` +
        `${subjectsCsv}\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="teachers"; filename="teachers.csv"\r\n` +
        `Content-Type: text/csv\r\n\r\n` +
        `${teachersCsv}\r\n` +
        `--${boundary}--\r\n`,
        'utf-8'
      );

      const uploadRes = await request('POST', '/api/upload', multipartPayload, {
        'content-type': `multipart/form-data; boundary=${boundary}`
      });

      expect(uploadRes.status).toBe(200);
      expect(uploadRes.body.success).toBe(true);
      expect(uploadRes.body.uploadedSubjects).toBe(true);
      expect(uploadRes.body.uploadedTeachers).toBe(true);
      expect(uploadRes.body.totalSubjects).toBe(1);

      // Immediately query schedule without server restart: DYN101 must be scheduled and avoid Day 0 (blocked for T_Dyn)
      const year1Res = await request('GET', '/api/schedule/year/1');
      expect(year1Res.status).toBe(200);
      expect(year1Res.body.subjects).toHaveLength(1);
      expect(year1Res.body.subjects[0].courseId).toBe('DYN101');
      expect(year1Res.body.subjects[0].assignedDay).not.toBe(0);
    } finally {
      if (prevUserDataPath === undefined) {
        delete process.env.USER_DATA_PATH;
      } else {
        process.env.USER_DATA_PATH = prevUserDataPath;
      }
      fs.rmSync(tmpUploadDir, { recursive: true, force: true });
      await request('POST', '/api/preassign/clear');
      executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');
    }
  });
});
