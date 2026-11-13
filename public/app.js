/**
 * SmartSchedule Frontend Application Logic
 * Integrates HTML5 Drag-and-Drop, REST API, Dynamic Timetable Rendering & BST Search.
 */

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const TOTAL_SLOTS = 16;

let currentYear = 2;
let currentSchedule = [];
let draggedCourseData = null;

// DOM Elements
const timetableGrid = document.getElementById('timetableGrid');
const currentYearTitle = document.getElementById('currentYearTitle');
const courseCountBadge = document.getElementById('courseCountBadge');
const autoScheduleBtn = document.getElementById('autoScheduleBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const saveStateBtn = document.getElementById('saveStateBtn');
const loadStateBtn = document.getElementById('loadStateBtn');
const openConstraintsBtn = document.getElementById('openConstraintsBtn');
const constraintsModal = document.getElementById('constraintsModal');
const closeConstraintsBtn = document.getElementById('closeConstraintsBtn');
const uploadSubjectsBtn = document.getElementById('uploadSubjectsBtn');
const subjectsFileInput = document.getElementById('subjectsFileInput');
const subjectsUploadStatus = document.getElementById('subjectsUploadStatus');
const uploadTeachersBtn = document.getElementById('uploadTeachersBtn');
const teachersFileInput = document.getElementById('teachersFileInput');
const teachersUploadStatus = document.getElementById('teachersUploadStatus');

const tabSubjectLock = document.getElementById('tabSubjectLock');
const tabTeacherBlock = document.getElementById('tabTeacherBlock');
const subjectLockForm = document.getElementById('subjectLockForm');
const teacherBlockForm = document.getElementById('teacherBlockForm');

const activeConstraintsList = document.getElementById('activeConstraintsList');
const constraintsCount = document.getElementById('constraintsCount');
const clearConstraintsBtn = document.getElementById('clearConstraintsBtn');

const notificationBanner = document.getElementById('notificationBanner');
const notificationIcon = document.getElementById('notificationIcon');
const notificationMessage = document.getElementById('notificationMessage');
const notificationClose = document.getElementById('notificationClose');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const searchResultModal = document.getElementById('searchResultModal');
const searchResultTitle = document.getElementById('searchResultTitle');
const searchResultBody = document.getElementById('searchResultBody');
const closeSearchBtn = document.getElementById('closeSearchBtn');
const tabButtons = document.querySelectorAll('.tab-btn');

/**
 * Initializes application on page load.
 */
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadYearSchedule(currentYear);
});

/**
 * Attaches event listeners to buttons and UI controls.
 */
function setupEventListeners() {
  // Year tab buttons
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentYear = parseInt(btn.dataset.year, 10);
      loadYearSchedule(currentYear);
    });
  });

  // Auto-schedule button
  autoScheduleBtn.addEventListener('click', handleAutoSchedule);

  // Export & Persistence buttons
  if (exportCsvBtn) exportCsvBtn.addEventListener('click', handleExportCSV);
  if (saveStateBtn) saveStateBtn.addEventListener('click', handleSaveState);
  if (loadStateBtn) loadStateBtn.addEventListener('click', handleLoadState);

  // Constraints Modal open/close
  if (openConstraintsBtn) {
    openConstraintsBtn.addEventListener('click', () => {
      constraintsModal.classList.remove('hidden');
      fetchConstraints();
    });
  }

  if (closeConstraintsBtn) {
    closeConstraintsBtn.addEventListener('click', () => {
      constraintsModal.classList.add('hidden');
    });
  }

  if (constraintsModal) {
    constraintsModal.addEventListener('click', (e) => {
      if (e.target === constraintsModal) {
        constraintsModal.classList.add('hidden');
      }
    });
  }

  // Upload buttons
  if (uploadSubjectsBtn) uploadSubjectsBtn.addEventListener('click', handleUploadSubjects);
  if (uploadTeachersBtn) uploadTeachersBtn.addEventListener('click', handleUploadTeachers);

  // Constraint Tab pills
  if (tabSubjectLock && tabTeacherBlock) {
    tabSubjectLock.addEventListener('click', () => {
      tabSubjectLock.classList.add('active');
      tabTeacherBlock.classList.remove('active');
      subjectLockForm.classList.remove('hidden');
      teacherBlockForm.classList.add('hidden');
    });

    tabTeacherBlock.addEventListener('click', () => {
      tabTeacherBlock.classList.add('active');
      tabSubjectLock.classList.remove('active');
      teacherBlockForm.classList.remove('hidden');
      subjectLockForm.classList.add('hidden');
    });
  }

  // Constraint Forms
  if (subjectLockForm) subjectLockForm.addEventListener('submit', handleSubjectLockSubmit);
  if (teacherBlockForm) teacherBlockForm.addEventListener('submit', handleTeacherBlockSubmit);
  if (clearConstraintsBtn) clearConstraintsBtn.addEventListener('click', handleClearConstraints);

  // Search input & button
  searchBtn.addEventListener('click', handleSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearch();
  });
  closeSearchBtn.addEventListener('click', () => {
    searchResultModal.classList.add('hidden');
  });

  // Notification close
  notificationClose.addEventListener('click', () => {
    notificationBanner.classList.add('hidden');
  });
}

/**
 * Displays a floating notification banner.
 *
 * @param {'success'|'danger'} type
 * @param {string} message
 */
function showNotification(type, message) {
  notificationBanner.className = `notification-banner ${type}`;
  notificationMessage.textContent = message;
  notificationIcon.textContent = type === 'success' ? '✅' : '⚠️';
  notificationBanner.classList.remove('hidden');

  // Auto-dismiss after 5 seconds
  if (window.notificationTimer) clearTimeout(window.notificationTimer);
  window.notificationTimer = setTimeout(() => {
    notificationBanner.classList.add('hidden');
  }, 5000);
}

/**
 * Formats time slots into readable 24h clock strings.
 * e.g., slot 0 -> "08:00", slot 4 -> "12:00"
 */
function formatTimeSlot(slotIndex) {
  const baseHour = 8; // Slot 0 starts at 08:00
  const hour = (baseHour + slotIndex) % 24;
  return `${String(hour).padStart(2, '0')}:00`;
}

/**
 * Fetches schedule data for the selected year from GET /api/schedule/year/:year
 *
 * @param {number} year
 */
async function loadYearSchedule(year) {
  currentYearTitle.textContent = `Year ${year} Timetable`;
  timetableGrid.innerHTML = '<div style="padding: 2rem; text-align: center; color: #64748b;">Loading schedule...</div>';

  try {
    const res = await fetch(`/api/schedule/year/${year}`);
    const data = await res.json();

    if (data.success) {
      currentSchedule = data.subjects || [];
      courseCountBadge.textContent = `${currentSchedule.length} Courses`;
      renderTimetableGrid(currentSchedule);
    } else {
      showNotification('danger', data.error || 'Failed to load timetable.');
    }
  } catch (err) {
    showNotification('danger', `Network error: ${err.message}`);
  }
}

/**
 * Renders the Monday-Friday timetable grid and overlays course cards spanning their hours duration.
 *
 * @param {Array<Object>} subjects
 */
function renderTimetableGrid(subjects) {
  timetableGrid.innerHTML = '';

  // 1. Top-Left Corner Header
  const corner = document.createElement('div');
  corner.className = 'grid-header-corner';
  corner.textContent = 'Day / Time';
  timetableGrid.appendChild(corner);

  // 2. Time Slot Column Headers (Slots 0 to 15)
  for (let s = 0; s < TOTAL_SLOTS; s++) {
    const header = document.createElement('div');
    header.className = 'grid-header-slot';
    header.innerHTML = `
      <span class="slot-hour">${formatTimeSlot(s)}</span>
      <span class="slot-label">Slot ${s}</span>
    `;
    timetableGrid.appendChild(header);
  }

  // 3. Render 5 Day Rows (Monday=0 to Friday=4)
  for (let d = 0; d < DAYS.length; d++) {
    // Day Label Column
    const dayLabel = document.createElement('div');
    dayLabel.className = 'grid-day-label';
    dayLabel.innerHTML = `
      <span>${DAYS[d]}</span>
      <span class="day-sub">Day ${d}</span>
    `;
    timetableGrid.appendChild(dayLabel);

    // 16 Slot Cells for this Day
    for (let t = 0; t < TOTAL_SLOTS; t++) {
      const cell = document.createElement('div');
      cell.className = 'grid-slot-cell';
      cell.dataset.day = d;
      cell.dataset.time = t;

      // HTML5 Drag and Drop target listeners
      cell.addEventListener('dragover', handleDragOver);
      cell.addEventListener('dragleave', handleDragLeave);
      cell.addEventListener('drop', handleDrop);

      timetableGrid.appendChild(cell);
    }
  }

  // 4. Position and Render Course Cards
  subjects.forEach((course) => {
    if (course.assignedDay === null || course.assignedTime === null) return;

    const targetCell = timetableGrid.querySelector(
      `.grid-slot-cell[data-day="${course.assignedDay}"][data-time="${course.assignedTime}"]`
    );

    if (targetCell) {
      const card = createCourseCard(course);
      targetCell.appendChild(card);
    }
  });
}

/**
 * Creates an interactive, draggable course card DOM element.
 *
 * @param {Object} course
 * @returns {HTMLElement}
 */
function createCourseCard(course) {
  const card = document.createElement('div');
  const isCompulsory = course.courseType === 'Compulsory' || course.isLocked;

  card.className = `course-card ${isCompulsory ? 'compulsory' : 'department'}`;
  card.id = `card-${course.courseId}-${course.section}`;
  card.draggable = true;

  // Set card width spanning multiple hourly slot cells
  const hours = course.hours || 1;
  card.style.width = `calc(100% * ${hours} + (${hours} - 1) * 1px - 8px)`;

  card.innerHTML = `
    <div class="card-top">
      <span class="course-id">${course.courseId}</span>
      <span class="section-tag">Sec ${course.section}</span>
    </div>
    <div class="course-name" title="${course.courseName}">${course.courseName}</div>
    <div class="card-bottom">
      <span class="room-info">📍 ${course.reqRoom || 'TBA'}</span>
      <span class="teacher-info">👤 ${course.teacherId}</span>
    </div>
  `;

  // Dragstart listener
  card.addEventListener('dragstart', (e) => {
    draggedCourseData = {
      courseId: course.courseId,
      section: course.section,
      hours: course.hours,
      currentDay: course.assignedDay,
      currentTime: course.assignedTime,
      reqRoom: course.reqRoom
    };
    card.classList.add('is-dragging');
    e.dataTransfer.setData('text/plain', JSON.stringify(draggedCourseData));
    e.dataTransfer.effectAllowed = 'move';
  });

  // Dragend listener
  card.addEventListener('dragend', () => {
    card.classList.remove('is-dragging');
  });

  return card;
}

/**
 * DragOver event handler: allows dropping and highlights the target slot cell.
 */
function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  this.classList.add('drag-over');
}

/**
 * DragLeave event handler: clears highlight.
 */
function handleDragLeave() {
  this.classList.remove('drag-over');
}

/**
 * Drop event handler: executes post-tuning move validation via POST /api/schedule/move.
 */
async function handleDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-over');

  if (!draggedCourseData) return;

  const targetDay = parseInt(this.dataset.day, 10);
  const targetTime = parseInt(this.dataset.time, 10);

  // If dropped in the exact same slot, no-op
  if (
    targetDay === draggedCourseData.currentDay &&
    targetTime === draggedCourseData.currentTime
  ) {
    return;
  }

  // Call the move API endpoint
  try {
    const response = await fetch('/api/schedule/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: draggedCourseData.courseId,
        section: draggedCourseData.section,
        newDay: targetDay,
        newStartTime: targetTime,
        newRoom: draggedCourseData.reqRoom
      })
    });

    const result = await response.json();

    if (result.success && result.valid) {
      showNotification(
        'success',
        `Moved ${draggedCourseData.courseId} (Sec ${draggedCourseData.section}) to ${DAYS[targetDay]} at ${formatTimeSlot(targetTime)}.`
      );
      // Reload updated schedule
      loadYearSchedule(currentYear);
    } else {
      // Collision detected -> Alert user and revert card
      const errorMsg = result.error || result.message || 'Collision detected!';
      showNotification(
        'danger',
        `⚠️ Move Rejected: ${errorMsg} (Reverting card back to original slot).`
      );
      // Re-render to ensure visual alignment remains crisp
      renderTimetableGrid(currentSchedule);
    }
  } catch (err) {
    showNotification('danger', `Server error during move: ${err.message}`);
    renderTimetableGrid(currentSchedule);
  } finally {
    draggedCourseData = null;
  }
}

/**
 * Handles the Auto-Schedule button click.
 */
async function handleAutoSchedule() {
  const originalText = autoScheduleBtn.innerHTML;
  autoScheduleBtn.disabled = true;
  autoScheduleBtn.innerHTML = '<span class="btn-icon">⏳</span> Scheduling...';

  try {
    const res = await fetch('/api/schedule/auto', { method: 'POST' });
    const data = await res.json();

    if (data.success) {
      showNotification('success', 'Automated schedule solved and BST indexed with zero collisions!');
      loadYearSchedule(currentYear);
    } else {
      showNotification('danger', data.error || 'Auto-scheduling failed.');
    }
  } catch (err) {
    showNotification('danger', `Network error: ${err.message}`);
  } finally {
    autoScheduleBtn.disabled = false;
    autoScheduleBtn.innerHTML = originalText;
  }
}

/**
 * Searches for a course using the BST in O(log n) time.
 */
async function handleSearch() {
  const query = searchInput.value.trim().toUpperCase();
  if (!query) {
    searchResultModal.classList.add('hidden');
    return;
  }

  try {
    const res = await fetch(`/api/search/${query}`);
    const data = await res.json();

    searchResultModal.classList.remove('hidden');

    if (data.success && data.found) {
      searchResultTitle.textContent = `🔍 BST Search Result: ${data.courseId} - ${data.courseName}`;

      let html = `<p style="margin-bottom: 0.5rem; color: #475569;">Found in BST in <strong>O(log N)</strong> time. Total Sections: <strong>${data.sectionsCount}</strong></p>`;

      data.sections.forEach((sec) => {
        const dayName = sec.assignedDay !== null ? DAYS[sec.assignedDay] : 'Unassigned';
        const timeFormatted = sec.assignedTime !== null ? formatTimeSlot(sec.assignedTime) : 'N/A';
        const lockBadge = sec.isLocked ? '<span class="badge badge-compulsory">🔒 Locked</span>' : '<span class="badge badge-department">Auto</span>';

        html += `
          <div class="search-item">
            <div>
              <strong>Section ${sec.section}</strong> (Year ${sec.yearLevel}) - ${sec.hours} Hours ${lockBadge}
              <div style="font-size: 0.75rem; color: #64748b; margin-top: 0.2rem;">
                Day: <strong>${dayName}</strong> | Time: <strong>${timeFormatted}</strong> | Room: <strong>${sec.reqRoom || 'TBA'}</strong> | Teacher: <strong>${sec.teacherId}</strong>
              </div>
            </div>
            <button class="btn btn-secondary" style="font-size: 0.75rem; padding: 0.3rem 0.6rem;" onclick="jumpToCourseYear(${sec.yearLevel})">
              Go to Year ${sec.yearLevel}
            </button>
          </div>
        `;
      });

      searchResultBody.innerHTML = html;
    } else {
      searchResultTitle.textContent = `Search Result for '${query}'`;
      searchResultBody.innerHTML = `<p style="color: #ef4444;">❌ Subject '${query}' was not found in the timetable index.</p>`;
    }
  } catch (err) {
    showNotification('danger', `Search error: ${err.message}`);
  }
}

/**
 * Helper to jump directly to a searched course's year level tab.
 *
 * @param {number} year
 */
window.jumpToCourseYear = function (year) {
  const tab = document.querySelector(`.tab-btn[data-year="${year}"]`);
  if (tab) {
    tab.click();
    searchResultModal.classList.add('hidden');
  }
};

/**
 * Handles exporting timetable to CSV.
 */
function handleExportCSV() {
  showNotification('success', `Exporting timetable for Year ${currentYear} as CSV...`);
  window.location.href = `/api/export/csv/${currentYear}`;
}

/**
 * Handles saving schedule session state to JSON.
 */
async function handleSaveState() {
  try {
    const res = await fetch('/api/schedule/save', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showNotification('success', `Schedule state successfully saved (${data.savedCount} subjects).`);
    } else {
      showNotification('danger', data.error || 'Failed to save schedule state.');
    }
  } catch (err) {
    showNotification('danger', `Network error while saving: ${err.message}`);
  }
}

/**
 * Handles loading schedule session state from JSON.
 */
async function handleLoadState() {
  try {
    const res = await fetch('/api/schedule/load', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showNotification('success', `Schedule state loaded successfully (${data.totalSubjects} subjects).`);
      loadYearSchedule(currentYear);
    } else {
      showNotification('danger', data.error || 'Failed to load schedule state.');
    }
  } catch (err) {
    showNotification('danger', `Network error while loading: ${err.message}`);
  }
}

/**
 * Handles uploading subjects CSV file.
 */
async function handleUploadSubjects() {
  if (!subjectsFileInput.files || subjectsFileInput.files.length === 0) {
    subjectsUploadStatus.className = 'upload-status-text error';
    subjectsUploadStatus.textContent = 'Please choose a subjects .csv file first.';
    return;
  }

  const file = subjectsFileInput.files[0];
  try {
    const text = await file.text();
    subjectsUploadStatus.className = 'upload-status-text';
    subjectsUploadStatus.textContent = 'Uploading subjects CSV...';

    const res = await fetch('/api/upload/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: text
    });
    const data = await res.json();

    if (data.success) {
      subjectsUploadStatus.className = 'upload-status-text success';
      subjectsUploadStatus.textContent = `✓ Uploaded (${data.recordsCount} courses). Click "Run Auto-Schedule" to apply.`;
      showNotification('success', `Subjects database updated (${data.recordsCount} courses).`);
    } else {
      subjectsUploadStatus.className = 'upload-status-text error';
      subjectsUploadStatus.textContent = `Upload error: ${data.error}`;
    }
  } catch (err) {
    subjectsUploadStatus.className = 'upload-status-text error';
    subjectsUploadStatus.textContent = `Upload failed: ${err.message}`;
  }
}

/**
 * Handles uploading teachers CSV file.
 */
async function handleUploadTeachers() {
  if (!teachersFileInput.files || teachersFileInput.files.length === 0) {
    teachersUploadStatus.className = 'upload-status-text error';
    teachersUploadStatus.textContent = 'Please choose a teachers .csv file first.';
    return;
  }

  const file = teachersFileInput.files[0];
  try {
    const text = await file.text();
    teachersUploadStatus.className = 'upload-status-text';
    teachersUploadStatus.textContent = 'Uploading teachers CSV...';

    const res = await fetch('/api/upload/teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: text
    });
    const data = await res.json();

    if (data.success) {
      teachersUploadStatus.className = 'upload-status-text success';
      teachersUploadStatus.textContent = `✓ Uploaded (${data.recordsCount} teachers). Click "Run Auto-Schedule" to apply.`;
      showNotification('success', `Teachers database updated (${data.recordsCount} records).`);
    } else {
      teachersUploadStatus.className = 'upload-status-text error';
      teachersUploadStatus.textContent = `Upload error: ${data.error}`;
    }
  } catch (err) {
    teachersUploadStatus.className = 'upload-status-text error';
    teachersUploadStatus.textContent = `Upload failed: ${err.message}`;
  }
}

/**
 * Handles submitting a compulsory subject pre-assignment lock.
 */
async function handleSubjectLockSubmit(e) {
  e.preventDefault();
  const payload = {
    type: 'subject',
    courseId: document.getElementById('lockCourseId').value.trim(),
    section: parseInt(document.getElementById('lockSection').value, 10),
    yearLevel: parseInt(document.getElementById('lockYearLevel').value, 10),
    hours: parseInt(document.getElementById('lockHours').value, 10),
    day: parseInt(document.getElementById('lockDay').value, 10),
    startTime: parseInt(document.getElementById('lockStartTime').value, 10),
    room: document.getElementById('lockRoom').value.trim(),
    teacherId: document.getElementById('lockTeacherId').value.trim() || undefined
  };

  try {
    const res = await fetch('/api/preassign/lock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      showNotification('success', data.message);
      fetchConstraints();
      document.getElementById('lockCourseId').value = '';
    } else {
      showNotification('danger', `Lock rejected: ${data.error}`);
    }
  } catch (err) {
    showNotification('danger', `Failed to register lock: ${err.message}`);
  }
}

/**
 * Handles submitting a teacher unavailability block.
 */
async function handleTeacherBlockSubmit(e) {
  e.preventDefault();
  const payload = {
    type: 'teacher',
    teacherId: document.getElementById('blockTeacherId').value.trim(),
    day: parseInt(document.getElementById('blockDay').value, 10),
    startTime: parseInt(document.getElementById('blockStartTime').value, 10),
    hours: parseInt(document.getElementById('blockHours').value, 10)
  };

  try {
    const res = await fetch('/api/preassign/lock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      showNotification('success', data.message);
      fetchConstraints();
      document.getElementById('blockTeacherId').value = '';
    } else {
      showNotification('danger', `Block rejected: ${data.error}`);
    }
  } catch (err) {
    showNotification('danger', `Failed to register block: ${err.message}`);
  }
}

/**
 * Fetches and displays currently registered constraints from the server.
 */
async function fetchConstraints() {
  try {
    const res = await fetch('/api/preassign/locks');
    const data = await res.json();

    if (!data.success) return;

    const subjects = data.subjectLocks || [];
    const teachers = data.teacherBlocks || [];
    const total = subjects.length + teachers.length;

    if (constraintsCount) constraintsCount.textContent = total;

    if (!activeConstraintsList) return;

    if (total === 0) {
      activeConstraintsList.innerHTML = '<span class="text-muted">No custom constraints locked.</span>';
      return;
    }

    let html = '';
    subjects.forEach((s) => {
      const dayName = DAYS[s.day] || `Day ${s.day}`;
      const timeStr = formatTimeSlot(s.startTime);
      html += `
        <span class="constraint-pill subject-pill" title="Locked Compulsory Course">
          🔒 <strong>${s.courseId}</strong> Sec ${s.section} | Y${s.yearLevel} ${dayName} ${timeStr} (${s.room})
        </span>
      `;
    });

    teachers.forEach((t) => {
      const dayName = DAYS[t.day] || `Day ${t.day}`;
      const timeStr = formatTimeSlot(t.startTime);
      html += `
        <span class="constraint-pill teacher-pill" title="Blocked Teacher Time">
          🚫 <strong>${t.teacherId}</strong> | ${dayName} ${timeStr} (${t.hours}h)
        </span>
      `;
    });

    activeConstraintsList.innerHTML = html;
  } catch (err) {
    console.error('Failed to fetch constraints:', err);
  }
}

/**
 * Handles clearing all registered constraints.
 */
async function handleClearConstraints() {
  try {
    const res = await fetch('/api/preassign/clear', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showNotification('success', 'All custom constraints cleared.');
      fetchConstraints();
    }
  } catch (err) {
    showNotification('danger', `Error clearing constraints: ${err.message}`);
  }
}
