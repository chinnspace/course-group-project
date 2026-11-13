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
