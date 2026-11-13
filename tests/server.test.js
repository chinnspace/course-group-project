import { app, executeAutoSchedule } from '../src/server.js';
import http from 'http';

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

describe('Phase 7: Web Server and REST API Endpoints', () => {
  beforeEach(() => {
    executeAutoSchedule();
  });

  test('POST /api/schedule/auto executes scheduling pipeline and returns success', async () => {
    const res = await request('POST', '/api/schedule/auto');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.totalSubjects).toBe(11);
  });

  test('GET /api/schedule/year/:year returns scheduled subjects for the requested year', async () => {
    const res = await request('GET', '/api/schedule/year/2');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.year).toBe(2);
    expect(Array.isArray(res.body.subjects)).toBe(true);
    expect(res.body.subjects.length).toBe(5); // ENE210(2) + ENE220(1) + ENE230(2)

    const courseIds = res.body.subjects.map((s) => s.courseId);
    expect(courseIds).toContain('ENE210');
    expect(courseIds).toContain('ENE220');
    expect(courseIds).toContain('ENE230');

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
    // Move ENE210 sec 1 to Day 3 at slot 0 (which is completely free)
    const res = await request('POST', '/api/schedule/move', {
      courseId: 'ENE210',
      section: 1,
      newDay: 3,
      newStartTime: 0
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.valid).toBe(true);
    expect(res.body.subject.assignedDay).toBe(3);
    expect(res.body.subject.assignedTime).toBe(0);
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
});
