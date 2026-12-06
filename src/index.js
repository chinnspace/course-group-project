import url from 'url';
import { Subject } from './models/Subject.js';
import { LinkedList, Node } from './models/LinkedList.js';
import {
  BST,
  BSTNode,
  printTimetableByYear,
  printTimetableByTeacher,
  scheduleByYear,
  scheduleByTeacher,
  setActiveBST
} from './models/BST.js';
import { parseSubjectsCSV, parseTeachersCSV, parseCSVText } from './core/csvParser.js';
import {
  SLOTS_PER_DAY,
  TOTAL_DAYS,
  teacherTimetable,
  yearTimetable,
  resetTimetables,
  createSlotMask,
  getSubjectTeachers,
  preBlockTeacherUnavailability,
  preBlockConstraints,
  checkCollision,
  getCollisionDetails,
  assignSlot,
  removeSlot
} from './core/bitmaskHelper.js';
import {
  getRemainingValidSlotsCount,
  compareMRV,
  quickSort,
  prepareSubjects,
  scoreCandidateSlot,
  solveSchedule,
  validateMove,
  swapSubjects
} from './core/scheduler.js';
import {
  exportScheduleToCSV,
  saveScheduleState,
  loadScheduleState
} from './core/exportHelper.js';

export {
  Subject,
  LinkedList,
  Node,
  BST,
  BSTNode,
  printTimetableByYear,
  printTimetableByTeacher,
  scheduleByYear,
  scheduleByTeacher,
  setActiveBST,
  parseSubjectsCSV,
  parseTeachersCSV,
  parseCSVText,
  SLOTS_PER_DAY,
  TOTAL_DAYS,
  teacherTimetable,
  yearTimetable,
  resetTimetables,
  createSlotMask,
  getSubjectTeachers,
  preBlockTeacherUnavailability,
  preBlockConstraints,
  checkCollision,
  getCollisionDetails,
  assignSlot,
  removeSlot,
  getRemainingValidSlotsCount,
  compareMRV,
  quickSort,
  prepareSubjects,
  scoreCandidateSlot,
  solveSchedule,
  validateMove,
  swapSubjects,
  exportScheduleToCSV,
  saveScheduleState,
  loadScheduleState
};

/**
 * Runs the end-to-end Automated Timetable Scheduler pipeline.
 *
 * @param {string} [subjectsCsvPath='data/sample_subjects_input_database.csv']
 * @param {string} [teachersCsvPath='data/sample_teachers_input_database.csv']
 * @returns {{ bst: BST, subjectsList: LinkedList, success: boolean }}
 */
export function runSchedulerPipeline(
  subjectsCsvPath = 'data/sample_subjects_input_database.csv',
  teachersCsvPath = 'data/sample_teachers_input_database.csv'
) {
  console.log('🚀 เริ่มต้นระบบจัดตารางสอนอัตโนมัติ (SmartSchedule)...');

  // 1. Reset state
  resetTimetables();

  // 2. Parse & Pre-block Teacher Unavailabilities
  console.log(`📥 1. อ่านข้อมูลอาจารย์และเงื่อนไขเวลาว่างจาก: ${teachersCsvPath}`);
  const teachers = parseTeachersCSV(teachersCsvPath);
  preBlockTeacherUnavailability(teachers);
  console.log(`   ✓ บันทึกข้อจำกัดเวลาของอาจารย์ ${teachers.length} รายการลงใน Bitmask เรียบร้อย`);

  // 3. Parse Subjects into Singly Linked List
  console.log(`📥 2. อ่านข้อมูลรายวิชาจาก: ${subjectsCsvPath}`);
  const subjectsList = parseSubjectsCSV(subjectsCsvPath);
  console.log(`   ✓ นำเข้ารายวิชาและแตก Section ลงใน Singly Linked List ทั้งหมด ${subjectsList.size} รายการ`);

  // 4. Pre-assignment of Locked subjects & MRV Sorting
  console.log('🔒 3. ล็อควิชาบังคับ (Pre-Assignment) และจัดลำดับวิชาที่เหลือด้วย MRV Heuristics...');
  const remainingSubjects = prepareSubjects(subjectsList);
  console.log(`   ✓ ล็อควิชาบังคับเสร็จสิ้น ${remainingSubjects.lockedSubjects.length} รายการ`);
  console.log(`   ✓ รวบรวมวิชาภาค/วิชาเลือกที่ต้องจัดตารางอัตโนมัติ ${remainingSubjects.length} รายการ`);

  // 5. Backtracking Auto-Scheduling
  console.log('🤖 4. ดำเนินการจัดตารางอัตโนมัติด้วย Recursive Backtracking Algorithm...');
  const success = solveSchedule(remainingSubjects);

  if (!success) {
    console.error('❌ ไม่สามารถจัดตารางให้ลงตัวได้ตามเงื่อนไขทั้งหมด (No valid solution)');
    return { bst: null, subjectsList, success: false };
  }
  console.log('   ✓ จัดตารางรายวิชาทั้งหมดสำเร็จ ไม่มีเวลาชนกัน 100%!');

  // 6. Indexing into BST & Secondary Index
  console.log('🔍 5. สร้างดัชนี Binary Search Tree (BST) และ Secondary Index แยกตามชั้นปี...');
  const bst = new BST();
  for (const subject of subjectsList) {
    bst.insert(subject);
  }
  setActiveBST(bst);
  console.log(`   ✓ ดัชนี BST สำเร็จ (${bst.size} รายการ) รองรับการค้นหา O(log N) และดึงข้อมูลชั้นปี O(1)\n`);

  return { bst, subjectsList, success: true };
}

// Auto-run when executed directly from CLI: `node src/index.js`
if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  const result = runSchedulerPipeline();
  if (result.success && result.bst) {
    console.log('\n======================================================================');
    console.log('📋 ผลลัพธ์ตารางสอนและตารางเรียนรายชั้นปี (Timetable Output)');
    console.log('======================================================================');
    for (let year = 1; year <= 4; year++) {
      result.bst.printTimetableByYear(year);
      console.log('');
    }

    console.log('\n======================================================================');
    console.log('👨‍🏫 ผลลัพธ์ตารางสอนรายอาจารย์ผู้สอน (Teacher Timetable Output)');
    console.log('======================================================================');
    for (const teacherId of Object.keys(result.bst.scheduleByTeacher).sort()) {
      result.bst.printTimetableByTeacher(teacherId);
      console.log('');
    }
  }
}
