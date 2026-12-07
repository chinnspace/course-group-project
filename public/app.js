/**
 * SmartSchedule Frontend Application Logic
 * Integrates HTML5 Drag-and-Drop, REST API, Dynamic Timetable Rendering & BST Search.
 */

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const TOTAL_SLOTS = 16;
const WORKSPACE_STORAGE_KEY = 'smartschedule_workspace';

let viewMode = 'year'; // 'year' or 'teacher'
let currentYear = 2;
let currentTeacherId = '';
let allTeachers = [];
let selectedTeacherIds = new Set();
let currentSchedule = [];
let draggedCourseData = null;
let datasetState = {
  hasTeachersLoaded: false,
  hasSubjectsLoaded: false,
  teachersRecordsCount: 0,
  uniqueTeachersCount: 0,
  totalSubjects: 0
};

// DOM Elements
const timetableGrid = document.getElementById('timetableGrid');
const teachersLoadedBadge = document.getElementById('teachersLoadedBadge');
const subjectsLoadedBadge = document.getElementById('subjectsLoadedBadge');
const barTeachersCsvInput = document.getElementById('barTeachersCsvInput');
const barSubjectsCsvInput = document.getElementById('barSubjectsCsvInput');
const barUploadLoadBtn = document.getElementById('barUploadLoadBtn');
const csvValidationErrorBox = document.getElementById('csvValidationErrorBox');
const currentYearTitle = document.getElementById('currentYearTitle');
const courseCountBadge = document.getElementById('courseCountBadge');
const autoScheduleBtn = document.getElementById('autoScheduleBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const printPdfBtn = document.getElementById('printPdfBtn');
const saveWorkspaceBtn = document.getElementById('saveWorkspaceBtn');
const loadWorkspaceBtn = document.getElementById('loadWorkspaceBtn');
const workspaceFileInput = document.getElementById('workspaceFileInput');
const restoreLocalWorkspaceBtn = document.getElementById('restoreLocalWorkspaceBtn');
const openConstraintsBtn = document.getElementById('openConstraintsBtn');
const constraintsModal = document.getElementById('constraintsModal');
const closeConstraintsBtn = document.getElementById('closeConstraintsBtn');
const uploadSubjectsBtn = document.getElementById('uploadSubjectsBtn');
const subjectsFileInput = document.getElementById('subjectsFileInput');
const subjectsUploadStatus = document.getElementById('subjectsUploadStatus');
const uploadTeachersBtn = document.getElementById('uploadTeachersBtn');
const teachersFileInput = document.getElementById('teachersFileInput');
const teachersUploadStatus = document.getElementById('teachersUploadStatus');
const uploadReloadAllBtn = document.getElementById('uploadReloadAllBtn');

// Unified layout / onboarding elements
const toggleCsvPanelBtn = document.getElementById('toggleCsvPanelBtn');
const closeImportBarBtn = document.getElementById('closeImportBarBtn');
const dataImportBar = document.getElementById('dataImportBar');
const onboardingView = document.getElementById('onboardingView');
const workspaceView = document.getElementById('workspaceView');
const onboardingUploadBtn = document.getElementById('onboardingUploadBtn');
const onboardingLoadWorkspaceBtn = document.getElementById('onboardingLoadWorkspaceBtn');
const onboardingValidationError = document.getElementById('onboardingValidationError');
const teacherFilterDropdown = document.getElementById('teacherFilterDropdown');
const teacherFilterDropdownBtn = document.getElementById('teacherFilterDropdownBtn');
const teacherFilterMenu = document.getElementById('teacherFilterMenu');
const onboardingDropzones = [
  {
    zone: document.getElementById('onboardingTeachersDropzone'),
    input: document.getElementById('onboardingTeachersCsvInput'),
    label: document.getElementById('onboardingTeachersFileName')
  },
  {
    zone: document.getElementById('onboardingSubjectsDropzone'),
    input: document.getElementById('onboardingSubjectsCsvInput'),
    label: document.getElementById('onboardingSubjectsFileName')
  }
];

// Teacher Filter Panel Elements
const teacherCheckboxesContainer = document.getElementById('teacherCheckboxesContainer');
const selectAllTeachersBtn = document.getElementById('selectAllTeachersBtn');
const deselectAllTeachersBtn = document.getElementById('deselectAllTeachersBtn');
const selectedTeachersBadge = document.getElementById('selectedTeachersBadge');

// View Mode Toggle Elements
const viewModeYearBtn = document.getElementById('viewModeYearBtn');
const viewModeTeacherBtn = document.getElementById('viewModeTeacherBtn');
const viewModeSplitBtn = document.getElementById('viewModeSplitBtn');
const yearTabsContainer = document.getElementById('yearTabsContainer');
const teacherSelectContainer = document.getElementById('teacherSelectContainer');
const teacherSelectDropdown = document.getElementById('teacherSelectDropdown');

// Split View Elements
const singleTimetableCard = document.getElementById('singleTimetableCard');
const splitViewContainer = document.getElementById('splitViewContainer');
const splitYearTitle = document.getElementById('splitYearTitle');
const splitYearCountBadge = document.getElementById('splitYearCountBadge');
const splitYearGrid = document.getElementById('splitYearGrid');
const splitTeacherTitle = document.getElementById('splitTeacherTitle');
const splitTeacherCountBadge = document.getElementById('splitTeacherCountBadge');
const splitTeacherDropdown = document.getElementById('splitTeacherDropdown');
const splitTeacherGrid = document.getElementById('splitTeacherGrid');
const splitTabButtons = document.querySelectorAll('.split-tab-btn');

// Unscheduled Subjects Drawer Elements
const toggleUnscheduledBtn = document.getElementById('toggleUnscheduledBtn');
const unscheduledToggleCount = document.getElementById('unscheduledToggleCount');
const unscheduledDrawer = document.getElementById('unscheduledDrawer');
const unscheduledDrawerBadge = document.getElementById('unscheduledDrawerBadge');
const closeUnscheduledDrawerBtn = document.getElementById('closeUnscheduledDrawerBtn');
const unscheduledList = document.getElementById('unscheduledList');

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
document.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  updateRestoreLocalButtonVisibility();
  await fetchDatasetStatus();
  await fetchTeachers();
  await loadUnscheduledSubjects();
  loadYearSchedule(currentYear);
});

/**
 * Attaches event listeners to buttons and UI controls.
 */
function setupEventListeners() {
  // Year tab buttons (main controls bar)
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      syncYearTabSelection(parseInt(btn.dataset.year, 10));
      if (viewMode === 'split') {
        loadSplitView();
      } else {
        loadYearSchedule(currentYear);
      }
    });
  });

  // Split view left-pane Year tab buttons
  splitTabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      syncYearTabSelection(parseInt(btn.dataset.splitYear, 10));
      loadSplitView();
    });
  });

  // Auto-schedule button
  autoScheduleBtn.addEventListener('click', handleAutoSchedule);

  setupOnboardingAndLayoutListeners();

  // Export, Print PDF & Workspace Persistence buttons
  if (exportCsvBtn) exportCsvBtn.addEventListener('click', handleExportCSV);
  if (printPdfBtn) printPdfBtn.addEventListener('click', handlePrintPDF);
  if (saveWorkspaceBtn) saveWorkspaceBtn.addEventListener('click', handleSaveWorkspace);
  if (loadWorkspaceBtn && workspaceFileInput) {
    loadWorkspaceBtn.addEventListener('click', () => workspaceFileInput.click());
    workspaceFileInput.addEventListener('change', handleLoadWorkspaceFile);
  }
  if (restoreLocalWorkspaceBtn) {
    restoreLocalWorkspaceBtn.addEventListener('click', handleRestoreLocalWorkspace);
  }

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

  // Upload buttons (via POST /api/upload with dynamic scheduler reload)
  if (barUploadLoadBtn) barUploadLoadBtn.addEventListener('click', handleBarUploadAndLoad);
  if (uploadSubjectsBtn) uploadSubjectsBtn.addEventListener('click', () => handleUploadViaApi('subjects'));
  if (uploadTeachersBtn) uploadTeachersBtn.addEventListener('click', () => handleUploadViaApi('teachers'));
  if (uploadReloadAllBtn) uploadReloadAllBtn.addEventListener('click', () => handleUploadViaApi('both'));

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

  // Teacher Filter 'Select All' & 'Deselect All' buttons
  if (selectAllTeachersBtn) {
    selectAllTeachersBtn.addEventListener('click', () => {
      selectedTeacherIds = new Set(allTeachers.map((t) => t.id));
      renderTeacherFilter();
    });
  }

  if (deselectAllTeachersBtn) {
    deselectAllTeachersBtn.addEventListener('click', () => {
      selectedTeacherIds.clear();
      renderTeacherFilter();
    });
  }

  // View Mode Switcher buttons
  if (viewModeYearBtn) {
    viewModeYearBtn.addEventListener('click', () => switchViewMode('year'));
  }

  if (viewModeTeacherBtn) {
    viewModeTeacherBtn.addEventListener('click', () => switchViewMode('teacher'));
  }

  if (viewModeSplitBtn) {
    viewModeSplitBtn.addEventListener('click', () => switchViewMode('split'));
  }

  // Unscheduled Subjects Drawer toggle & close buttons
  if (toggleUnscheduledBtn && unscheduledDrawer) {
    toggleUnscheduledBtn.addEventListener('click', () => {
      unscheduledDrawer.classList.toggle('collapsed');
    });
  }

  if (closeUnscheduledDrawerBtn && unscheduledDrawer) {
    closeUnscheduledDrawerBtn.addEventListener('click', () => {
      unscheduledDrawer.classList.add('collapsed');
    });
  }

  // Teacher Select Dropdown in Teacher View & Split View modes
  if (teacherSelectDropdown) {
    teacherSelectDropdown.addEventListener('change', (e) => {
      currentTeacherId = e.target.value;
      if (splitTeacherDropdown) splitTeacherDropdown.value = currentTeacherId;
      if (viewMode === 'split') {
        loadSplitView();
      } else {
        loadTeacherSchedule(currentTeacherId);
      }
    });
  }

  if (splitTeacherDropdown) {
    splitTeacherDropdown.addEventListener('change', (e) => {
      currentTeacherId = e.target.value;
      if (teacherSelectDropdown) teacherSelectDropdown.value = currentTeacherId;
      loadSplitView();
    });
  }
}

/**
 * Fetches dataset load status from GET /api/upload/status and updates status badges.
 */
async function fetchDatasetStatus() {
  try {
    const res = await fetch('/api/upload/status');
    const data = await res.json();
    if (data.success) {
      datasetState = {
        hasTeachersLoaded: Boolean(data.hasTeachersLoaded),
        hasSubjectsLoaded: Boolean(data.hasSubjectsLoaded),
        teachersRecordsCount: Number(data.teachersRecordsCount || 0),
        uniqueTeachersCount: Number(data.uniqueTeachersCount || 0),
        totalSubjects: Number(data.totalSubjects || 0)
      };
      renderDatasetStatusBadges();
    }
  } catch (err) {
    console.error('Failed to fetch upload status:', err);
  }
}

/**
 * Updates the UI status indicators (e.g., Teachers: Loaded (10) / Subjects: Loaded (25)).
 */
function updateAppViewState() {
  const loaded = datasetState.totalSubjects > 0;
  if (onboardingView) onboardingView.classList.toggle('hidden', loaded);
  if (workspaceView) workspaceView.classList.toggle('hidden', !loaded);
  if (!loaded && dataImportBar) dataImportBar.classList.add('collapsed');
}

/**
 * Wires onboarding dropzones, upload, CSV panel toggle and teacher filter dropdown.
 */
function setupOnboardingAndLayoutListeners() {
  onboardingDropzones.forEach(({ zone, input, label }) => {
    if (!zone || !input) return;
    const refresh = () => {
      const f = input.files && input.files[0];
      if (label) label.textContent = f ? f.name : 'No file selected';
      zone.classList.toggle('has-file', Boolean(f));
    };
    input.addEventListener('change', refresh);
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) {
        input.files = files;
        refresh();
      }
    });
  });

  if (onboardingUploadBtn) onboardingUploadBtn.addEventListener('click', handleOnboardingUpload);
  if (onboardingLoadWorkspaceBtn && workspaceFileInput) {
    onboardingLoadWorkspaceBtn.addEventListener('click', () => workspaceFileInput.click());
  }

  if (toggleCsvPanelBtn) {
    toggleCsvPanelBtn.addEventListener('click', () => {
      if (datasetState.totalSubjects > 0 && dataImportBar) {
        dataImportBar.classList.toggle('collapsed');
      } else if (onboardingView) {
        onboardingView.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }
  if (closeImportBarBtn && dataImportBar) {
    closeImportBarBtn.addEventListener('click', () => dataImportBar.classList.add('collapsed'));
  }

  if (teacherFilterDropdownBtn && teacherFilterMenu) {
    teacherFilterDropdownBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nowHidden = teacherFilterMenu.classList.toggle('hidden');
      teacherFilterDropdownBtn.setAttribute('aria-expanded', String(!nowHidden));
    });
    document.addEventListener('click', (e) => {
      if (teacherFilterDropdown && !teacherFilterDropdown.contains(e.target)) {
        teacherFilterMenu.classList.add('hidden');
        teacherFilterDropdownBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
}

/**
 * Uploads files chosen in the onboarding card and opens the workspace.
 */
async function handleOnboardingUpload() {
  const [t, s] = onboardingDropzones.map((d) => d.input && d.input.files && d.input.files[0]);
  const setErr = (msg) => {
    if (!onboardingValidationError) return;
    onboardingValidationError.textContent = msg ? `⚠️ ${msg}` : '';
    onboardingValidationError.classList.toggle('hidden', !msg);
  };
  if (!t && !s) {
    setErr('Please choose teachers.csv and subjects.csv first.');
    return;
  }
  const originalHtml = onboardingUploadBtn.innerHTML;
  onboardingUploadBtn.disabled = true;
  onboardingUploadBtn.textContent = 'Uploading...';
  try {
    const formData = new FormData();
    if (t) formData.append('teachers', t);
    if (s) formData.append('subjects', s);
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok || !data.success) {
      const msg = data.error || 'CSV validation failed.';
      setErr(msg);
      showNotification('danger', `Upload rejected: ${msg}`);
      return;
    }
    setErr(null);
    await fetchDatasetStatus();
    await fetchTeachers();
    await loadUnscheduledSubjects();
    refreshCurrentView();
    autoSaveWorkspaceToLocalStorage();
    showNotification('success', 'Dataset loaded. Workspace opened!');
  } catch (err) {
    setErr(err.message);
    showNotification('danger', `Network error during upload: ${err.message}`);
  } finally {
    onboardingUploadBtn.disabled = false;
    onboardingUploadBtn.innerHTML = originalHtml;
  }
}

function renderDatasetStatusBadges() {
  updateAppViewState();
  if (teachersLoadedBadge) {
    if (datasetState.hasTeachersLoaded) {
      const count = datasetState.teachersRecordsCount || datasetState.uniqueTeachersCount;
      teachersLoadedBadge.textContent = `Teachers: ${count}`;
      teachersLoadedBadge.className = 'dataset-status-badge is-loaded';
    } else {
      teachersLoadedBadge.textContent = 'Teachers: 0';
      teachersLoadedBadge.className = 'dataset-status-badge is-empty';
    }
  }

  if (subjectsLoadedBadge) {
    if (datasetState.hasSubjectsLoaded || datasetState.totalSubjects > 0) {
      subjectsLoadedBadge.textContent = `Subjects: ${datasetState.totalSubjects}`;
      subjectsLoadedBadge.className = 'dataset-status-badge is-loaded';
    } else {
      subjectsLoadedBadge.textContent = 'Subjects: 0';
      subjectsLoadedBadge.className = 'dataset-status-badge is-empty';
    }
  }
}

/**
 * Displays or clears inline CSV validation error alerts in the Data Import bar.
 *
 * @param {string|null} message
 */
function setCsvValidationError(message) {
  if (!csvValidationErrorBox) return;
  if (message) {
    csvValidationErrorBox.textContent = `⚠️ CSV Validation Error: ${message}`;
    csvValidationErrorBox.classList.remove('hidden');
  } else {
    csvValidationErrorBox.textContent = '';
    csvValidationErrorBox.classList.add('hidden');
  }
}

/**
 * Fetches available teachers from GET /api/teachers and initializes filters.
 */
async function fetchTeachers() {
  try {
    const res = await fetch('/api/teachers');
    const data = await res.json();
    if (data.success && Array.isArray(data.teachers)) {
      allTeachers = data.teachers;
      selectedTeacherIds = new Set(allTeachers.map((t) => t.id));
      renderTeacherFilter();
      populateTeacherDropdown();
      if (!currentTeacherId && allTeachers.length > 0) {
        currentTeacherId = allTeachers[0].id;
      } else if (allTeachers.length === 0) {
        currentTeacherId = '';
      }
    }
  } catch (err) {
    console.error('Failed to fetch teachers:', err);
  }
}

/**
 * Renders teacher checkboxes in the teacher filter panel.
 */
function renderTeacherFilter() {
  if (!teacherCheckboxesContainer) return;
  teacherCheckboxesContainer.innerHTML = '';

  if (allTeachers.length === 0) {
    const emptyHint = document.createElement('span');
    emptyHint.className = 'text-muted';
    emptyHint.style.fontSize = '0.82rem';
    emptyHint.textContent = 'No teachers loaded yet. Upload teachers.csv and subjects.csv above to populate teacher filters.';
    teacherCheckboxesContainer.appendChild(emptyHint);
    updateSelectedTeachersBadge();
    return;
  }

  allTeachers.forEach((teacher) => {
    const label = document.createElement('label');
    const isChecked = selectedTeacherIds.has(teacher.id);
    label.className = `teacher-checkbox-label ${isChecked ? 'is-checked' : ''}`;

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = teacher.id;
    cb.checked = isChecked;

    cb.addEventListener('change', () => {
      if (cb.checked) {
        selectedTeacherIds.add(teacher.id);
        label.classList.add('is-checked');
      } else {
        selectedTeacherIds.delete(teacher.id);
        label.classList.remove('is-checked');
      }
      updateSelectedTeachersBadge();
    });

    const span = document.createElement('span');
    span.textContent = `${teacher.name} (${teacher.id})`;

    label.appendChild(cb);
    label.appendChild(span);
    teacherCheckboxesContainer.appendChild(label);
  });

  updateSelectedTeachersBadge();
}

/**
 * Updates text badge indicating how many teachers are currently selected.
 */
function updateSelectedTeachersBadge() {
  if (!selectedTeachersBadge) return;
  if (selectedTeacherIds.size === allTeachers.length && allTeachers.length > 0) {
    selectedTeachersBadge.textContent = 'All Teachers';
  } else if (selectedTeacherIds.size === 0) {
    selectedTeachersBadge.textContent = '0 Selected';
  } else {
    selectedTeachersBadge.textContent = `${selectedTeacherIds.size} of ${allTeachers.length} Selected`;
  }
}

/**
 * Synchronizes Year Level tab active styling across main bar and Split View left pane.
 *
 * @param {number} year
 */
function syncYearTabSelection(year) {
  currentYear = year;
  tabButtons.forEach((b) => {
    b.classList.toggle('active', parseInt(b.dataset.year, 10) === year);
  });
  splitTabButtons.forEach((b) => {
    b.classList.toggle('active', parseInt(b.dataset.splitYear, 10) === year);
  });
}

/**
 * Populates options in both the main Teacher View dropdown and Split View Teacher dropdown.
 */
function populateTeacherDropdown() {
  const dropdowns = [teacherSelectDropdown, splitTeacherDropdown].filter(Boolean);
  dropdowns.forEach((dd) => {
    dd.innerHTML = '';
    allTeachers.forEach((teacher) => {
      const opt = document.createElement('option');
      opt.value = teacher.id;
      opt.textContent = `${teacher.name} (${teacher.id})`;
      dd.appendChild(opt);
    });
    if (currentTeacherId) {
      dd.value = currentTeacherId;
    }
  });
}

/**
 * Fetches all currently unscheduled subjects (assignedDay === -1 / null) and renders the drawer.
 */
async function loadUnscheduledSubjects() {
  try {
    const res = await fetch('/api/schedule/unscheduled');
    const data = await res.json();
    if (data.success && Array.isArray(data.subjects)) {
      renderUnscheduledDrawer(data.subjects);
    }
  } catch (err) {
    console.error('Failed to fetch unscheduled subjects:', err);
  }
}

/**
 * Renders draggable course cards inside the collapsible Unscheduled Subjects Drawer.
 *
 * @param {Array<Object>} subjects
 */
function renderUnscheduledDrawer(subjects) {
  const count = subjects.length;
  if (unscheduledToggleCount) unscheduledToggleCount.textContent = count;
  if (unscheduledDrawerBadge) unscheduledDrawerBadge.textContent = count;
  if (!unscheduledList) return;

  unscheduledList.innerHTML = '';

  if (count === 0) {
    unscheduledList.innerHTML =
      '<p class="text-muted" style="font-size: 0.8rem;">All loaded subjects are currently scheduled.</p>';
    return;
  }

  subjects.forEach((course) => {
    const card = document.createElement('div');
    const isCompulsory = course.courseType === 'Compulsory' || Boolean(course.isLocked);
    card.className = `unscheduled-card ${isCompulsory ? 'compulsory' : ''}`;
    card.draggable = !course.isLocked;
    card.setAttribute('draggable', course.isLocked ? 'false' : 'true');

    card.innerHTML = `
      <div class="card-top">
        <span class="course-id">${course.courseId}</span>
        <span class="section-tag">Sec ${course.section}</span>
      </div>
      <div class="course-name" title="${course.courseName}">${course.courseName || course.courseId}</div>
      <div class="card-bottom">
        <span class="time-info">⏱ ${course.hours} slots</span>
        <span class="teacher-info">👤 ${course.teacherId} | Y${course.yearLevel}</span>
      </div>
    `;

    card.addEventListener('dragstart', (e) => {
      if (course.isLocked) {
        e.preventDefault();
        return false;
      }
      draggedCourseData = {
        courseId: course.courseId,
        section: course.section,
        hours: course.hours,
        currentDay: -1,
        currentTime: -1,
        fromUnscheduled: true
      };
      card.classList.add('is-dragging');
      e.dataTransfer.setData('text/plain', JSON.stringify(draggedCourseData));
      e.dataTransfer.effectAllowed = 'move';
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('is-dragging');
    });

    unscheduledList.appendChild(card);
  });
}

/**
 * Switches between Year Level view, Individual Teacher view, and side-by-side Split View.
 *
 * @param {'year'|'teacher'|'split'} mode
 */
function switchViewMode(mode) {
  viewMode = mode;

  if (viewModeYearBtn) viewModeYearBtn.classList.toggle('active', mode === 'year');
  if (viewModeTeacherBtn) viewModeTeacherBtn.classList.toggle('active', mode === 'teacher');
  if (viewModeSplitBtn) viewModeSplitBtn.classList.toggle('active', mode === 'split');

  if (mode === 'split') {
    if (singleTimetableCard) singleTimetableCard.classList.add('hidden');
    if (splitViewContainer) splitViewContainer.classList.remove('hidden');
    if (yearTabsContainer) yearTabsContainer.classList.remove('hidden');
    if (teacherSelectContainer) teacherSelectContainer.classList.remove('hidden');

    if (!currentTeacherId && allTeachers.length > 0) {
      currentTeacherId = allTeachers[0].id;
    }
    if (teacherSelectDropdown && currentTeacherId) teacherSelectDropdown.value = currentTeacherId;
    if (splitTeacherDropdown && currentTeacherId) splitTeacherDropdown.value = currentTeacherId;
    syncYearTabSelection(currentYear);
    loadSplitView();
    return;
  }

  if (singleTimetableCard) singleTimetableCard.classList.remove('hidden');
  if (splitViewContainer) splitViewContainer.classList.add('hidden');

  if (mode === 'year') {
    if (yearTabsContainer) yearTabsContainer.classList.remove('hidden');
    if (teacherSelectContainer) teacherSelectContainer.classList.add('hidden');
    loadYearSchedule(currentYear);
  } else {
    if (yearTabsContainer) yearTabsContainer.classList.add('hidden');
    if (teacherSelectContainer) teacherSelectContainer.classList.remove('hidden');

    if (!currentTeacherId && allTeachers.length > 0) {
      currentTeacherId = allTeachers[0].id;
    }
    if (teacherSelectDropdown && currentTeacherId) {
      teacherSelectDropdown.value = currentTeacherId;
    }
    loadTeacherSchedule(currentTeacherId);
  }
}

/**
 * Loads and synchronizes both side-by-side Split View grids (Year Level on left, Teacher on right).
 */
async function loadSplitView() {
  if (splitYearTitle) splitYearTitle.textContent = `Year ${currentYear} Timetable`;
  const teacher = allTeachers.find((t) => t.id === currentTeacherId);
  const teacherLabel = teacher ? `${teacher.name} (${teacher.id})` : currentTeacherId || 'No Teacher Selected';
  if (splitTeacherTitle) splitTeacherTitle.textContent = `👨‍🏫 ${teacherLabel}`;

  try {
    const yearPromise = fetch(`/api/schedule/year/${currentYear}`).then((r) => r.json());
    const teacherPromise = currentTeacherId
      ? fetch(`/api/schedule/teacher/${encodeURIComponent(currentTeacherId)}`).then((r) => r.json())
      : Promise.resolve({ success: true, subjects: [] });

    const [yearData, teacherData] = await Promise.all([yearPromise, teacherPromise]);

    if (yearData.success && splitYearGrid) {
      const yearSubjects = yearData.subjects || [];
      if (splitYearCountBadge) splitYearCountBadge.textContent = `${yearSubjects.length} Courses`;
      renderTimetableGrid(yearSubjects, splitYearGrid, 'year');
    }

    if (teacherData.success && splitTeacherGrid) {
      const teacherSubjects = teacherData.subjects || [];
      if (splitTeacherCountBadge) splitTeacherCountBadge.textContent = `${teacherSubjects.length} Courses`;
      renderTimetableGrid(teacherSubjects, splitTeacherGrid, 'teacher');
    }
  } catch (err) {
    showNotification('danger', `Network error loading split view: ${err.message}`);
  }
}

/**
 * Fetches and displays schedule for a specific teacher via GET /api/schedule/teacher/:teacherId
 *
 * @param {string} teacherId
 */
async function loadTeacherSchedule(teacherId) {
  if (!teacherId) return;
  currentTeacherId = teacherId;
  const teacher = allTeachers.find((t) => t.id === teacherId);
  const teacherName = teacher ? teacher.name : teacherId;
  currentYearTitle.textContent = `👨‍🏫 Teacher Timetable: ${teacherName} (${teacherId})`;
  timetableGrid.innerHTML = '<div style="padding: 2rem; text-align: center; color: #64748b;">Loading teacher schedule...</div>';

  try {
    const res = await fetch(`/api/schedule/teacher/${encodeURIComponent(teacherId)}`);
    const data = await res.json();

    if (data.success) {
      currentSchedule = data.subjects || [];
      courseCountBadge.textContent = `${currentSchedule.length} Courses`;
      renderTimetableGrid(currentSchedule);
    } else {
      showNotification('danger', data.error || 'Failed to load teacher timetable.');
    }
  } catch (err) {
    showNotification('danger', `Network error: ${err.message}`);
  }
}

/**
 * Refreshes the currently active timetable view (Year, Teacher, or Split View) and Unscheduled Drawer.
 */
function refreshCurrentView() {
  loadUnscheduledSubjects();
  if (viewMode === 'split') {
    loadSplitView();
  } else if (viewMode === 'year') {
    loadYearSchedule(currentYear);
  } else {
    loadTeacherSchedule(currentTeacherId);
  }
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
 * Calculates start time for a slot index (slot 0 starts at 08:30 with 1 hour per slot).
 * @param {number} slotIndex
 * @returns {string} e.g. "08:30"
 */
function getSlotStartTime(slotIndex) {
  const baseMinutes = 8 * 60 + 30; // 08:30
  const totalMinutes = baseMinutes + Number(slotIndex) * 60;
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Calculates end time for a slot index and duration in hours.
 * @param {number} slotIndex
 * @param {number} [hours=1]
 * @returns {string} e.g. "09:30" or "11:30"
 */
function getSlotEndTime(slotIndex, hours = 1) {
  const baseMinutes = 8 * 60 + 30; // 08:30
  const totalMinutes = baseMinutes + (Number(slotIndex) + Number(hours)) * 60;
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Formats the exact calculated time range for a slot index and duration.
 * e.g., slot 0, hours 1 -> "08:30 - 09:30"
 *       slot 0, hours 3 -> "08:30 - 11:30"
 * @param {number} slotIndex
 * @param {number} [hours=1]
 * @returns {string}
 */
function formatTimeSlotRange(slotIndex, hours = 1) {
  return `${getSlotStartTime(slotIndex)} - ${getSlotEndTime(slotIndex, hours)}`;
}

/**
 * Formats time slots into readable clock string.
 */
function formatTimeSlot(slotIndex) {
  return getSlotStartTime(slotIndex);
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
 * Renders the Monday-Friday timetable grid using an HTML table with multi-hour colspan spanning.
 * Ensures slot index 0 maps consistently to 08:30 - 09:30, slot 1 to 09:30 - 10:30, etc.
 * When hours > 1, cells are merged using colspan="${subject.hours}" and empty cells for spanned hours are skipped.
 *
 * @param {Array<Object>} subjects
 */
function renderTimetableGrid(subjects, targetGridEl = timetableGrid, cardMode = viewMode) {
  if (!targetGridEl) return;
  targetGridEl.innerHTML = '';

  // Display Empty State banner when no dataset has been uploaded yet
  if (!datasetState.hasSubjectsLoaded && datasetState.totalSubjects === 0 && (!subjects || subjects.length === 0)) {
    const emptyBanner = document.createElement('div');
    emptyBanner.className = 'empty-state-banner';
    emptyBanner.innerHTML = `
      <div class="empty-state-icon">📭</div>
      <h3 class="empty-state-title">No Timetable Dataset Loaded Yet</h3>
      <p class="empty-state-desc">
        Start by uploading your <strong>teachers.csv</strong> and <strong>subjects.csv</strong> files in the Data Import panel above,
        or download the sample CSV templates below to see the expected format.
      </p>
      <div class="empty-state-actions">
        <a href="/api/templates/teachers" download="teachers_template.csv" class="template-download-link">⬇ Download Teachers CSV Template</a>
        <a href="/api/templates/subjects" download="subjects_template.csv" class="template-download-link">⬇ Download Subjects CSV Template</a>
      </div>
    `;
    targetGridEl.appendChild(emptyBanner);
    return;
  }

  const table = document.createElement('table');
  table.className = 'timetable-table';

  // 1. Table Header (Thead)
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');

  // Top-Left Corner Header (Day / Time)
  const cornerTh = document.createElement('th');
  cornerTh.className = 'grid-header-corner';
  cornerTh.textContent = 'Day / Time';
  headerRow.appendChild(cornerTh);

  // 16 Time Slot Headers
  for (let s = 0; s < TOTAL_SLOTS; s++) {
    const slotTh = document.createElement('th');
    slotTh.className = 'grid-header-slot';
    slotTh.innerHTML = `
      <span class="slot-hour">${formatTimeSlotRange(s, 1)}</span>
      <span class="slot-label">Slot ${s}</span>
    `;
    headerRow.appendChild(slotTh);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // 2. Table Body (Tbody) - 5 Day Rows
  const tbody = document.createElement('tbody');

  for (let d = 0; d < DAYS.length; d++) {
    const tr = document.createElement('tr');
    tr.className = 'grid-day-row';

    // Day Label Column Header
    const dayTh = document.createElement('th');
    dayTh.className = 'grid-day-label';
    dayTh.innerHTML = `
      <span>${DAYS[d]}</span>
      <span class="day-sub">Day ${d}</span>
    `;
    tr.appendChild(dayTh);

    // Group subjects starting on this day by assignedTime
    const subjectsOnDay = subjects.filter(
      (s) =>
        s.assignedDay === d &&
        s.assignedTime !== null &&
        s.assignedTime !== undefined &&
        s.assignedTime >= 0
    );

    const subjectsBySlot = {};
    subjectsOnDay.forEach((sub) => {
      const slot = Number(sub.assignedTime);
      if (!subjectsBySlot[slot]) {
        subjectsBySlot[slot] = [];
      }
      subjectsBySlot[slot].push(sub);
    });

    // Render cells for slots 0 to 15, merging cells using colspan for hours > 1
    // and skipping empty <td> cells for the spanned hours.
    let t = 0;
    while (t < TOTAL_SLOTS) {
      const startingCourses = subjectsBySlot[t] || [];

      if (startingCourses.length > 0) {
        // Multi-hour spanning: calculate span based on subject duration
        const rawHours = Math.max(...startingCourses.map((c) => c.hours || 1));
        const spanHours = Math.min(rawHours, TOTAL_SLOTS - t);

        const td = document.createElement('td');
        td.className = 'grid-slot-cell occupied';
        if (spanHours > 1) {
          td.colSpan = spanHours;
        }
        td.dataset.day = d;
        td.dataset.time = t;

        // HTML5 Drag and Drop listeners on cell
        td.addEventListener('dragover', handleDragOver);
        td.addEventListener('dragleave', handleDragLeave);
        td.addEventListener('drop', handleDrop);

        // Append cards for all courses starting in this slot
        startingCourses.forEach((course) => {
          const card = createCourseCard(course, cardMode);
          td.appendChild(card);
        });

        tr.appendChild(td);

        // Advance t by spanHours, skipping empty <td> cells for the spanned hours
        t += spanHours;
      } else {
        // Empty slot cell
        const td = document.createElement('td');
        td.className = 'grid-slot-cell empty-slot';
        td.dataset.day = d;
        td.dataset.time = t;

        // HTML5 Drag and Drop listeners on empty cell
        td.addEventListener('dragover', handleDragOver);
        td.addEventListener('dragleave', handleDragLeave);
        td.addEventListener('drop', handleDrop);

        tr.appendChild(td);
        t += 1;
      }
    }

    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  targetGridEl.appendChild(table);
}

/**
 * Creates an interactive course card DOM element.
 * For locked subjects (isLocked === true):
 * - Sets draggable="false"
 * - Adds a visual lock icon (🔒)
 * - Adds CSS class 'is-locked'
 * - Blocks dragstart events so locked yellow blocks cannot be dragged
 *
 * @param {Object} course
 * @param {'year'|'teacher'} [cardMode=viewMode]
 * @returns {HTMLElement}
 */
function createCourseCard(course, cardMode = viewMode) {
  const card = document.createElement('div');
  const isLocked = Boolean(course.isLocked);
  const isCompulsory = course.courseType === 'Compulsory' || isLocked;

  card.className = `course-card ${isCompulsory ? 'compulsory' : 'department'} ${isLocked ? 'is-locked' : ''}`;
  card.id = `card-${cardMode}-${course.courseId}-${course.section}`;

  // Prevent dragging locked subjects (yellow cards)
  if (isLocked) {
    card.draggable = false;
    card.setAttribute('draggable', 'false');
  } else {
    card.draggable = true;
    card.setAttribute('draggable', 'true');
  }

  const hours = course.hours || 1;
  const timeRangeFormatted = formatTimeSlotRange(course.assignedTime, hours);

  const teachersDisplay =
    Array.isArray(course.coTeachers) && course.coTeachers.length > 0
      ? `${course.teacherId}, ${course.coTeachers.join(', ')}`
      : course.teacherId;

  const secondaryTag =
    cardMode === 'teacher'
      ? `<span class="teacher-info">🎓 Year ${course.yearLevel}</span>`
      : `<span class="teacher-info">👤 ${teachersDisplay}</span>`;

  const lockIconHtml = isLocked
    ? `<span class="lock-indicator" title="Locked Compulsory Course">🔒</span>`
    : '';

  card.innerHTML = `
    <div class="card-top">
      <div class="card-id-wrapper">
        ${lockIconHtml}
        <span class="course-id">${course.courseId}</span>
      </div>
      <span class="section-tag">Sec ${course.section}</span>
    </div>
    <div class="course-name" title="${course.courseName}">${course.courseName}</div>
    <div class="card-bottom">
      <span class="time-info">⏰ ${timeRangeFormatted}</span>
      ${secondaryTag}
    </div>
  `;

  // Dragstart listener: strictly block locked subjects
  card.addEventListener('dragstart', (e) => {
    if (course.isLocked) {
      e.preventDefault();
      return false;
    }
    draggedCourseData = {
      courseId: course.courseId,
      section: course.section,
      hours: course.hours,
      currentDay: course.assignedDay,
      currentTime: course.assignedTime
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

  const cell = this.closest('.grid-slot-cell') || this;
  const targetDay = parseInt(cell.dataset.day, 10);
  const targetTime = parseInt(cell.dataset.time, 10);

  if (isNaN(targetDay) || isNaN(targetTime)) return;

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
        newStartTime: targetTime
      })
    });

    const result = await response.json();

    if (result.success && result.valid) {
      const actionVerb = draggedCourseData.fromUnscheduled ? 'Scheduled' : 'Moved';
      showNotification(
        'success',
        `${actionVerb} ${draggedCourseData.courseId} (Sec ${draggedCourseData.section}) to ${DAYS[targetDay]} (${formatTimeSlotRange(targetTime, draggedCourseData.hours)}).`
      );
      // Reload updated schedule(s) + unscheduled drawer and auto-save workspace snapshot to localStorage
      refreshCurrentView();
      autoSaveWorkspaceToLocalStorage();
    } else {
      // Collision detected -> Alert user and revert card
      const errorMsg = result.error || result.message || 'Collision detected!';
      showNotification(
        'danger',
        `⚠️ Move Rejected: ${errorMsg} (Reverting card back to original slot).`
      );
      refreshCurrentView();
    }
  } catch (err) {
    showNotification('danger', `Server error during move: ${err.message}`);
    refreshCurrentView();
  } finally {
    draggedCourseData = null;
  }
}

/**
 * Handles the Auto-Schedule button click with teacher filter support.
 */
async function handleAutoSchedule() {
  const originalText = autoScheduleBtn.innerHTML;
  autoScheduleBtn.disabled = true;
  autoScheduleBtn.innerHTML = '<span class="btn-icon">⏳</span> Scheduling...';

  const selected = Array.from(selectedTeacherIds);
  const payload = {};

  if (selected.length > 0 && selected.length < allTeachers.length) {
    payload.teacherIds = selected;
  } else if (selected.length === allTeachers.length || selected.length === 0) {
    payload.teacherIds = []; // Empty schedules all
  }

  try {
    const res = await fetch('/api/schedule/auto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      showNotification('success', 'Automated schedule solved and BST indexed with zero collisions!');
      refreshCurrentView();
      autoSaveWorkspaceToLocalStorage();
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
        const timeFormatted =
          sec.assignedTime !== null
            ? formatTimeSlotRange(sec.assignedTime, sec.hours)
            : 'N/A';
        const lockBadge = sec.isLocked ? '<span class="badge badge-compulsory">🔒 Locked</span>' : '<span class="badge badge-department">Auto</span>';

        html += `
          <div class="search-item">
            <div>
              <strong>Section ${sec.section}</strong> (Year ${sec.yearLevel}) - ${sec.hours} Hours ${lockBadge}
              <div style="font-size: 0.75rem; color: #64748b; margin-top: 0.2rem;">
                Day: <strong>${dayName}</strong> | Time: <strong>${timeFormatted}</strong> | Teacher: <strong>${sec.teacherId}</strong>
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
  switchViewMode('year');
  const tab = document.querySelector(`.tab-btn[data-year="${year}"]`);
  if (tab) {
    tab.click();
    searchResultModal.classList.add('hidden');
  }
};

/**
 * Updates visibility of the "Restore Auto-Save" button based on localStorage content.
 */
function updateRestoreLocalButtonVisibility() {
  if (!restoreLocalWorkspaceBtn) return;
  try {
    const saved = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (saved) {
      restoreLocalWorkspaceBtn.classList.remove('hidden');
    } else {
      restoreLocalWorkspaceBtn.classList.add('hidden');
    }
  } catch {
    restoreLocalWorkspaceBtn.classList.add('hidden');
  }
}

/**
 * Silently saves the latest workspace state (subjects, assignments, locks, bitmasks) to localStorage.
 */
async function autoSaveWorkspaceToLocalStorage() {
  try {
    const res = await fetch('/api/workspace/export');
    if (!res.ok) return null;
    const workspace = await res.json();
    workspace.uiState = {
      viewMode,
      currentYear,
      currentTeacherId
    };
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    updateRestoreLocalButtonVisibility();
    return workspace;
  } catch (err) {
    console.warn('Auto-save to localStorage skipped:', err);
    return null;
  }
}

/**
 * Handles exporting the currently viewed timetable (by Year or by Teacher) to CSV.
 */
function handleExportCSV() {
  let exportUrl = `/api/export/csv/${currentYear}`;
  let filename = `timetable_year_${currentYear}.csv`;
  let label = `Year ${currentYear}`;

  if (viewMode === 'teacher' && currentTeacherId) {
    exportUrl = `/api/export/csv/teacher/${encodeURIComponent(currentTeacherId)}`;
    filename = `timetable_teacher_${currentTeacherId.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    label = `Teacher ${currentTeacherId}`;
  }

  showNotification('success', `Exporting ${label} timetable as ${filename}...`);
  const link = document.createElement('a');
  link.href = exportUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Handles opening the browser Print / Save PDF dialog with Landscape A4 print styling.
 */
function handlePrintPDF() {
  window.print();
}

/**
 * Handles saving the full workspace (subjects, assignments, locks, bitmasks):
 * downloads as `workspace.json` AND auto-saves to `localStorage`.
 */
async function handleSaveWorkspace() {
  try {
    const workspace = await autoSaveWorkspaceToLocalStorage();
    if (!workspace) {
      showNotification('danger', 'Failed to export workspace snapshot from server.');
      return;
    }

    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'workspace.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showNotification(
      'success',
      `Workspace saved (${workspace.totalSubjects} subjects) to workspace.json & browser localStorage.`
    );
  } catch (err) {
    showNotification('danger', `Error saving workspace: ${err.message}`);
  }
}

/**
 * Sends a workspace JSON payload to POST /api/workspace/load and rebuilds bitmasks, BST, and UI.
 *
 * @param {Object} workspaceObj
 * @param {string} [sourceLabel='workspace']
 */
async function restoreWorkspacePayload(workspaceObj, sourceLabel = 'workspace.json') {
  const res = await fetch('/api/workspace/load', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(workspaceObj)
  });
  const data = await res.json();

  if (!data.success) {
    showNotification('danger', data.error || 'Failed to restore workspace.');
    return;
  }

  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspaceObj));
    updateRestoreLocalButtonVisibility();
  } catch {}

  await fetchDatasetStatus();
  await fetchTeachers();
  await fetchConstraints();

  if (workspaceObj.uiState) {
    if (workspaceObj.uiState.currentYear) {
      currentYear = Number(workspaceObj.uiState.currentYear);
      tabButtons.forEach((btn) => {
        btn.classList.toggle('active', parseInt(btn.dataset.year, 10) === currentYear);
      });
    }
    if (workspaceObj.uiState.currentTeacherId) {
      currentTeacherId = workspaceObj.uiState.currentTeacherId;
    }
    if (workspaceObj.uiState.viewMode === 'teacher' && currentTeacherId) {
      switchViewMode('teacher');
    } else {
      switchViewMode('year');
    }
  } else {
    refreshCurrentView();
  }

  showNotification(
    'success',
    `Restored ${sourceLabel} (${data.totalSubjects} subjects, ${data.scheduledCount} scheduled) with rebuilt BigInt bitmasks & BST!`
  );
}

/**
 * Handles loading a workspace `.json` file selected by the user via POST /api/workspace/load.
 */
async function handleLoadWorkspaceFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  try {
    const rawText = await file.text();
    const parsed = JSON.parse(rawText);
    await restoreWorkspacePayload(parsed, file.name || 'workspace.json');
  } catch (err) {
    showNotification('danger', `Invalid workspace JSON file: ${err.message}`);
  } finally {
    e.target.value = '';
  }
}

/**
 * Restores the auto-saved workspace from browser localStorage via POST /api/workspace/load.
 */
async function handleRestoreLocalWorkspace() {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      showNotification('danger', 'No auto-saved workspace found in browser localStorage.');
      return;
    }
    const parsed = JSON.parse(raw);
    await restoreWorkspacePayload(parsed, 'browser localStorage');
  } catch (err) {
    showNotification('danger', `Failed to restore localStorage workspace: ${err.message}`);
  }
}

/**
 * Handles the top Data Import Bar "Upload & Load Data" button via POST /api/upload.
 */
async function handleBarUploadAndLoad() {
  setCsvValidationError(null);

  const hasTeachers =
    barTeachersCsvInput && barTeachersCsvInput.files && barTeachersCsvInput.files.length > 0;
  const hasSubjects =
    barSubjectsCsvInput && barSubjectsCsvInput.files && barSubjectsCsvInput.files.length > 0;

  if (!hasTeachers && !hasSubjects) {
    const msg = 'Please choose a teachers.csv and/or subjects.csv file before clicking Upload & Load Data.';
    setCsvValidationError(msg);
    showNotification('danger', msg);
    return;
  }

  const originalHtml = barUploadLoadBtn.innerHTML;
  barUploadLoadBtn.disabled = true;
  barUploadLoadBtn.innerHTML = '<span class="btn-icon">⏳</span> Uploading & Validating...';

  try {
    const formData = new FormData();
    if (hasTeachers) {
      formData.append('teachers', barTeachersCsvInput.files[0]);
    }
    if (hasSubjects) {
      formData.append('subjects', barSubjectsCsvInput.files[0]);
    }

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      const errMsg = data.error || 'CSV validation failed.';
      setCsvValidationError(errMsg);
      showNotification('danger', `Upload rejected: ${errMsg}`);
      return;
    }

    setCsvValidationError(null);
    await fetchDatasetStatus();
    await fetchTeachers();
    await loadUnscheduledSubjects();
    refreshCurrentView();
    autoSaveWorkspaceToLocalStorage();
    if (dataImportBar) dataImportBar.classList.add('collapsed');

    showNotification(
      'success',
      `Loaded dataset successfully (Teachers: ${datasetState.teachersRecordsCount || datasetState.uniqueTeachersCount}, Subjects: ${datasetState.totalSubjects})!`
    );
  } catch (err) {
    setCsvValidationError(err.message);
    showNotification('danger', `Network error during upload: ${err.message}`);
  } finally {
    barUploadLoadBtn.disabled = false;
    barUploadLoadBtn.innerHTML = originalHtml;
  }
}

/**
 * Uploads selected subjects.csv and/or teachers.csv from the modal via POST /api/upload,
 * dynamically reloading the scheduler state, teachers filter, and timetable view without restarting.
 *
 * @param {'subjects'|'teachers'|'both'} mode
 */
async function handleUploadViaApi(mode = 'both') {
  const hasSubjects =
    (mode === 'subjects' || mode === 'both') &&
    subjectsFileInput &&
    subjectsFileInput.files &&
    subjectsFileInput.files.length > 0;
  const hasTeachers =
    (mode === 'teachers' || mode === 'both') &&
    teachersFileInput &&
    teachersFileInput.files &&
    teachersFileInput.files.length > 0;

  if (mode === 'subjects' && !hasSubjects) {
    subjectsUploadStatus.className = 'upload-status-text error';
    subjectsUploadStatus.textContent = 'Please choose a subjects .csv file first.';
    return;
  }

  if (mode === 'teachers' && !hasTeachers) {
    teachersUploadStatus.className = 'upload-status-text error';
    teachersUploadStatus.textContent = 'Please choose a teachers .csv file first.';
    return;
  }

  if (mode === 'both' && !hasSubjects && !hasTeachers) {
    subjectsUploadStatus.className = 'upload-status-text error';
    subjectsUploadStatus.textContent = 'Please select at least one .csv file to upload.';
    return;
  }

  try {
    const formData = new FormData();
    if (hasSubjects) {
      subjectsUploadStatus.className = 'upload-status-text';
      subjectsUploadStatus.textContent = 'Uploading & reloading subjects CSV...';
      formData.append('subjects', subjectsFileInput.files[0]);
    }
    if (hasTeachers) {
      teachersUploadStatus.className = 'upload-status-text';
      teachersUploadStatus.textContent = 'Uploading & reloading teachers CSV...';
      formData.append('teachers', teachersFileInput.files[0]);
    }

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();

    if (data.success) {
      if (hasSubjects) {
        subjectsUploadStatus.className = 'upload-status-text success';
        subjectsUploadStatus.textContent = `✓ Reloaded (${data.subjectsRecordsCount} courses, ${data.totalSubjects} sections).`;
      }
      if (hasTeachers) {
        teachersUploadStatus.className = 'upload-status-text success';
        teachersUploadStatus.textContent = `✓ Reloaded (${data.teachersRecordsCount} teacher blocks).`;
      }

      setCsvValidationError(null);
      await fetchDatasetStatus();
      await fetchTeachers();
      refreshCurrentView();
      autoSaveWorkspaceToLocalStorage();
      showNotification('success', 'CSV dataset uploaded and scheduler state reloaded dynamically!');
    } else {
      const msg = data.error || 'Upload failed.';
      setCsvValidationError(msg);
      if (hasSubjects) {
        subjectsUploadStatus.className = 'upload-status-text error';
        subjectsUploadStatus.textContent = `Upload error: ${msg}`;
      }
      if (hasTeachers) {
        teachersUploadStatus.className = 'upload-status-text error';
        teachersUploadStatus.textContent = `Upload error: ${msg}`;
      }
      showNotification('danger', msg);
    }
  } catch (err) {
    if (hasSubjects) {
      subjectsUploadStatus.className = 'upload-status-text error';
      subjectsUploadStatus.textContent = `Upload failed: ${err.message}`;
    }
    if (hasTeachers) {
      teachersUploadStatus.className = 'upload-status-text error';
      teachersUploadStatus.textContent = `Upload failed: ${err.message}`;
    }
    showNotification('danger', `Upload failed: ${err.message}`);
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
      autoSaveWorkspaceToLocalStorage();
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
      autoSaveWorkspaceToLocalStorage();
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
      const timeStr = formatTimeSlotRange(s.startTime, s.hours || 1);
      html += `
        <span class="constraint-pill subject-pill" title="Locked Compulsory Course">
          🔒 <strong>${s.courseId}</strong> Sec ${s.section} | Y${s.yearLevel} ${dayName} ${timeStr}
        </span>
      `;
    });

    teachers.forEach((t) => {
      const dayName = DAYS[t.day] || `Day ${t.day}`;
      const timeStr = formatTimeSlotRange(t.startTime, t.hours || 1);
      html += `
        <span class="constraint-pill teacher-pill" title="Blocked Teacher Time">
          🚫 <strong>${t.teacherId}</strong> | ${dayName} ${timeStr}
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
