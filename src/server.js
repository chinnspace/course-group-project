import express from 'express';
import path from 'path';
import url from 'url';
import { fileURLToPath } from 'url';
import { BST } from './models/BST.js';
import { parseSubjectsCSV, parseTeachersCSV } from './core/csvParser.js';
import { resetTimetables, preBlockTeacherUnavailability } from './core/bitmaskHelper.js';
import { prepareSubjects, solveSchedule, validateMove } from './core/scheduler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Global state tracking active schedule and BST index
let activeBST = null;
let activeSubjectsList = null;

/**
 * Executes the complete scheduling pipeline:
 * 1. Resets bitmasks
 * 2. Parses teachers CSV and pre-blocks teacher unavailabilities
 * 3. Parses subjects CSV into Singly Linked List
 * 4. Pre-assigns locked subjects and sorts remaining by MRV
 * 5. Solves with recursive backtracking
 * 6. Indexes all subjects into BST and Secondary Index
 *
 * @returns {boolean} Success status
 */
export function executeAutoSchedule(
  subjectsCsvPath = 'data/sample_subjects_input_database.csv',
  teachersCsvPath = 'data/sample_teachers_input_database.csv'
) {
  resetTimetables();

  const teachers = parseTeachersCSV(teachersCsvPath);
  preBlockTeacherUnavailability(teachers);

  activeSubjectsList = parseSubjectsCSV(subjectsCsvPath);
  const remaining = prepareSubjects(activeSubjectsList);

  const solved = solveSchedule(remaining);
  if (!solved) {
    return false;
  }

  activeBST = new BST();
  for (const subject of activeSubjectsList) {
    activeBST.insert(subject);
  }

  return true;
}

// Initial auto-schedule on startup
try {
  executeAutoSchedule();
} catch (err) {
  console.warn('Initial auto-schedule deferred:', err.message);
}

/**
 * POST /api/schedule/auto
 * Runs CSV parsing, teacher pre-blocking, MRV sorting, Backtracking, and BST indexing.
 */
app.post('/api/schedule/auto', (req, res) => {
  try {
    const success = executeAutoSchedule();
    if (!success) {
      return res.status(409).json({
        success: false,
        error: 'Unable to find a collision-free timetable schedule.'
      });
    }

    return res.json({
      success: true,
      message: 'Automated timetable scheduling completed successfully.',
      totalSubjects: activeSubjectsList ? activeSubjectsList.size : 0
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/schedule/year/:year
 * Returns the scheduled subjects for a specific year level (1–4) from scheduleByYear.
 */
app.get('/api/schedule/year/:year', (req, res) => {
  try {
    const year = parseInt(req.params.year, 10);
    if (Number.isNaN(year) || year < 1 || year > 4) {
      return res.status(400).json({
        success: false,
        error: 'Invalid year level. Please provide a year between 1 and 4.'
      });
    }

    if (!activeBST) {
      executeAutoSchedule();
    }

    const subjects = activeBST ? activeBST.getScheduleByYear(year) : [];

    return res.json({
      success: true,
      year,
      count: subjects.length,
      subjects: subjects.map((s) => ({
        courseId: s.courseId,
        courseName: s.courseName,
        teacherId: s.teacherId,
        section: s.section,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: s.isLocked,
        reqRoom: s.reqRoom,
        assignedDay: s.assignedDay,
        assignedTime: s.assignedTime
      }))
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/schedule/move
 * Receives { courseId, section, newDay, newStartTime, newRoom },
 * looks up the subject, calls validateMove(), and returns success or the collision error.
 */
app.post('/api/schedule/move', (req, res) => {
  try {
    const { courseId, section = 1, newDay, newStartTime, newRoom } = req.body;

    if (!courseId || newDay === undefined || newStartTime === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: courseId, newDay, and newStartTime are required.'
      });
    }

    if (!activeBST) {
      executeAutoSchedule();
    }

    const node = activeBST ? activeBST.search(courseId) : null;
    if (!node) {
      return res.status(404).json({
        success: false,
        error: `Course '${courseId}' not found in timetable index.`
      });
    }

    const targetSection = Number(section);
    const subject = node.subjects.find((s) => s.section === targetSection) || node.data;

    if (!subject) {
      return res.status(404).json({
        success: false,
        error: `Section ${targetSection} of course '${courseId}' not found.`
      });
    }

    // Attempt the drag-and-drop validation move
    const moveResult = validateMove(
      subject,
      parseInt(newDay, 10),
      parseInt(newStartTime, 10),
      newRoom
    );

    if (!moveResult.success) {
      return res.status(409).json({
        success: false,
        valid: false,
        error: moveResult.error,
        message: `Move rejected: ${moveResult.error}`
      });
    }

    return res.json({
      success: true,
      valid: true,
      error: null,
      message: 'Course moved successfully.',
      subject: {
        courseId: subject.courseId,
        courseName: subject.courseName,
        teacherId: subject.teacherId,
        section: subject.section,
        hours: subject.hours,
        yearLevel: subject.yearLevel,
        courseType: subject.courseType,
        isLocked: subject.isLocked,
        reqRoom: subject.reqRoom,
        assignedDay: subject.assignedDay,
        assignedTime: subject.assignedTime
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/search/:courseId
 * Searches a subject using the BST in O(log n) time.
 */
app.get('/api/search/:courseId', (req, res) => {
  try {
    const { courseId } = req.params;

    if (!activeBST) {
      executeAutoSchedule();
    }

    const node = activeBST ? activeBST.search(courseId) : null;

    if (!node) {
      return res.json({
        success: true,
        found: false,
        message: `Subject with Course ID '${courseId}' was not found in the timetable.`
      });
    }

    return res.json({
      success: true,
      found: true,
      courseId: node.key,
      courseName: node.data ? node.data.courseName : '',
      sectionsCount: node.subjects.length,
      sections: node.subjects.map((s) => ({
        section: s.section,
        teacherId: s.teacherId,
        hours: s.hours,
        yearLevel: s.yearLevel,
        courseType: s.courseType,
        isLocked: s.isLocked,
        reqRoom: s.reqRoom,
        assignedDay: s.assignedDay,
        assignedTime: s.assignedTime
      }))
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Start listening if run directly from node
if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  app.listen(PORT, () => {
    console.log(`\n============================================================`);
    console.log(`🌐 SmartSchedule Web Server running at: http://localhost:${PORT}`);
    console.log(`📅 Frontend UI: http://localhost:${PORT}/index.html`);
    console.log(`============================================================\n`);
  });
}

export default app;
export { app };
