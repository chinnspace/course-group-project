import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { app, executeAutoSchedule } from '../src/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Dispatches an in-memory HTTP request directly into the Express app.
 */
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
        text: outputData
      });
    };

    try {
      app(req, res);
    } catch (err) {
      reject(err);
    }
  });
}

describe('Phase 9: Advanced UI Controls - File Upload & Pre-Assignment Endpoints', () => {
  const customSubjectsPath = path.join(__dirname, '../data/subjects.csv');
  const customTeachersPath = path.join(__dirname, '../data/teachers.csv');

  beforeEach(async () => {
    // Clean up temporary uploaded files so each test has fresh state
    if (fs.existsSync(customSubjectsPath)) {
      try { fs.unlinkSync(customSubjectsPath); } catch {}
    }
    if (fs.existsSync(customTeachersPath)) {
      try { fs.unlinkSync(customTeachersPath); } catch {}
    }
    await request('POST', '/api/preassign/clear');
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');
  });

  afterEach(() => {
    if (fs.existsSync(customSubjectsPath)) {
      try { fs.unlinkSync(customSubjectsPath); } catch {}
    }
    if (fs.existsSync(customTeachersPath)) {
      try { fs.unlinkSync(customTeachersPath); } catch {}
    }
  });

  afterAll(() => {
    if (fs.existsSync(customSubjectsPath)) {
      try { fs.unlinkSync(customSubjectsPath); } catch {}
    }
    if (fs.existsSync(customTeachersPath)) {
      try { fs.unlinkSync(customTeachersPath); } catch {}
    }
  });

  test('POST /api/upload/subjects saves valid CSV and rejects invalid format', async () => {
    // 1. Invalid payload: Missing CourseID header
    const invalidRes = await request('POST', '/api/upload/subjects', 'Invalid,Header,Only\n1,2,3', {
      'content-type': 'text/csv'
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.success).toBe(false);

    // 2. Valid payload via text/csv
    const validCSV = `CourseID,CourseName,TeacherID,Hours,Sections,YearLevel,CourseType,LockDay,LockStartTime
ENE999,Capstone Design,T_Chao,3,1,4,Department,-1,-1`;

    const validRes = await request('POST', '/api/upload/subjects', validCSV, {
      'content-type': 'text/csv'
    });
    expect(validRes.status).toBe(200);
    expect(validRes.body.success).toBe(true);
    expect(fs.existsSync(customSubjectsPath)).toBe(true);
  });

  test('POST /api/upload/teachers saves valid CSV and updates teacher database', async () => {
    const validTeachersCSV = `TeacherID,TeacherName,UnavailableDay,UnavailableStartTime,UnavailableHours
T_Chao,Dr. Chao,0,0,4`;

    const res = await request('POST', '/api/upload/teachers', { content: validTeachersCSV });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(fs.existsSync(customTeachersPath)).toBe(true);
  });

  test('POST /api/preassign/lock pre-assigns a compulsory subject and detects conflict', async () => {
    // Clear and schedule first
    executeAutoSchedule('data/sample_subjects_input_database.csv', 'data/sample_teachers_input_database.csv');

    // Pre-assign ENE230 Section 1 to Day 0 (Monday) at Slot 0
    const lockRes = await request('POST', '/api/preassign/lock', {
      type: 'subject',
      courseId: 'ENE230',
      section: 1,
      day: 0,
      startTime: 0,
      hours: 3,
      yearLevel: 2,
      teacherId: 'T_Mana'
    });

    expect(lockRes.status).toBe(200);
    expect(lockRes.body.success).toBe(true);
    expect(lockRes.body.constraint.courseId).toBe('ENE230');

    // Attempt to pre-assign another course in Year 2 to the EXACT same slot -> Conflict
    const conflictRes = await request('POST', '/api/preassign/lock', {
      type: 'subject',
      courseId: 'ENE210',
      section: 1,
      day: 0,
      startTime: 0,
      hours: 3,
      yearLevel: 2,
      teacherId: 'T_Wichai'
    });

    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.success).toBe(false);
  });

  test('POST /api/preassign/lock registers teacher unavailability block', async () => {
    const teacherBlockRes = await request('POST', '/api/preassign/lock', {
      type: 'teacher',
      teacherId: 'T_Somchai',
      day: 3,
      startTime: 4,
      hours: 4
    });

    expect(teacherBlockRes.status).toBe(200);
    expect(teacherBlockRes.body.success).toBe(true);
    expect(teacherBlockRes.body.constraint.teacherId).toBe('T_Somchai');
    expect(teacherBlockRes.body.constraint.day).toBe(3);
    expect(teacherBlockRes.body.constraint.startTime).toBe(4);
  });

  test('GET /api/preassign/locks and POST /api/preassign/clear manage constraint list', async () => {
    // Add a lock
    await request('POST', '/api/preassign/lock', {
      type: 'teacher',
      teacherId: 'T_Test',
      day: 1,
      startTime: 8,
      hours: 2
    });

    const getRes = await request('GET', '/api/preassign/locks');
    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);
    expect(getRes.body.teacherBlocks.length).toBeGreaterThan(0);

    const clearRes = await request('POST', '/api/preassign/clear');
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.success).toBe(true);

    const checkRes = await request('GET', '/api/preassign/locks');
    expect(checkRes.body.subjectLocks.length).toBe(0);
    expect(checkRes.body.teacherBlocks.length).toBe(0);
  });

  test('Pre-assigned subject is strictly preserved during executeAutoSchedule', async () => {
    await request('POST', '/api/preassign/clear');

    // Pre-assign ENE220 (Year 2) to Day 4 (Friday) Slot 0
    await request('POST', '/api/preassign/lock', {
      type: 'subject',
      courseId: 'ENE220',
      section: 1,
      day: 4,
      startTime: 0,
      hours: 3,
      yearLevel: 2,
      teacherId: 'T_Somchai'
    });

    // Run auto-schedule
    const scheduleRes = await request('POST', '/api/schedule/auto');
    expect(scheduleRes.status).toBe(200);

    // Check Year 2 schedule
    const year2Res = await request('GET', '/api/schedule/year/2');
    expect(year2Res.status).toBe(200);
    const ene220 = year2Res.body.subjects.find((s) => s.courseId === 'ENE220');

    expect(ene220).toBeDefined();
    expect(ene220.assignedDay).toBe(4);
    expect(ene220.assignedTime).toBe(0);
    expect(ene220.isLocked).toBe(true);
  });
});
