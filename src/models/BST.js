/**
 * Represents a Node in the Binary Search Tree.
 */
export class BSTNode {
  /**
   * @param {string} key - The search key (courseId).
   * @param {import('./Subject.js').Subject} subject - The subject data payload.
   */
  constructor(key, subject) {
    this.key = key;
    this.data = subject;
    // Store all sections if multiple sections share the same courseId
    this.subjects = subject ? [subject] : [];
    this.left = null;
    this.right = null;
  }

  /**
   * Alias for courseId.
   */
  get courseId() {
    return this.key;
  }

  /**
   * Alias for the primary subject data payload.
   */
  get subject() {
    return this.data;
  }
}

/**
 * Binary Search Tree for indexing and searching subjects by courseId in O(log n),
 * equipped with two Secondary Indexes:
 * - `scheduleByYear`: Array indexed by yearLevel for O(1) year-level timetable lookups.
 * - `scheduleByTeacher`: Hash map indexed by teacherId for O(1) teacher timetable lookups.
 */
export class BST {
  constructor() {
    this.root = null;
    this.size = 0;
    // Secondary Index 1: scheduleByYear[yearLevel] stores arrays of Subject references for O(1) access
    this.scheduleByYear = new Array(5).fill(null).map(() => []);
    // Secondary Index 2: scheduleByTeacher[teacherId] stores arrays of Subject references for O(1) access
    this.scheduleByTeacher = {};
  }

  /**
   * Inserts a Subject into the BST keyed by courseId, and updates both secondary indexes.
   *
   * @param {import('./Subject.js').Subject} subject
   * @returns {BST} this instance for chaining
   */
  insert(subject) {
    if (!subject || !subject.courseId) return this;

    const key = subject.courseId;
    this.root = this._insertNode(this.root, key, subject);
    this.size++;

    // Update Secondary Index 1 (scheduleByYear) in O(1) time
    const year = subject.yearLevel;
    if (year !== undefined && year !== null && year >= 0 && year < this.scheduleByYear.length) {
      this.scheduleByYear[year].push(subject);
    }

    // Update Secondary Index 2 (scheduleByTeacher) in O(1) time for primary & coTeachers
    const seenTeachers = new Set();
    const teachersToIndex = [
      subject.teacherId,
      ...(Array.isArray(subject.coTeachers) ? subject.coTeachers : [])
    ];
    for (const rawTeacher of teachersToIndex) {
      const teacherId = rawTeacher ? String(rawTeacher).trim() : '';
      if (teacherId) {
        const lower = teacherId.toLowerCase();
        if (!seenTeachers.has(lower)) {
          seenTeachers.add(lower);
          if (!this.scheduleByTeacher[teacherId]) {
            this.scheduleByTeacher[teacherId] = [];
          }
          this.scheduleByTeacher[teacherId].push(subject);
        }
      }
    }

    return this;
  }

  /**
   * Internal recursive helper for BST insertion.
   *
   * @private
   * @param {BSTNode|null} node
   * @param {string} key
   * @param {import('./Subject.js').Subject} subject
   * @returns {BSTNode}
   */
  _insertNode(node, key, subject) {
    if (!node) {
      return new BSTNode(key, subject);
    }

    const cmp = key.localeCompare(node.key);

    if (cmp < 0) {
      node.left = this._insertNode(node.left, key, subject);
    } else if (cmp > 0) {
      node.right = this._insertNode(node.right, key, subject);
    } else {
      // Duplicate courseId (e.g. multiple sections of the same course)
      node.subjects.push(subject);
    }

    return node;
  }

  /**
   * Inserts all subjects from an iterable or array into the BST.
   *
   * @param {Iterable<import('./Subject.js').Subject>} subjects
   * @returns {BST}
   */
  insertAll(subjects) {
    if (subjects && typeof subjects[Symbol.iterator] === 'function') {
      for (const subject of subjects) {
        this.insert(subject);
      }
    }
    return this;
  }

  /**
   * Searches for a node by courseId in O(log n) time.
   *
   * @param {string} courseId
   * @returns {BSTNode|null} Matching node or null if not found
   */
  search(courseId) {
    if (!courseId) return null;
    return this._searchNode(this.root, courseId);
  }

  /**
   * Alias for search.
   *
   * @param {string} courseId
   * @returns {BSTNode|null}
   */
  find(courseId) {
    return this.search(courseId);
  }

  /**
   * Internal recursive helper for BST search.
   *
   * @private
   * @param {BSTNode|null} node
   * @param {string} key
   * @returns {BSTNode|null}
   */
  _searchNode(node, key) {
    if (!node) return null;

    const cmp = key.localeCompare(node.key);

    if (cmp < 0) {
      return this._searchNode(node.left, key);
    }
    if (cmp > 0) {
      return this._searchNode(node.right, key);
    }
    return node;
  }

  /**
   * In-order traversal yielding subjects sorted alphabetically by courseId.
   *
   * @param {Function} [callback] - Optional callback(node)
   * @returns {BSTNode[]} Array of nodes in ascending courseId order
   */
  inOrderTraversal(callback) {
    const result = [];
    const traverse = (node) => {
      if (!node) return;
      traverse(node.left);
      result.push(node);
      if (typeof callback === 'function') {
        callback(node);
      }
      traverse(node.right);
    };
    traverse(this.root);
    return result;
  }

  /**
   * Retrieves all scheduled subjects for a given year level in O(1) time using the secondary index.
   *
   * @param {number} yearLevel
   * @returns {import('./Subject.js').Subject[]}
   */
  getScheduleByYear(yearLevel) {
    if (yearLevel >= 0 && yearLevel < this.scheduleByYear.length) {
      return this.scheduleByYear[yearLevel];
    }
    return [];
  }

  /**
   * Retrieves all scheduled subjects for a given teacher in O(1) time using the secondary index.
   *
   * @param {string} teacherId
   * @returns {import('./Subject.js').Subject[]}
   */
  getScheduleByTeacher(teacherId) {
    if (!teacherId) return [];
    return this.scheduleByTeacher[teacherId] || [];
  }

  /**
   * Formats and prints the timetable for a given year level to the console.
   *
   * @param {number} year - The student year level (1-4)
   * @returns {string} The formatted timetable string
   */
  printTimetableByYear(year) {
    return printTimetableByYear(year, this);
  }

  /**
   * Formats and prints the timetable for a given teacher to the console.
   *
   * @param {string} teacherId - The teacher ID (e.g. 'T_Wichai')
   * @returns {string} The formatted timetable string
   */
  printTimetableByTeacher(teacherId) {
    return printTimetableByTeacher(teacherId, this);
  }
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

// Module-level secondary index references for direct access
export let scheduleByYear = new Array(5).fill(null).map(() => []);
export let scheduleByTeacher = {};

// Global reference tracker for convenience
let globalLastBST = null;

/**
 * Sets the default active BST instance for standalone function calls.
 * @param {BST} bst
 */
export function setActiveBST(bst) {
  globalLastBST = bst;
  if (bst) {
    scheduleByYear = bst.scheduleByYear;
    scheduleByTeacher = bst.scheduleByTeacher;
  }
}

/**
 * Standalone function to fetch data from `scheduleByYear` and print a formatted schedule to the console.
 *
 * @param {number} year - Student year level (1-4)
 * @param {Array<Array<import('./Subject.js').Subject>>|BST} [scheduleDataSource] - Array of subjects by year, or BST instance
 * @returns {string} Formatted timetable output
 */
export function printTimetableByYear(year, scheduleDataSource) {
  let subjects = [];

  if (scheduleDataSource instanceof BST) {
    subjects = scheduleDataSource.getScheduleByYear(year);
  } else if (Array.isArray(scheduleDataSource)) {
    subjects = scheduleDataSource[year] || [];
  } else if (globalLastBST) {
    subjects = globalLastBST.getScheduleByYear(year);
  } else if (scheduleByYear && Array.isArray(scheduleByYear)) {
    subjects = scheduleByYear[year] || [];
  }

  // Sort subjects by assigned day and assigned time
  const sorted = [...subjects].sort((a, b) => {
    const dayDiff = (a.assignedDay ?? 0) - (b.assignedDay ?? 0);
    if (dayDiff !== 0) return dayDiff;
    return (a.assignedTime ?? 0) - (b.assignedTime ?? 0);
  });

  const lines = [];
  lines.push(`======================================================================`);
  lines.push(`📅 Timetable Schedule for Year Level: ${year}`);
  lines.push(`======================================================================`);

  if (sorted.length === 0) {
    lines.push(`No subjects scheduled for Year ${year}.`);
  } else {
    // Group by assigned day
    const byDay = {};
    for (const sub of sorted) {
      const d = sub.assignedDay ?? -1;
      if (!byDay[d]) byDay[d] = [];
      byDay[d].push(sub);
    }

    for (const dayStr of Object.keys(byDay)) {
      const day = Number(dayStr);
      const dayName = day >= 0 && day < DAY_NAMES.length ? DAY_NAMES[day] : `Day ${day}`;
      lines.push(`\n[${dayName}] (Day ${day}):`);

      for (const sub of byDay[day]) {
        const start = sub.assignedTime ?? 0;
        const end = start + sub.hours;
        const startMinutes = 8 * 60 + start * 30;
        const endMinutes = 8 * 60 + end * 30;
        const startFormatted = `${String(Math.floor(startMinutes / 60) % 24).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`;
        const endFormatted = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
        const lockBadge = sub.isLocked ? ' [LOCKED]' : '';

        lines.push(
          `  • ${startFormatted} - ${endFormatted} | ${sub.courseId} (Sec ${sub.section}) - ${sub.courseName}${lockBadge}`
        );
        lines.push(
          `    Teacher: ${sub.teacherId} | Type: ${sub.courseType}`
        );
      }
    }
  }

  lines.push(`======================================================================`);
  const output = lines.join('\n');
  console.log(output);
  return output;
}

/**
 * Standalone function to fetch data from `scheduleByTeacher` and print a formatted schedule to the console.
 *
 * @param {string} teacherId - Teacher ID (e.g. 'T_Wichai')
 * @param {Object<string, Array<import('./Subject.js').Subject>>|BST} [scheduleDataSource] - Map of subjects by teacher, or BST instance
 * @returns {string} Formatted timetable output
 */
export function printTimetableByTeacher(teacherId, scheduleDataSource) {
  let subjects = [];

  if (scheduleDataSource instanceof BST) {
    subjects = scheduleDataSource.getScheduleByTeacher(teacherId);
  } else if (scheduleDataSource && typeof scheduleDataSource === 'object' && !Array.isArray(scheduleDataSource)) {
    subjects = scheduleDataSource[teacherId] || [];
  } else if (globalLastBST) {
    subjects = globalLastBST.getScheduleByTeacher(teacherId);
  } else if (scheduleByTeacher) {
    subjects = scheduleByTeacher[teacherId] || [];
  }

  // Sort subjects by assigned day and assigned time
  const sorted = [...subjects].sort((a, b) => {
    const dayDiff = (a.assignedDay ?? 0) - (b.assignedDay ?? 0);
    if (dayDiff !== 0) return dayDiff;
    return (a.assignedTime ?? 0) - (b.assignedTime ?? 0);
  });

  const lines = [];
  lines.push(`======================================================================`);
  lines.push(`👨‍🏫 Timetable Schedule for Teacher: ${teacherId}`);
  lines.push(`======================================================================`);

  if (sorted.length === 0) {
    lines.push(`No subjects scheduled for Teacher ${teacherId}.`);
  } else {
    // Group by assigned day
    const byDay = {};
    for (const sub of sorted) {
      const d = sub.assignedDay ?? -1;
      if (!byDay[d]) byDay[d] = [];
      byDay[d].push(sub);
    }

    for (const dayStr of Object.keys(byDay)) {
      const day = Number(dayStr);
      const dayName = day >= 0 && day < DAY_NAMES.length ? DAY_NAMES[day] : `Day ${day}`;
      lines.push(`\n[${dayName}] (Day ${day}):`);

      for (const sub of byDay[day]) {
        const start = sub.assignedTime ?? 0;
        const end = start + sub.hours;
        const startMinutes = 8 * 60 + start * 30;
        const endMinutes = 8 * 60 + end * 30;
        const startFormatted = `${String(Math.floor(startMinutes / 60) % 24).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`;
        const endFormatted = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
        const lockBadge = sub.isLocked ? ' [LOCKED]' : '';

        lines.push(
          `  • ${startFormatted} - ${endFormatted} | ${sub.courseId} (Sec ${sub.section}) - ${sub.courseName}${lockBadge}`
        );
        lines.push(
          `    Year: ${sub.yearLevel} | Type: ${sub.courseType}`
        );
      }
    }
  }

  lines.push(`======================================================================`);
  const output = lines.join('\n');
  console.log(output);
  return output;
}

export default BST;
