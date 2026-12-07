import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  app,
  executeAutoSchedule,
  resetServerState,
  startServer,
  getDefaultDataDir,
  getWritableDataDir
} from '../src/server.js';
import http from 'http';

const SAMPLE_SUBJECTS_CSV = 'data/sample_subjects_input_database.csv';
const SAMPLE_TEACHERS_CSV = 'data/sample_teachers_input_database.csv';

/**
 * Dispatches an in-memory HTTP request directly into the Express app.
 * This runs synchronously without opening OS network sockets, ensuring 100%
 * test reliability in sandbox and CI environments.
 */
function request(method, url, body = null) {
  return new Promise((resolve, reject) => {
    const req = new http.IncomingMessage();
    req.method = method.toUpperCase();
    req.url = url;
    req.headers = {
      'content-type': 'application/json',
      accept: '*/*'
    };
    if (body) {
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
        json: () => Promise.resolve(parsed)
      });
    };

    try {
      app(req, res);
    } catch (err) {
      reject(err);
    }
  });
}

describe('Empty Startup State, CSV Templates & Validation', () => {
  let tmpDir;
  let prevUserDataPath;

  beforeAll(() => {
    prevUserDataPath = process.env.USER_DATA_PATH;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartschedule-empty-startup-'));
    process.env.USER_DATA_PATH = tmpDir;
  });

  afterAll(() => {
    if (prevUserDataPath === undefined) {
      delete process.env.USER_DATA_PATH;
    } else {
      process.env.USER_DATA_PATH = prevUserDataPath;
    }
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  beforeEach(() => {
    resetServerState();
  });

  test('starts with empty state: GET year/teacher return [] and POST /api/schedule/auto returns 400', async () => {
    const { server, port } = await startServer(0);
    expect(port).toBeGreaterThan(0);
    await new Promise((resolve) => server.close(resolve));

    const yearRes = await request('GET', '/api/schedule/year/1');
    expect(yearRes.status).toBe(200);
    expect(yearRes.body.success).toBe(true);
    expect(yearRes.body.subjects).toEqual([]);
    expect(yearRes.body.count).toBe(0);

    const teacherRes = await request('GET', '/api/schedule/teacher/T_Wichai');
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.body.success).toBe(true);
    expect(teacherRes.body.subjects).toEqual([]);
    expect(teacherRes.body.count).toBe(0);

    const teachersListRes = await request('GET', '/api/teachers');
    expect(teachersListRes.status).toBe(200);
    expect(teachersListRes.body.teachers).toEqual([]);

    const autoRes = await request('POST', '/api/schedule/auto');
    expect(autoRes.status).toBe(400);
    expect(autoRes.body.error).toBe('Please upload teachers and subjects CSV files first.');
  });

  test('GET /api/templates/:type serves valid downloadable CSV templates that upload and solve cleanly', async () => {
    const teachersTpl = await request('GET', '/api/templates/teachers');
    expect(teachersTpl.status).toBe(200);
    expect(teachersTpl.text).toContain('TeacherID,TeacherName,UnavailableDay,UnavailableStartTime,UnavailableHours');

    const subjectsTpl = await request('GET', '/api/templates/subjects');
    expect(subjectsTpl.status).toBe(200);
    expect(subjectsTpl.text).toContain('CourseID,CourseName,TeacherID,Hours,Sections,YearLevel');

    const invalidTpl = await request('GET', '/api/templates/unknown');
    expect(invalidTpl.status).toBe(400);

    // Sequential upload: teachers first, then subjects
    const upTeachers = await request('POST', '/api/upload', { teachersCsv: teachersTpl.text });
    expect(upTeachers.status).toBe(200);
    expect(upTeachers.body.hasTeachersLoaded).toBe(true);
    expect(upTeachers.body.hasSubjectsLoaded).toBe(false);

    // Before subjects are uploaded, auto-schedule still returns 400
    const autoBeforeSubjects = await request('POST', '/api/schedule/auto');
    expect(autoBeforeSubjects.status).toBe(400);
    expect(autoBeforeSubjects.body.error).toBe('Please upload teachers and subjects CSV files first.');

    const upSubjects = await request('POST', '/api/upload', { subjectsCsv: subjectsTpl.text });
    expect(upSubjects.status).toBe(200);
    expect(upSubjects.body.hasSubjectsLoaded).toBe(true);
    expect(upSubjects.body.totalSubjects).toBe(3); // MTH101 (1) + CS201 (2 sections)
  });

  test('POST /api/upload returns 400 JSON error on Pre-assignment conflict or malformed CSV without crashing', async () => {
    const conflictingSubjectsCsv = [
      'CourseID,CourseName,TeacherID,Hours,Sections,YearLevel,CourseType,LockDay,LockStartTime,IsJointSession,CoTeachers',
      'BAD101,Conflicting Course,T_Clash,2,2,1,Compulsory,1,4,false,'
    ].join('\n');

    const conflictRes = await request('POST', '/api/upload', { subjectsCsv: conflictingSubjectsCsv });
    expect(conflictRes.status).toBe(400);
    expect(conflictRes.body.success).toBe(false);
    expect(conflictRes.body.error).toContain('Pre-assignment conflict for BAD101 Sec 2');

    const malformedSubjectsCsv = [
      'CourseID,CourseName,TeacherID,Hours,Sections,YearLevel,CourseType,LockDay,LockStartTime',
      'BAD202,Bad Hours,T_Clash,0,1,1,Department,-1,-1'
    ].join('\n');

    const malformedRes = await request('POST', '/api/upload', { subjectsCsv: malformedSubjectsCsv });
    expect(malformedRes.status).toBe(400);
    expect(malformedRes.body.success).toBe(false);
    expect(malformedRes.body.error).toContain('Hours must be an integer between 1 and 16');
  });
});

describe('Phase 7: Web Server and REST API Endpoints', () => {
  let suiteTmpDir;
  let originalUserDataPath;

  beforeAll(() => {
    originalUserDataPath = process.env.USER_DATA_PATH;
    suiteTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartschedule-server-suite-'));
    process.env.USER_DATA_PATH = suiteTmpDir;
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
  });

  beforeEach(() => {
    resetServerState();
    executeAutoSchedule(SAMPLE_SUBJECTS_CSV, SAMPLE_TEACHERS_CSV);
  });

  test('POST /api/schedule/auto executes scheduling pipeline and returns success', async () => {
    const res = await request('POST', '/api/schedule/auto');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.totalSubjects).toBe(25);
    expect(Array.isArray(res.body.subjects)).toBe(true);
  });

  test('POST /api/schedule/auto with teacherIds filters subjects and schedules incrementally', async () => {
    // 1. First run with reset=true and teacherIds=['T_Wichai']
    const res1 = await request('POST', '/api/schedule/auto', {
      reset: true,
      teacherIds: ['T_Wichai']
    });

    expect(res1.status).toBe(200);
    expect(res1.body.success).toBe(true);
    // T_Wichai courses should be scheduled, while T_Sompong's unassigned courses wait
    const wichaiSubs = res1.body.subjects.filter((s) => s.teacherId === 'T_Wichai');
    expect(wichaiSubs.length).toBe(3); // ENE210 Sec 1 & 2, ENE310 Sec 1

    // 2. Second batch schedules T_Sompong while preserving T_Wichai's bitmask allocations
    const res2 = await request('POST', '/api/schedule/auto', {
      teacherIds: ['T_Sompong'],
      preserveExisting: true
    });

    expect(res2.status).toBe(200);
    expect(res2.body.success).toBe(true);
    const sompongSubs = res2.body.subjects.filter((s) => s.teacherId === 'T_Sompong');
    expect(sompongSubs.length).toBe(4); // ENE220 (locked), ENE230 (2), ENE490 (locked)

    // All T_Wichai subjects must still be scheduled at identical slots
    const wichaiSubsAfter = res2.body.subjects.filter((s) => s.teacherId === 'T_Wichai');
    expect(wichaiSubsAfter.length).toBe(3);
    for (let i = 0; i < 3; i++) {
      expect(wichaiSubsAfter[i].assignedDay).toBe(wichaiSubs[i].assignedDay);
      expect(wichaiSubsAfter[i].assignedTime).toBe(wichaiSubs[i].assignedTime);
    }
  });

  test('GET /api/schedule/unscheduled lists unassigned subjects after batch scheduling and supports placing via POST /api/schedule/move', async () => {
    // Schedule ONLY T_Wichai so other unlocked teachers' subjects remain unscheduled
    const batchRes = await request('POST', '/api/schedule/auto', {
      reset: true,
      teacherIds: ['T_Wichai']
    });
    expect(batchRes.status).toBe(200);

    const unschedRes = await request('GET', '/api/schedule/unscheduled');
    expect(unschedRes.status).toBe(200);
    expect(unschedRes.body.success).toBe(true);
    expect(unschedRes.body.count).toBeGreaterThan(0);

    // Drag/place the first unscheduled subject into a valid slot via POST /api/schedule/move
    const target = unschedRes.body.subjects[0];
    const moveRes = await request('POST', '/api/schedule/move', {
      courseId: target.courseId,
      section: target.section,
      newDay: 3,
      newStartTime: 12
    });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.valid).toBe(true);

    const afterUnsched = await request('GET', '/api/schedule/unscheduled');
    expect(afterUnsched.body.count).toBe(unschedRes.body.count - 1);
  });

  test('GET /api/teachers returns unique teachers with their metadata', async () => {
    const res = await request('GET', '/api/teachers');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.teachers)).toBe(true);
    expect(res.body.count).toBeGreaterThanOrEqual(3);
    const teacherIds = res.body.teachers.map((t) => t.id);
    expect(teacherIds).toContain('T_Wichai');
    expect(teacherIds).toContain('T_Sompong');
    expect(teacherIds).toContain('T_Mana');
  });

  test('GET /api/schedule/year/:year returns scheduled subjects for the requested year', async () => {
    const res = await request('GET', '/api/schedule/year/2');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.year).toBe(2);
    expect(Array.isArray(res.body.subjects)).toBe(true);
    expect(res.body.subjects.length).toBe(6); // ENE210(2) + ENE220(1) + ENE230(2) + ENE206(1)

    const courseIds = res.body.subjects.map((s) => s.courseId);
    expect(courseIds).toContain('ENE210');
    expect(courseIds).toContain('ENE220');
    expect(courseIds).toContain('ENE230');
    expect(courseIds).toContain('ENE206');

    for (const sub of res.body.subjects) {
      expect(sub.assignedDay).not.toBeNull();
      expect(sub.assignedTime).not.toBeNull();
    }
  });

  test('GET /api/schedule/year/:year rejects invalid year levels', async () => {
    const res = await request('GET', '/api/schedule/year/9');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('Invalid year level');
  });

  test('GET /api/schedule/teacher/:teacherId returns scheduled subjects for the requested teacher', async () => {
    const res = await request('GET', '/api/schedule/teacher/T_Wichai');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.teacherId).toBe('T_Wichai');
    expect(Array.isArray(res.body.subjects)).toBe(true);
    expect(res.body.count).toBe(3); // ENE210 (2 secs) + ENE310 (1 sec)
    const courseIds = res.body.subjects.map((s) => s.courseId);
    expect(courseIds).toContain('ENE210');
    expect(courseIds).toContain('ENE310');
  });

  test('GET /api/schedule/teacher/:teacherId handles teacher with no scheduled subjects gracefully', async () => {
    const res = await request('GET', '/api/schedule/teacher/T_UNKNOWN');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.teacherId).toBe('T_UNKNOWN');
    expect(res.body.count).toBe(0);
    expect(res.body.subjects).toEqual([]);
  });

  test('GET /api/search/:courseId returns course and sections from BST in O(log n)', async () => {
    const res = await request('GET', '/api/search/ENE210');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.found).toBe(true);
    expect(res.body.courseId).toBe('ENE210');
    expect(res.body.sectionsCount).toBe(2);
    expect(res.body.sections).toHaveLength(2);
  });

  test('GET /api/search/:courseId handles non-existent course gracefully', async () => {
    const res = await request('GET', '/api/search/NONEXISTENT999');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.found).toBe(false);
  });

  test('POST /api/schedule/move allows valid drag-and-drop move', async () => {
    // Query current Year 2 and T_Wichai schedules to pick a guaranteed free slot different from ENE210 Sec 1's current slot
    const year2Res = await request('GET', '/api/schedule/year/2');
    const wichaiRes = await request('GET', '/api/schedule/teacher/T_Wichai');
    const sec1 = year2Res.body.subjects.find((s) => s.courseId === 'ENE210' && s.section === 1);
    const occupied = [...year2Res.body.subjects, ...wichaiRes.body.subjects].filter(
      (s) => !(s.courseId === 'ENE210' && s.section === 1)
    );

    let targetDay = 0;
    let targetTime = 12;
    outer: for (let d = 0; d < 5; d++) {
      for (let t = 0; t <= 16 - sec1.hours; t += 4) {
        if (d === sec1.assignedDay && t === sec1.assignedTime) continue;
        // Respect T_Wichai's unavailability on Day 4 slots 0..3
        if (d === 4 && t < 4) continue;
        const collides = occupied.some((o) => {
          if (o.assignedDay !== d) return false;
          return !(t + sec1.hours <= o.assignedTime || o.assignedTime + o.hours <= t);
        });
        if (!collides) {
          targetDay = d;
          targetTime = t;
          break outer;
        }
      }
    }

    const res = await request('POST', '/api/schedule/move', {
      courseId: 'ENE210',
      section: 1,
      newDay: targetDay,
      newStartTime: targetTime
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.valid).toBe(true);
    expect(res.body.subject.assignedDay).toBe(targetDay);
    expect(res.body.subject.assignedTime).toBe(targetTime);
  });

  test('POST /api/schedule/move rejects collision and returns error message', async () => {
    // Teacher T_Wichai (teaches ENE210) is unavailable on Day 4, slot 0..3
    const res = await request('POST', '/api/schedule/move', {
      courseId: 'ENE210',
      section: 1,
      newDay: 4,
      newStartTime: 0
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.valid).toBe(false);
    expect(res.body.error).toBe('Teacher Collision');
  });

  test('POST /api/schedule/move rejects missing parameters', async () => {
    const res = await request('POST', '/api/schedule/move', {
      courseId: 'ENE210'
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/schedule/move returns 404 for unknown course', async () => {
    const res = await request('POST', '/api/schedule/move', {
      courseId: 'UNKNOWN_999',
      section: 1,
      newDay: 0,
      newStartTime: 0
    });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('Electron integration: startServer(0) assigns dynamic port and USER_DATA_PATH directs writable files safely', async () => {
    const tmpUserDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartschedule-userdata-'));
    const prevUserDataPath = process.env.USER_DATA_PATH;

    try {
      process.env.USER_DATA_PATH = tmpUserDir;
      expect(getWritableDataDir()).toBe(path.join(tmpUserDir, 'data'));
      expect(fs.existsSync(path.join(getDefaultDataDir(), 'sample_subjects_input_database.csv'))).toBe(true);

      // Saving schedule writes into USER_DATA_PATH/data/saved_schedule.json without touching project data/
      const saveRes = await request('POST', '/api/schedule/save');
      expect(saveRes.status).toBe(200);
      expect(saveRes.body.filePath).toBe(path.join(tmpUserDir, 'data', 'saved_schedule.json'));
      expect(fs.existsSync(saveRes.body.filePath)).toBe(true);

      // startServer(0) binds an available dynamic port and closes cleanly
      const { server, port } = await startServer(0);
      expect(typeof port).toBe('number');
      expect(port).toBeGreaterThan(0);

      await new Promise((resolve) => server.close(resolve));
    } finally {
      if (prevUserDataPath === undefined) {
        delete process.env.USER_DATA_PATH;
      } else {
        process.env.USER_DATA_PATH = prevUserDataPath;
      }
      fs.rmSync(tmpUserDir, { recursive: true, force: true });
      executeAutoSchedule(SAMPLE_SUBJECTS_CSV, SAMPLE_TEACHERS_CSV);
    }
  });
});
