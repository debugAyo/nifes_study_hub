/* ══════════════════════════════════════════════════
   NIFES Study Hub — Main Application (UI Layer)
   ══════════════════════════════════════════════════ */

/* ─── Password Toggle ─────────────────────────────── */
function togglePasswordVisibility(inputId, btn) {
  var input = document.getElementById(inputId);
  if (!input) return;
  var isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  var svg = btn.querySelector('svg');
  if (svg) {
    svg.innerHTML = isPassword
      ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
      : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
  }
}

/* ─── Sanitize ────────────────────────────────────── */
function sanitize(str) {
  if (!str) return '';
  var div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

/* ─── Loading Helpers ────────────────────────────── */
function showPageLoading() {
  var el = document.getElementById('loadingOverlay');
  if (el) el.classList.remove('hidden');
}

function hidePageLoading() {
  var el = document.getElementById('loadingOverlay');
  if (el) el.classList.add('hidden');
}

function showContainerLoading(containerId) {
  var el = document.getElementById(containerId);
  if (el) el.innerHTML = '<div class="loading"><div class="spinner"></div><span>Loading…</span></div>';
}

/* ─── State ──────────────────────────────────────── */
var questions = [];
var materials = [];
var currentLevel = '';
var searchVisible = false;
var studyModeActive = false;
var currentUser = null;
var currentUserRole = 'user';
var currentUserProfile = null;
var currentProfileFilter = 'all';
var currentProfileSort = 'newest';
var currentProfileSearch = '';
var bookmarkedIds = {};
var bookmarkFilterActive = false;
var pqPage = 1;
var perPage = 20;

var quizQuestions = [];
var quizIndex = 0;
var quizScore = 0;
var quizSelectedOption = '';
var quizMissed = [];
var quizTotal = 0;
var quizActive = false;
var quizMode = 'exam'; // 'exam' | 'practice'
var quizDurationMins = 15;
var quizTimeLeft = 0;
var quizTimerId = null;
var quizUserAnswers = []; // [qIndex] -> 'A' | 'B' | 'C' | 'D' | null
var quizFlagged = []; // [qIndex] -> boolean
var quizStartTime = 0;
var quizEndTime = 0;
var currentReviewFilter = 'all';
var deferredPWAInstallPrompt = null;

/* ─── Session Idle Timeout (Security) ────────────── */
var SESSION_IDLE_MS = 15 * 60 * 1000; // 15 minutes
var _idleTimerId = null;
var _idleListenersAttached = false;
var _lastIdleReset = 0;

function resetIdleTimer() {
  if (!currentUser) return;
  var now = Date.now();
  // Throttle mousemove/scroll resets to at most once every 5 seconds
  if (now - _lastIdleReset < 5000 && _idleTimerId) return;
  _lastIdleReset = now;
  if (_idleTimerId) clearTimeout(_idleTimerId);
  _idleTimerId = setTimeout(handleIdleTimeout, SESSION_IDLE_MS);
}

function startIdleTimer() {
  if (!currentUser) return;
  if (!_idleListenersAttached) {
    ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(function(evt) {
      window.addEventListener(evt, resetIdleTimer, { passive: true });
    });
    _idleListenersAttached = true;
  }
  _lastIdleReset = 0;
  resetIdleTimer();
}

function stopIdleTimer() {
  if (_idleTimerId) {
    clearTimeout(_idleTimerId);
    _idleTimerId = null;
  }
}

async function handleIdleTimeout() {
  stopIdleTimer();
  if (!currentUser) return;
  await dbSignOut();
  currentUser = null;
  currentUserProfile = null;
  currentUserRole = 'user';
  bookmarkedIds = {};
  updateAuthUI();
  showAuthPage();
  var errEl = document.getElementById('authError');
  if (errEl) {
    errEl.textContent = 'Your session expired after 15 minutes of inactivity. Please sign in again.';
    errEl.classList.add('show');
  }
  showToast('error', 'Session timed out due to inactivity.');
}

/* ─── Init ────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async function() {
  initSupabase(SUPABASE_URL, SUPABASE_ANON_KEY);

  // 1. Service Worker Registration (PWA Offline Capability)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(function(reg) {
      console.log('[PWA] Service Worker registered:', reg.scope);
    }).catch(function(err) {
      console.warn('[PWA] Service Worker registration failed:', err);
    });
  }

  // 2. Real-Time Network Status Indicator
  function updateNetworkStatus() {
    var badge = document.getElementById('networkStatusBadge');
    if (!badge) return;
    if (navigator.onLine) {
      badge.className = 'network-badge online';
      var textEl = badge.querySelector('.network-text');
      if (textEl) textEl.textContent = 'Online';
      badge.title = 'Connected to network';
    } else {
      badge.className = 'network-badge offline';
      var textEl = badge.querySelector('.network-text');
      if (textEl) textEl.textContent = 'Offline';
      badge.title = 'Offline: Local cached questions & study tools are active';
      showToast('info', 'Working in Offline Mode. Local study questions and tools are available.');
    }
  }
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  updateNetworkStatus();

  // 3. PWA Install Prompt Listener
  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    deferredPWAInstallPrompt = e;
    var btn = document.getElementById('pwaInstallBtn');
    if (btn) btn.style.display = 'inline-flex';
  });

  // Security & state hygiene: purge any legacy guest mode flag from previous versions
  localStorage.removeItem('nifes_guest_mode');

  // Detect if browser is returning from OAuth callback
  var hasOAuthPayload = (window.location.hash && (window.location.hash.includes('access_token') || window.location.hash.includes('refresh_token'))) ||
                        (window.location.search && window.location.search.includes('code='));

  if (hasOAuthPayload) {
    showPageLoading();
  }

  // Handle OAuth callback errors in URL hash or search params (e.g. Google auth canceled or rejected)
  var authErrSource = (window.location.hash && window.location.hash.includes('error_description'))
    ? window.location.hash.replace('#', '?')
    : (window.location.search && window.location.search.includes('error_description'))
      ? window.location.search
      : null;

  if (authErrSource) {
    try {
      var hashParams = new URLSearchParams(authErrSource);
      var errMsg = hashParams.get('error_description') || 'Google authentication was not completed.';
      var cleanErr = decodeURIComponent(errMsg).replace(/\+/g, ' ');
      var errBox = document.getElementById('authError');
      if (errBox) {
        errBox.textContent = cleanErr;
        errBox.classList.add('show');
      }
      history.replaceState(null, null, window.location.pathname);
    } catch (e) {}
  }

  var authResolved = false;

  initTheme();

  dbOnAuthChange(function(event, session) {
    currentUser = session?.user || null;
    updateAuthUI();
    if (currentUser) {
      authResolved = true;
      // Avoid re-triggering full app hydration on background token refreshes
      if (event === 'TOKEN_REFRESHED' && _appBooted) return;
      hideAuthPage();
      // Clean up OAuth hash & search tokens from browser address bar
      if (window.location.hash || window.location.search) {
        try {
          history.replaceState(null, null, window.location.pathname);
        } catch (e) {}
      }
    } else {
      _appBooted = false;
      if (!hasOAuthPayload) {
        showAuthPage();
      }
    }
  });

  // Fast local session read (<5ms) instead of blocking on a network auth round-trip
  currentUser = await dbGetSessionUser();

  updateAuthUI();

  if (window.location.hash === '#signup') {
    switchAuthTab('signup');
  } else if (window.location.hash === '#signin') {
    switchAuthTab('signin');
  }

  if (currentUser) {
    authResolved = true;
    hideAuthPage();
  } else if (!hasOAuthPayload) {
    showAuthPage();
  } else {
    // Safety fallback: if OAuth payload was present but no user is found after 5s
    setTimeout(function() {
      if (!authResolved && !currentUser) {
        hidePageLoading();
        showAuthPage();
        var errEl = document.getElementById('authError');
        if (errEl) {
          errEl.textContent = 'Google authentication timed out. Please try signing in again.';
          errEl.classList.add('show');
        }
      }
    }, 5000);
  }
});

/* ─── Data Loading & Fast Local Cache ─────────────── */
var _appBooted = false;
var _hydratingData = false;

function withTimeout(promise, ms) {
  return new Promise(function(resolve) {
    var settled = false;
    var timer = setTimeout(function() {
      if (!settled) { settled = true; resolve({ success: false, timeout: true }); }
    }, ms || 8000);
    Promise.resolve(promise).then(function(val) {
      if (!settled) { settled = true; clearTimeout(timer); resolve(val); }
    }).catch(function(err) {
      if (!settled) { settled = true; clearTimeout(timer); resolve({ success: false, error: err?.message }); }
    });
  });
}

function hydrateFromLocalCache() {
  try {
    var cachedQ = localStorage.getItem('nifes_cache_questions');
    if (cachedQ) {
      var parsedQ = JSON.parse(cachedQ);
      if (Array.isArray(parsedQ) && parsedQ.length) questions = parsedQ;
    }
    var cachedM = localStorage.getItem('nifes_cache_materials');
    if (cachedM) {
      var parsedM = JSON.parse(cachedM);
      if (Array.isArray(parsedM)) materials = parsedM;
    }
    if (currentUser) {
      var cachedP = localStorage.getItem('nifes_cache_profile_' + currentUser.id);
      if (cachedP) {
        var parsedP = JSON.parse(cachedP);
        if (parsedP && parsedP.id === currentUser.id) {
          currentUserProfile = parsedP;
          currentUserRole = parsedP.role || 'user';
        }
      }
    }
  } catch (e) {}
  if (!questions.length && typeof SEED_QUESTIONS !== 'undefined' && SEED_QUESTIONS.length) {
    questions = SEED_QUESTIONS;
  }
}

async function loadAllData() {
  try {
    var results = await Promise.all([
      withTimeout(dbFetchQuestions(), 8000),
      withTimeout(dbFetchMaterials(), 8000)
    ]);
    if (results[0] && results[0].success && results[0].data && results[0].data.length) {
      questions = results[0].data;
      try { localStorage.setItem('nifes_cache_questions', JSON.stringify(questions.slice(0, 250))); } catch (e) {}
    } else if (!questions.length) {
      questions = (typeof SEED_QUESTIONS !== 'undefined' && SEED_QUESTIONS.length) ? SEED_QUESTIONS : [];
    }
    if (results[1] && results[1].success && results[1].data) {
      materials = results[1].data;
      try { localStorage.setItem('nifes_cache_materials', JSON.stringify(materials.slice(0, 100))); } catch (e) {}
    }
  } catch (err) {
    console.error('Error in loadAllData:', err);
    if (!questions.length && typeof SEED_QUESTIONS !== 'undefined') questions = SEED_QUESTIONS;
  }
}

async function refreshQuestions() {
  var res = await dbFetchQuestions();
  if (res.success) questions = res.data;
}

async function refreshMaterials() {
  var res = await dbFetchMaterials();
  if (res.success) materials = res.data;
}

/* ─── Navigation ──────────────────────────────────── */
function navigate(view) {
  if (view === 'admin' && currentUserRole !== 'admin' && currentUserRole !== 'superuser') {
    showToast('error', 'Access denied: Admin privileges required.');
    view = 'dashboard';
  }
  document.querySelectorAll('.view').forEach(function(v) { v.classList.remove('active'); });
  var el = document.getElementById('view-' + view);
  if (el) el.classList.add('active');

  document.querySelectorAll('.nav-item, .nav-level-item, .mobile-nav-item').forEach(function(n) { n.classList.remove('active'); });
  var navEl = document.getElementById('nav-' + view);
  var mobEl = document.getElementById('mob-' + view);
  if (navEl) navEl.classList.add('active');
  if (mobEl) mobEl.classList.add('active');

  searchVisible = false;
  var sw = document.getElementById('searchWrap');
  if (sw) sw.style.display = 'none';

  if (view === 'dashboard') renderDashboard();
  if (view === 'practice') initPracticeView();
  if (view === 'pomodoro') initPomodoroView();
  if (view === 'calculator') initCalculatorView();
  if (view === 'cgpa') initCGPAView();
  if (view === 'materials') renderMaterialsView();
  if (view === 'profile') renderProfileView();
  if (view === 'admin') renderAdminView();
  updateBadges();
}

/* ─── Level-Tailored Access Helpers ───────────────── */
function isAdminUser() {
  return currentUserRole === 'admin' || currentUserRole === 'superuser';
}

function getUserLevel() {
  return String(currentUserProfile?.level || currentUser?.user_metadata?.level || '100');
}

function canAccessLevel(level) {
  if (!level) return true;
  if (isAdminUser()) return true;
  var lvlStr = String(level);
  if (lvlStr === getUserLevel()) return true;
  var allowed = currentUserProfile?.allowed_levels;
  if (Array.isArray(allowed) && allowed.map(String).includes(lvlStr)) return true;
  return false;
}

function getAccessibleQuestions() {
  if (isAdminUser()) return questions;
  return questions.filter(function(q) { return canAccessLevel(q.level); });
}

function getAccessibleMaterials() {
  if (isAdminUser()) return materials;
  return materials.filter(function(m) { return canAccessLevel(m.level); });
}

function updateLevelLocksUI() {
  ['100', '200', '300', '400', '500'].forEach(function(l) {
    var navBtn = document.getElementById('nav-' + l);
    var mobBtn = document.getElementById('mob-' + l);
    var allowed = canAccessLevel(l);
    if (navBtn) {
      navBtn.classList.toggle('nav-level-locked', !allowed);
      navBtn.title = allowed ? (l + ' Level Past Questions') : (l + ' Level requires Admin approval');
    }
    if (mobBtn) {
      mobBtn.classList.toggle('nav-level-locked', !allowed);
    }
  });
}

function navigatePQ(level) {
  if (!canAccessLevel(level)) {
    showToast('error', level + ' Level archive requires Admin approval. You are currently registered in ' + getUserLevel() + ' Level.');
    return;
  }
  currentLevel = level;
  pqPage = 1;
  navigate('pq');
  var navEl = document.getElementById('nav-' + level);
  var mobEl = document.getElementById('mob-' + level);
  if (navEl) navEl.classList.add('active');
  if (mobEl) mobEl.classList.add('active');
  document.getElementById('pq-title').textContent = level + ' Level Past Questions';
  var count = questions.filter(function(q) { return q.level === level; }).length;
  document.getElementById('pq-subtitle').textContent = count + ' question' + (count !== 1 ? 's' : '') + ' available';
  populateFilters(level);
  renderPQList();
  renderLevelMaterials(level);
}

/* ─── Form Validation ──────────────────────────────── */
function validateField(el) {
  if (!el) return;
  el.classList.remove('success', 'error');
  if (el.checkValidity()) el.classList.add('success');
  else el.classList.add('error');
}
function resetFieldValidation(el) {
  if (!el) return;
  el.classList.remove('error', 'success');
}

/* ─── Effective Avatar Helper ─────────────────────── */
function getEffectiveAvatarUrl() {
  if (!currentUser) return null;
  return currentUserProfile?.avatar_url ||
         currentUser.user_metadata?.avatar_url ||
         currentUser.user_metadata?.picture ||
         localStorage.getItem('nifes_avatar_' + currentUser.id) ||
         null;
}

/* ─── Auth UI ─────────────────────────────────────── */
function updateAuthUI() {
  var container = document.getElementById('authContainer');
  if (document.body) {
    document.body.setAttribute('data-user-role', currentUser ? (currentUserRole || 'user') : 'guest');
  }
  if (!container) return;
  if (currentUser) {
    var name = currentUserProfile?.full_name || currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'User';
    var initial = name.charAt(0).toUpperCase();
    var safeName = sanitize(name);
    var avatarUrl = getEffectiveAvatarUrl();
    var avatarHtml = avatarUrl
      ? '<img src="' + sanitize(avatarUrl) + '" alt="' + safeName + '" onerror="this.remove();">'
      : sanitize(initial);

    var adminLink = currentUserRole === 'admin' || currentUserRole === 'superuser'
      ? '<button onclick="navigate(\'admin\');toggleUserMenu()">Admin Panel</button>' : '';

    container.innerHTML = '<div class="user-badge" onclick="toggleUserMenu()" title="Account Options">' +
      '<div class="user-avatar">' + avatarHtml + '</div>' +
      '<span class="user-name">' + safeName + '</span></div>' +
      '<div class="user-dropdown" id="userDropdown">' +
      '<button onclick="navigate(\'profile\');toggleUserMenu()">My Profile</button>' +
      adminLink +
      '<button onclick="handleSignOut()">Sign Out</button></div>';
  } else {
    container.innerHTML = '<button class="auth-btn" onclick="closeAuthModal()">Sign In</button>';
  }
}

function toggleUserMenu() {
  var el = document.getElementById('userDropdown');
  if (el) el.classList.toggle('show');
}

async function handleSignOut() {
  stopIdleTimer();
  localStorage.removeItem('nifes_guest_mode');
  await dbSignOut();
  currentUser = null;
  currentUserProfile = null;
  currentUserRole = 'user';
  bookmarkedIds = {};
  updateAuthUI();
  var el = document.getElementById('userDropdown');
  if (el) el.classList.remove('show');
  window.location.href = '/';
}

function showAuthPage() {
  stopIdleTimer();
  document.getElementById('authPage').classList.remove('hidden');
  document.getElementById('appContainer').style.display = 'none';
  switchAuthTab('signin');
}

async function hideAuthPage() {
  if (_hydratingData) return;
  _hydratingData = true;
  try {
    document.getElementById('authPage').classList.add('hidden');
    document.getElementById('appContainer').style.display = '';

    // 1. Instant paint from local cache / seed data — never block the UI behind a spinner!
    hydrateFromLocalCache();
    updateAuthUI();
    var adminNav = document.getElementById('navAdminSection');
    if (adminNav) adminNav.style.display = (currentUserRole === 'admin' || currentUserRole === 'superuser') ? '' : 'none';

    if (!_appBooted) {
      _appBooted = true;
      navigate('dashboard');
      updateBadges();
    }
    hidePageLoading();

    if (currentUser) {
      startIdleTimer();
    }

    // 2. Refresh profile, bookmarks, questions, and materials in PARALLEL in the background
    var tasks = [loadAllData()];
    if (currentUser) {
      tasks.push(withTimeout(dbGetProfile(currentUser.id), 8000));
      tasks.push(withTimeout(dbFetchBookmarks(currentUser.id), 8000));
    }

    var settled = await Promise.all(tasks);
    if (currentUser) {
      var pRes = settled[1];
      if (pRes && pRes.success && pRes.data) {
        currentUserProfile = pRes.data;
        currentUserRole = pRes.data.role || 'user';
        try { localStorage.setItem('nifes_cache_profile_' + currentUser.id, JSON.stringify(pRes.data)); } catch (e) {}
      }
      var bRes = settled[2];
      if (bRes && bRes.success && bRes.data) {
        bookmarkedIds = {};
        bRes.data.forEach(function(b) { bookmarkedIds[b.question_id] = true; });
      }
      updateAuthUI();
      if (adminNav) adminNav.style.display = (currentUserRole === 'admin' || currentUserRole === 'superuser') ? '' : 'none';
    }

    // Silently refresh active dashboard/badges with fresh server data
    updateBadges();
    var dashEl = document.getElementById('view-dashboard');
    if (dashEl && dashEl.classList.contains('active')) {
      renderDashboard();
    }
  } catch (err) {
    console.error('Error in hideAuthPage:', err);
  } finally {
    _hydratingData = false;
    hidePageLoading();
  }
}

function closeAuthModal() {
  window.location.href = '/';
}

/* ─── Scholar Profile & Moderation Ledger ─────────── */
function paintProfileUI() {
  if (!currentUser) return;

  var name = currentUserProfile?.full_name || currentUser.user_metadata?.full_name || currentUser.user_metadata?.name || currentUser.email?.split('@')[0] || 'Scholar';
  var initial = name.charAt(0).toUpperCase();
  var avatarUrl = getEffectiveAvatarUrl();

  var avatarContainer = document.getElementById('profileAvatarContainer');
  if (avatarContainer) {
    if (avatarUrl) {
      avatarContainer.innerHTML = '<img src="' + sanitize(avatarUrl) + '" id="profileAvatarImg" alt="Profile avatar" referrerpolicy="no-referrer" onerror="this.outerHTML=\'<div class=\\\'profile-avatar-circle\\\'>' + sanitize(initial) + '</div>\';">';
    } else {
      avatarContainer.innerHTML = '<div class="profile-avatar-circle" id="profileAvatarCircle">' + sanitize(initial) + '</div>';
    }
  }

  var uploadLabel = document.getElementById('avatarUploadBtnText');
  if (uploadLabel) {
    uploadLabel.textContent = avatarUrl ? 'Change Avatar' : 'Upload Avatar';
  }

  var btnReset = document.getElementById('btnResetAvatar');
  if (btnReset) {
    btnReset.style.display = avatarUrl ? 'inline-block' : 'none';
  }

  var nameInput = document.getElementById('profileFullNameInput');
  if (nameInput) nameInput.value = name;

  var emailDisplay = document.getElementById('profileEmailDisplay');
  if (emailDisplay) emailDisplay.value = currentUser.email || '';

  var deptInput = document.getElementById('profileDeptInput');
  if (deptInput) deptInput.value = currentUserProfile?.department || '';

  var userLvl = getUserLevel();
  var levelSelect = document.getElementById('profileLevelSelect');
  var levelHint = document.getElementById('profileLevelHint');
  var upgradeSection = document.getElementById('levelUpgradeSection');
  if (levelSelect) {
    levelSelect.value = userLvl;
    levelSelect.disabled = !isAdminUser();
    levelSelect.style.cursor = isAdminUser() ? '' : 'not-allowed';
    levelSelect.style.opacity = isAdminUser() ? '' : '0.8';
  }
  if (levelHint) {
    levelHint.textContent = isAdminUser()
      ? 'Admin privilege: you can switch your active level directly.'
      : 'Locked to ' + userLvl + ' Level. Submit a Level Upgrade Request below to change levels.';
  }
  if (upgradeSection) {
    upgradeSection.style.display = isAdminUser() ? 'none' : 'block';
  }

  // Show pending request badge if user has submitted one
  var statusBadge = document.getElementById('levelRequestStatusBadge');
  if (statusBadge) {
    try {
      var savedReq = localStorage.getItem('nifes_level_req_' + currentUser.id);
      if (savedReq) {
        var reqObj = JSON.parse(savedReq);
        if (reqObj && reqObj.requested_level && String(reqObj.requested_level) !== String(userLvl)) {
          statusBadge.textContent = 'Pending: ' + reqObj.requested_level + 'L';
          statusBadge.className = 'badge badge-amber';
          statusBadge.style.display = 'inline-flex';
        } else {
          statusBadge.style.display = 'none';
        }
      } else {
        statusBadge.style.display = 'none';
      }
    } catch (e) {}
  }

  var roleBadge = document.getElementById('profileRoleBadge');
  if (roleBadge) {
    var roleLabel = currentUserRole === 'superuser' ? 'Executive Superuser' : (currentUserRole === 'admin' ? 'Academic Admin' : 'Student Scholar');
    roleBadge.textContent = roleLabel;
    roleBadge.className = 'badge ' + (currentUserRole === 'user' ? 'badge-primary' : 'badge-amber');
  }

  var myQs = questions.filter(function(q) { return q.user_id === currentUser.id; });
  var approvedCount = myQs.filter(function(q) { return q.status === 'approved'; }).length;
  var pendingCount = myQs.filter(function(q) { return !q.status || q.status === 'pending'; }).length;
  var rejectedCount = myQs.filter(function(q) { return q.status === 'rejected'; }).length;

  var statTotal = document.getElementById('statProfileTotal');
  var statApp = document.getElementById('statProfileApproved');
  var statPend = document.getElementById('statProfilePending');
  var statRej = document.getElementById('statProfileRejected');

  if (statTotal) statTotal.textContent = myQs.length;
  if (statApp) statApp.textContent = approvedCount;
  if (statPend) statPend.textContent = pendingCount;
  if (statRej) statRej.textContent = rejectedCount;

  var fcAll = document.getElementById('filterCountAll');
  var fcApp = document.getElementById('filterCountApproved');
  var fcPend = document.getElementById('filterCountPending');
  var fcRej = document.getElementById('filterCountRejected');

  if (fcAll) fcAll.textContent = myQs.length;
  if (fcApp) fcApp.textContent = approvedCount;
  if (fcPend) fcPend.textContent = pendingCount;
  if (fcRej) fcRej.textContent = rejectedCount;

  renderProfileQuestions();
}

async function renderProfileView() {
  if (!currentUser) return;

  // 1. Paint immediately from memory/cache so avatar, name, and email show right away (never '?')
  paintProfileUI();

  // 2. Refresh latest profile from Supabase in the background
  var pRes = await withTimeout(dbGetProfile(currentUser.id), 6000);
  if (pRes && pRes.success && pRes.data) {
    currentUserProfile = pRes.data;
    if (pRes.data.role) currentUserRole = pRes.data.role;
    try { localStorage.setItem('nifes_cache_profile_' + currentUser.id, JSON.stringify(pRes.data)); } catch (e) {}
    paintProfileUI();
  }
}

async function handleSubmitLevelRequest(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!currentUser) return;

  var targetLevel = document.getElementById('reqTargetLevel')?.value;
  var reason = (document.getElementById('reqLevelReason')?.value || '').trim();
  var currentLvl = getUserLevel();

  if (!targetLevel) {
    showToast('error', 'Please select the level you are requesting.');
    return;
  }
  if (String(targetLevel) === String(currentLvl)) {
    showToast('error', 'You are already registered in ' + currentLvl + ' Level.');
    return;
  }
  if (!reason) {
    showToast('error', 'Please provide a brief reason for your request.');
    return;
  }

  var btn = document.getElementById('btnSubmitLevelReq');
  if (btn) { btn.disabled = true; btn.textContent = 'Submitting request…'; }

  var fullName = currentUserProfile?.full_name || currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Scholar';
  var res = await dbSubmitLevelRequest(currentUser.id, fullName, currentLvl, targetLevel, reason);

  if (btn) { btn.disabled = false; btn.textContent = 'Submit Level Upgrade Request'; }

  if (res && res.success) {
    try {
      localStorage.setItem('nifes_level_req_' + currentUser.id, JSON.stringify({
        current_level: currentLvl,
        requested_level: targetLevel,
        reason: reason,
        status: 'pending',
        created_at: new Date().toISOString()
      }));
    } catch (err) {}
    document.getElementById('levelUpgradeForm')?.reset();
    paintProfileUI();
    showToast('success', 'Level upgrade request (' + currentLvl + 'L → ' + targetLevel + 'L) submitted for Admin review!');
  } else {
    showToast('error', res?.error || 'Could not submit level upgrade request.');
  }
}

function setProfileFilter(filter) {
  currentProfileFilter = filter;
  document.querySelectorAll('#profileFilterPills .pill-filter').forEach(function(pill) {
    if (pill.getAttribute('data-filter') === filter) {
      pill.classList.add('active');
    } else {
      pill.classList.remove('active');
    }
  });
  renderProfileQuestions();
}

function handleProfileSort(sortVal) {
  currentProfileSort = sortVal;
  renderProfileQuestions();
}

function handleProfileSearch(searchVal) {
  currentProfileSearch = (searchVal || '').trim().toLowerCase();
  renderProfileQuestions();
}

function renderProfileQuestions() {
  if (!currentUser) return;
  var list = document.getElementById('myQuestionsList');
  if (!list) return;

  var myQs = questions.filter(function(q) { return q.user_id === currentUser.id; });

  if (currentProfileFilter === 'approved') {
    myQs = myQs.filter(function(q) { return q.status === 'approved'; });
  } else if (currentProfileFilter === 'pending') {
    myQs = myQs.filter(function(q) { return !q.status || q.status === 'pending'; });
  } else if (currentProfileFilter === 'rejected') {
    myQs = myQs.filter(function(q) { return q.status === 'rejected'; });
  }

  if (currentProfileSearch) {
    myQs = myQs.filter(function(q) {
      var course = (q.course || '').toLowerCase();
      var text = (q.question || '').toLowerCase();
      var topic = (q.topic || '').toLowerCase();
      return course.includes(currentProfileSearch) || text.includes(currentProfileSearch) || topic.includes(currentProfileSearch);
    });
  }

  myQs.sort(function(a, b) {
    if (currentProfileSort === 'oldest') {
      return (new Date(a.created_at || 0)) - (new Date(b.created_at || 0));
    } else if (currentProfileSort === 'course') {
      return (a.course || '').localeCompare(b.course || '');
    } else {
      return (new Date(b.created_at || 0)) - (new Date(a.created_at || 0));
    }
  });

  if (myQs.length === 0) {
    list.innerHTML = '<div class="empty-state" style="padding:40px 20px;text-align:center;border:1px dashed var(--color-border);background:var(--color-bg-alt);border-radius:var(--radius-xs)">' +
      '<h3 style="font-family:var(--font-serif);margin-bottom:8px">No questions matching filter</h3>' +
      '<p style="font-size:var(--text-sm);color:var(--color-text-muted);margin:0">Contribute new questions or adjust your status and keyword filters.</p>' +
      '</div>';
    return;
  }

  list.innerHTML = myQs.map(function(q) {
    var status = q.status || 'pending';
    var statusBadge = '';
    if (status === 'approved') {
      statusBadge = '<span class="status-badge approved" style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;font-size:11px;font-weight:600;background:var(--sage-light);color:var(--sage);border:1px solid var(--sage);border-radius:2px">✓ Approved & Live</span>';
    } else if (status === 'rejected') {
      statusBadge = '<span class="status-badge rejected" style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;font-size:11px;font-weight:600;background:var(--red-light);color:var(--red);border:1px solid var(--red);border-radius:2px">✕ Needs Revision</span>';
    } else {
      statusBadge = '<span class="status-badge pending" style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;font-size:11px;font-weight:600;background:var(--amber-light);color:var(--amber);border:1px solid var(--amber);border-radius:2px">⏳ Under Review</span>';
    }

    var levelBadge = q.level ? '<span class="tag tag-level" style="font-size:11px;padding:2px 6px;margin-right:6px">' + sanitize(q.level) + 'L</span>' : '';
    var dateStr = q.created_at ? new Date(q.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';

    return '<div class="pq-item" style="border:1px solid var(--paper-ruled);background:var(--paper-bright);padding:16px;border-radius:2px;margin-bottom:12px">' +
      '<div class="pq-item-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">' +
        '<div style="display:flex;align-items:center;gap:6px">' +
          levelBadge +
          '<strong style="font-family:var(--font-mono);font-size:var(--text-sm)">' + sanitize(q.course) + '</strong>' +
          '<span class="tag tag-type" style="font-size:11px;padding:2px 6px">' + sanitize(q.type || 'MCQ') + '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:10px">' +
          (dateStr ? '<span style="font-size:11px;color:var(--color-text-faint)">' + dateStr + '</span>' : '') +
          statusBadge +
        '</div>' +
      '</div>' +
      '<p class="pq-question" style="font-size:var(--text-base);margin:8px 0 12px;line-height:1.5">' + sanitize(q.question) + '</p>' +
      (q.explanation ? '<p style="font-size:var(--text-xs);color:var(--color-text-muted);background:var(--color-bg);padding:8px 12px;border-left:2px solid var(--sage);margin:0"><strong>Answer Reference:</strong> ' + sanitize(q.explanation) + '</p>' : '') +
    '</div>';
  }).join('');
}

function openAvatarModal() {
  var avatarUrl = getEffectiveAvatarUrl();
  var modal = document.getElementById('avatarModal');
  var container = document.getElementById('avatarModalImageContainer');
  if (!modal || !container) return;

  if (avatarUrl) {
    container.innerHTML = '<img src="' + sanitize(avatarUrl) + '" style="max-width:240px;max-height:240px;border-radius:50%;border:3px solid var(--paper-ruled);object-fit:cover;box-shadow:0 4px 12px rgba(0,0,0,0.15)">';
  } else {
    var name = currentUserProfile?.full_name || currentUser?.user_metadata?.full_name || currentUser?.email?.split('@')[0] || 'User';
    var initial = name.charAt(0).toUpperCase();
    container.innerHTML = '<div class="profile-avatar-circle" style="width:140px;height:140px;border-radius:50%;font-size:3.5rem">' + sanitize(initial) + '</div>';
  }
  modal.style.display = 'flex';
}

function closeAvatarModal() {
  var modal = document.getElementById('avatarModal');
  if (modal) modal.style.display = 'none';
}

async function handleAvatarFileSelect(e) {
  var file = e.target.files && e.target.files[0];
  if (!file) return;

  var validTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    showToast('error', 'Unsupported image format. Please use JPG, PNG, or WebP.');
    e.target.value = '';
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    showToast('error', 'Image file is too large. Maximum allowed size is 2MB.');
    e.target.value = '';
    return;
  }

  var reader = new FileReader();
  reader.onload = async function(evt) {
    var base64Data = evt.target.result;
    if (!currentUser) return;

    localStorage.setItem('nifes_avatar_' + currentUser.id, base64Data);
    if (!currentUserProfile) currentUserProfile = {};
    currentUserProfile.avatar_url = base64Data;

    var res = await dbUpdateProfile(currentUser.id, { avatar_url: base64Data });

    updateAuthUI();
    renderProfileView();
    if (res && res.success) {
      showToast('success', 'Profile avatar updated!');
    } else if (res && res.error) {
      showToast('error', res.error);
    }
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

async function handleResetAvatar() {
  if (!confirm('Reset your profile avatar to the default monogram?')) return;
  if (!currentUser) return;

  localStorage.removeItem('nifes_avatar_' + currentUser.id);
  if (currentUserProfile) currentUserProfile.avatar_url = null;

  var res = await dbUpdateProfile(currentUser.id, { avatar_url: '' });
  updateAuthUI();
  renderProfileView();
  if (res && res.success) {
    showToast('success', 'Avatar reset to default monogram.');
  }
}

async function handleSaveProfile(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!currentUser) return;

  var btn = document.getElementById('btnSaveProfile');
  var alertEl = document.getElementById('profileSaveAlert');
  if (alertEl) { alertEl.className = 'auth-msg'; alertEl.style.display = 'none'; alertEl.textContent = ''; }

  var fullName = document.getElementById('profileFullNameInput')?.value.trim();
  var dept = document.getElementById('profileDeptInput')?.value.trim();
  // Only admins can directly change level; regular scholars must submit a Level Upgrade Request
  var level = isAdminUser() ? document.getElementById('profileLevelSelect')?.value : getUserLevel();

  if (!fullName) {
    if (alertEl) {
      alertEl.textContent = 'Please enter your full name.';
      alertEl.className = 'auth-msg auth-error show';
      alertEl.style.display = 'block';
    }
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;margin-right:6px;vertical-align:middle"></span> Saving…';
  }

  var res = await dbUpdateProfile(currentUser.id, {
    full_name: fullName,
    department: dept,
    level: level
  });

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Save Profile Changes';
  }

  if (res.success) {
    if (!currentUserProfile) currentUserProfile = {};
    currentUserProfile.full_name = fullName;
    currentUserProfile.department = dept;
    currentUserProfile.level = level;

    if (alertEl) {
      alertEl.textContent = 'Profile successfully updated!';
      alertEl.className = 'auth-msg auth-success show';
      alertEl.style.display = 'block';
      setTimeout(function() {
        if (alertEl) alertEl.style.display = 'none';
      }, 3500);
    }
    updateAuthUI();
    updateLevelLocksUI();
    updateBadges();
    showToast('success', 'Profile successfully updated!');
  } else {
    if (alertEl) {
      alertEl.textContent = res.error || 'Failed to save profile changes.';
      alertEl.className = 'auth-msg auth-error show';
      alertEl.style.display = 'block';
    }
    showToast('error', res.error || 'Failed to save profile changes.');
  }
}

function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('.auth-form').forEach(function(f) { f.classList.remove('active'); });
  hideAuthMessages();
  if (tab === 'signin') {
    var t = document.querySelector('.auth-tab:first-child');
    if (t) t.classList.add('active');
    var f = document.getElementById('signInForm');
    if (f) f.classList.add('active');
  } else {
    var t = document.querySelector('.auth-tab:last-child');
    if (t) t.classList.add('active');
    var f = document.getElementById('signUpForm');
    if (f) f.classList.add('active');
  }
}

function hideAuthMessages() {
  var errEl = document.getElementById('authError');
  var sucEl = document.getElementById('authSuccess');
  if (errEl) { errEl.classList.remove('show'); errEl.textContent = ''; }
  if (sucEl) { sucEl.classList.remove('show'); sucEl.textContent = ''; }
  var fErr = document.getElementById('forgotError');
  var fSuc = document.getElementById('forgotSuccess');
  if (fErr) { fErr.classList.remove('show'); fErr.textContent = ''; }
  if (fSuc) { fSuc.classList.remove('show'); fSuc.textContent = ''; }
}

function showForgotPassword() {
  hideAuthMessages();
  document.getElementById('signInForm').classList.remove('active');
  document.getElementById('forgotForm').style.display = 'block';
}
function closeForgotPassword() {
  hideAuthMessages();
  document.getElementById('forgotForm').style.display = 'none';
  document.getElementById('signInForm').classList.add('active');
}

async function handleForgotPassword() {
  var email = document.getElementById('forgotEmail').value;
  var errEl = document.getElementById('forgotError');
  var sucEl = document.getElementById('forgotSuccess');
  hideAuthMessages();
  if (!email) { errEl.textContent = 'Please enter your email.'; errEl.classList.add('show'); return; }
  var res = await dbResetPassword(email);
  if (res.success) {
    sucEl.textContent = 'Reset link sent! Check your email (and spam).';
    sucEl.classList.add('show');
  } else {
    errEl.textContent = res.error || 'Failed to send reset link.';
    errEl.classList.add('show');
  }
}

async function handleSignIn(e) {
  e.preventDefault();
  var email = (document.getElementById('signInEmail').value || '').trim();
  var password = (document.getElementById('signInPassword').value || '').trim();
  var errorEl = document.getElementById('authError');
  var submitBtn = document.querySelector('#signInForm button[type="submit"]');
  hideAuthMessages();

  if (!email) {
    errorEl.textContent = 'Please enter your registered email address.';
    errorEl.classList.add('show');
    return;
  }
  if (!password) {
    errorEl.textContent = 'Password is required to sign in.';
    errorEl.classList.add('show');
    return;
  }
  if (password.length < 6) {
    errorEl.textContent = 'Password must be at least 6 characters.';
    errorEl.classList.add('show');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in…';
  }

  try {
    var res = await dbSignIn(email, password);
    if (res.success) {
      // If user has no active session and email confirmation is strictly required
      if (!res.data.session && !res.data.user?.email_confirmed_at) {
        errorEl.textContent = 'Email not yet confirmed. Please check your inbox (and spam) for the confirmation link.';
        errorEl.classList.add('show');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In';
        }
        return;
      }
      currentUser = res.data.user;
      updateAuthUI();
      hideAuthPage();
      document.getElementById('signInForm').reset();
      var scholarName = currentUser.user_metadata?.full_name || currentUser.user_metadata?.name || 'Scholar';
      showToast('success', 'Welcome back, ' + scholarName + '!');
    } else {
      var msg = res.error || 'Sign in failed.';
      var lower = msg.toLowerCase();
      if (lower.includes('email not confirmed')) {
        msg = 'Email not yet confirmed. Please check your inbox (and spam) for the confirmation link.';
      } else if (lower.includes('invalid login credentials') || lower.includes('invalid grant')) {
        msg = 'Incorrect email or password. Please verify your details.';
      }
      errorEl.textContent = msg;
      errorEl.classList.add('show');
    }
  } catch (err) {
    errorEl.textContent = err.message || 'An error occurred while signing in.';
    errorEl.classList.add('show');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  }
}

async function handleSignUp(e) {
  e.preventDefault();
  var name = (document.getElementById('signUpName').value || '').trim();
  var email = (document.getElementById('signUpEmail').value || '').trim();
  var level = (document.getElementById('signUpLevel')?.value || '').trim();
  var password = (document.getElementById('signUpPassword').value || '').trim();
  var confirm = (document.getElementById('signUpConfirm').value || '').trim();
  var errorEl = document.getElementById('authError');
  var successEl = document.getElementById('authSuccess');
  var submitBtn = document.querySelector('#signUpForm button[type="submit"]');

  hideAuthMessages();

  if (!name) {
    errorEl.textContent = 'Please enter your full name.';
    errorEl.classList.add('show');
    return;
  }
  if (!email) {
    errorEl.textContent = 'Please enter your university or personal email.';
    errorEl.classList.add('show');
    return;
  }
  if (!level) {
    errorEl.textContent = 'Please select your current academic level.';
    errorEl.classList.add('show');
    return;
  }
  if (password.length < 8) {
    errorEl.textContent = 'Password must be at least 8 characters long.';
    errorEl.classList.add('show');
    return;
  }
  if (password !== confirm) {
    errorEl.textContent = 'Passwords do not match. Please re-enter.';
    errorEl.classList.add('show');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account…';
  }

  try {
    var res = await dbSignUp(email, password, name, level);
    if (res.success) {
      document.getElementById('signUpForm').reset();

      // Case 1: Supabase project auto-confirms users -> Active session returned
      if (res.data?.session && res.data?.user) {
        currentUser = res.data.user;
        updateAuthUI();
        hideAuthPage();
        showToast('success', 'Account created! Welcome to NIFES Study Hub, ' + name + '!');
        return;
      }

      // Case 2: Email already exists in the system
      if (res.data?.user?.identities?.length === 0) {
        switchAuthTab('signin');
        successEl.textContent = 'This email is already registered. Please sign in below.';
        successEl.classList.add('show');
        return;
      }

      // Case 3: Confirmation link was dispatched
      switchAuthTab('signin');
      successEl.textContent = 'Account created successfully! Check your email inbox (and spam) for the confirmation link, then sign in below.';
      successEl.classList.add('show');
    } else {
      var msg = res.error || 'Sign up failed.';
      if (msg.toLowerCase().includes('already registered')) {
        msg = 'This email is already registered. Please sign in instead.';
      }
      errorEl.textContent = msg;
      errorEl.classList.add('show');
    }
  } catch (err) {
    errorEl.textContent = err.message || 'An error occurred during registration.';
    errorEl.classList.add('show');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign Up';
    }
  }
}

async function handleGoogleSignIn() {
  var errorEl = document.getElementById('authError');
  var googleBtn = document.querySelector('.btn-google');
  hideAuthMessages();

  if (googleBtn) {
    googleBtn.disabled = true;
    googleBtn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;display:inline-block;margin-right:8px;vertical-align:middle"></span> Connecting to Google…';
  }

  try {
    var res = await dbSignInWithGoogle();
    if (res && !res.success) {
      if (errorEl) {
        errorEl.textContent = res.error || 'Google Sign-In failed. Please try email sign in.';
        errorEl.classList.add('show');
      }
      if (googleBtn) {
        googleBtn.disabled = false;
        googleBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg> Continue with Google';
      }
    }
  } catch (err) {
    if (errorEl) {
      errorEl.textContent = err.message || 'Google Sign-In failed.';
      errorEl.classList.add('show');
    }
    if (googleBtn) {
      googleBtn.disabled = false;
      googleBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg> Continue with Google';
    }
  }
}

/* ─── Admin View ──────────────────────────────────── */
function renderAdminView() {
  renderAdminModeration();
}

function switchAdminTab(tab) {
  document.querySelectorAll('#view-admin .tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('#view-admin .tab-content').forEach(function(c) { c.classList.remove('active'); });
  var tabBtn = document.querySelector('#view-admin .tab[data-tab="admin-' + tab + '"]');
  if (tabBtn) tabBtn.classList.add('active');
  document.getElementById('tab-admin-' + tab).classList.add('active');
  if (tab === 'moderation') renderAdminModeration();
  if (tab === 'users') renderAdminUsers();
  if (tab === 'questions') renderAdminQuestions();
  if (tab === 'materials') renderAdminMaterials();
}

async function renderAdminModeration() {
  var list = document.getElementById('adminModerationList');
  if (!list) return;
  showContainerLoading('adminModerationList');

  var pQuestions = await dbFetchPendingItems('questions');
  var pMaterials = await dbFetchPendingItems('materials');
  var pLevelReqs = await dbFetchPendingLevelRequests();

  var qItems = pQuestions.data || [];
  var mItems = pMaterials.data || [];
  var lItems = pLevelReqs.data || [];

  if (!qItems.length && !mItems.length && !lItems.length) {
    list.innerHTML = '<div class="empty-state" style="padding:30px;text-align:center"><p style="color:var(--color-text-muted)">✓ All uploaded content and level requests are reviewed. No pending items!</p></div>';
    return;
  }

  var html = '<div style="display:flex;flex-direction:column;gap:18px">';

  if (lItems.length) {
    html += '<h3 style="font-size:var(--text-sm);font-weight:700;color:var(--color-primary)">Pending Level Upgrade Requests (' + lItems.length + ')</h3>';
    html += '<table class="admin-table"><thead><tr><th>Scholar</th><th>Transition</th><th>Reason</th><th>Actions</th></tr></thead><tbody>';
    html += lItems.map(function(lr) {
      return '<tr>' +
        '<td><strong>' + sanitize(lr.full_name || 'Scholar') + '</strong></td>' +
        '<td>' + sanitize(lr.current_level) + 'L → <strong>' + sanitize(lr.requested_level) + 'L</strong></td>' +
        '<td>' + sanitize(lr.reason || '—') + '</td>' +
        '<td style="white-space:nowrap">' +
          '<button class="btn-approve" onclick="handleResolveLevelRequest(' + lr.id + ',\'' + sanitize(lr.user_id) + '\',\'' + sanitize(lr.requested_level) + '\',true)" style="margin-right:6px">Approve ✓</button>' +
          '<button class="btn-reject" onclick="handleResolveLevelRequest(' + lr.id + ',\'' + sanitize(lr.user_id) + '\',\'' + sanitize(lr.requested_level) + '\',false)">Reject ✕</button>' +
        '</td>' +
      '</tr>';
    }).join('');
    html += '</tbody></table>';
  }

  if (qItems.length) {
    html += '<h3 style="font-size:var(--text-sm);font-weight:700;color:var(--color-primary)">Pending Past Questions (' + qItems.length + ')</h3>';
    html += '<table class="admin-table"><thead><tr><th>Course</th><th>Level</th><th>Question Preview</th><th>Actions</th></tr></thead><tbody>';
    html += qItems.map(function(q) {
      return '<tr>' +
        '<td><strong>' + sanitize(q.course) + '</strong> (' + sanitize(q.code || '') + ')</td>' +
        '<td>' + sanitize(q.level) + 'L</td>' +
        '<td style="max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + sanitize(q.question) + '</td>' +
        '<td style="white-space:nowrap">' +
          '<button class="btn-approve" onclick="handleApproveItem(\'questions\',' + q.id + ')" style="margin-right:6px">Approve ✓</button>' +
          '<button class="btn-reject" onclick="handleRejectItem(\'questions\',' + q.id + ')">Reject ✕</button>' +
        '</td>' +
      '</tr>';
    }).join('');
    html += '</tbody></table>';
  }

  if (mItems.length) {
    html += '<h3 style="font-size:var(--text-sm);font-weight:700;color:var(--color-primary);margin-top:12px">Pending Files & Notes (' + mItems.length + ')</h3>';
    html += '<table class="admin-table"><thead><tr><th>Title</th><th>Course</th><th>Type</th><th>File</th><th>Actions</th></tr></thead><tbody>';
    html += mItems.map(function(m) {
      return '<tr>' +
        '<td><strong>' + sanitize(m.title) + '</strong></td>' +
        '<td>' + sanitize(m.course) + ' (' + sanitize(m.level) + 'L)</td>' +
        '<td>' + sanitize(m.type) + '</td>' +
        '<td><a href="' + encodeURI(m.file_url) + '" target="_blank" style="color:var(--color-primary);font-size:var(--text-xs)">View Attachment ↗</a></td>' +
        '<td style="white-space:nowrap">' +
          '<button class="btn-approve" onclick="handleApproveItem(\'materials\',' + m.id + ')" style="margin-right:6px">Approve ✓</button>' +
          '<button class="btn-reject" onclick="handleRejectItem(\'materials\',' + m.id + ')">Reject ✕</button>' +
        '</td>' +
      '</tr>';
    }).join('');
    html += '</tbody></table>';
  }

  html += '</div>';
  list.innerHTML = html;
}

async function handleApproveItem(table, id) {
  var res = await dbApproveItem(table, id);
  if (res.success) {
    showToast('success', 'Item approved & published publicly.');
    renderAdminModeration();
    refreshQuestions();
    refreshMaterials();
  } else {
    showToast('error', res.error || 'Failed to approve item.');
  }
}

async function handleResolveLevelRequest(requestId, userId, requestedLevel, approve) {
  var res = await dbResolveLevelRequest(requestId, userId, requestedLevel, approve);
  if (res.success) {
    showToast('success', approve ? ('Level upgrade to ' + requestedLevel + 'L approved!') : 'Level upgrade request rejected.');
    renderAdminModeration();
  } else {
    showToast('error', res.error || 'Failed to process level request.');
  }
}

async function handleRejectItem(table, id) {
  if (!confirm('Reject this item? It will be archived and hidden from public study view.')) return;
  var res = await dbRejectItem(table, id);
  if (res.success) {
    showToast('info', 'Item rejected.');
    renderAdminModeration();
  } else {
    showToast('error', res.error || 'Failed to reject item.');
  }
}

function renderAdminUsers() {
  var list = document.getElementById('adminUsersList');
  if (!list) return;
  showContainerLoading('adminUsersList');
  dbFetchAllUsers().then(function(res) {
    if (!res.success || !res.data.length) {
      list.innerHTML = '<div class="empty-state"><h3>No users found</h3></div>';
      return;
    }
    list.innerHTML = '<table class="admin-table"><thead><tr><th>Name</th><th>Role</th><th>Joined</th><th>Questions</th><th>Action</th></tr></thead><tbody>' +
      res.data.map(function(u) {
        var date = u.created_at ? new Date(u.created_at).toLocaleDateString() : '-';
        var canChange = currentUserRole === 'superuser' && u.id !== currentUser.id;
        var roleOpts = ['user', 'admin', 'superuser'].map(function(r) {
          return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + r + '</option>';
        }).join('');
        return '<tr><td>' + sanitize(u.full_name || 'Unknown') + '</td>' +
          '<td>' + sanitize(u.role) + '</td>' +
          '<td>' + date + '</td>' +
          '<td>' + u.question_count + '</td>' +
          '<td>' + (canChange ? '<select onchange="dbUpdateUserRole(\'' + u.id + '\',this.value).then(function(r){if(r.success)showToast(\'success\',\'Role updated\');})">' + roleOpts + '</select>' : '-') + '</td></tr>';
      }).join('') + '</tbody></table>';
  });
}

function renderAdminQuestions() {
  var list = document.getElementById('adminQuestionsList');
  if (!list) return;
  if (!questions.length) {
    list.innerHTML = '<div class="empty-state"><h3>No questions</h3></div>';
    return;
  }
  list.innerHTML = '<div class="admin-items">' + questions.map(function(q) {
    return '<div class="admin-item"><div class="admin-item-info"><strong>' + sanitize(q.course) + '</strong> — ' + sanitize(q.question.substring(0, 100)) + (q.question.length > 100 ? '…' : '') + '</div>' +
      '<div class="admin-item-actions"><span class="tag tag-type">' + sanitize(q.level) + 'L</span>' +
      '<button class="btn-icon btn-icon-sm" onclick="showEditQuestion(' + q.id + ')" title="Edit">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg></button>' +
      '<button class="btn-icon btn-icon-sm" onclick="confirmDeleteQuestion(' + q.id + ')" title="Delete">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>';
  }).join('') + '</div>';
}

function renderAdminMaterials() {
  var list = document.getElementById('adminMaterialsList');
  if (!list) return;
  if (!materials.length) {
    list.innerHTML = '<div class="empty-state"><h3>No materials</h3></div>';
    return;
  }
  list.innerHTML = '<div class="admin-items">' + materials.map(function(m) {
    return '<div class="admin-item"><div class="admin-item-info"><strong>' + sanitize(m.title) + '</strong> — ' + sanitize(m.course) + ' · ' + sanitize(m.type) + '</div>' +
      '<div class="admin-item-actions">' +
      '<button class="btn-icon btn-icon-sm" onclick="if(confirm(\'Delete this material?\')){dbDeleteMaterial(' + m.id + ').then(function(r){if(r.success){showToast(\'success\',\'Material deleted\');refreshMaterials().then(function(){renderAdminMaterials();});}})}" title="Delete">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>';
  }).join('') + '</div>';
}

/* ─── Dashboard ───────────────────────────────────── */
function renderDashboard() {
  var h = new Date().getHours();
  var g = document.getElementById('dashGreeting');
  var userLvl = getUserLevel();
  if (g) {
    g.textContent = (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') +
      (isAdminUser() ? ' · All Levels (Admin)' : ' · ' + userLvl + ' Level Workspace');
  }

  var visibleQs = getAccessibleQuestions();

  var totalEl = document.getElementById('kpi-total');
  if (totalEl) totalEl.textContent = visibleQs.length;

  ['100', '200', '300', '400', '500'].forEach(function(l) {
    var el = document.getElementById('kpi-' + l);
    if (!el) return;
    var kpiCard = el.closest('.kpi');
    if (canAccessLevel(l)) {
      if (kpiCard) kpiCard.style.display = '';
      el.textContent = questions.filter(function(q) { return q.level === l; }).length;
    } else {
      if (kpiCard) kpiCard.style.display = 'none';
    }
  });

  var courses = {};
  visibleQs.forEach(function(q) {
    var key = q.course + '|' + q.level;
    if (!courses[key]) courses[key] = { course: q.course, code: q.code, level: q.level, count: 0 };
    courses[key].count++;
  });

  var grid = document.getElementById('courseGrid');
  if (grid) {
    var courseList = Object.values(courses);
    if (courseList.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;padding:36px 16px;text-align:center;border:1px dashed var(--paper-ruled);background:var(--paper-bright);border-radius:2px">' +
        '<h3 style="font-family:var(--font-serif);margin-bottom:6px">No ' + sanitize(userLvl) + ' Level questions available yet</h3>' +
        '<p style="font-size:0.85rem;color:var(--ink-muted);margin-bottom:14px">Contribute new past questions for your level to enrich the study hub library.</p>' +
        '<button class="btn-primary" onclick="navigate(\'add\')">Contribute Question</button>' +
        '</div>';
    } else {
      grid.innerHTML = courseList.map(function(c) {
        var years = [...new Set(visibleQs.filter(function(q) { return q.level === c.level && q.course === c.course; }).map(function(q) { return q.year; }).filter(Boolean))].join(', ') || 'Multiple years';
        return '<div class="course-card" onclick="filterByCourse(\'' + c.level + '\',\'' + sanitize(c.course).replace(/'/g, "\\'") + '\')">' +
          '<div class="course-card-top"><span class="course-chip chip-' + c.level + '">' + c.level + 'L</span><span class="course-pq-count">' + c.count + ' PQ</span></div>' +
          '<div class="course-title">' + sanitize(c.course) + '</div>' +
          '<div class="course-code">' + sanitize(c.code || '') + '</div>' +
          '<div class="course-meta"><span class="course-meta-item">' + sanitize(years) + '</span></div></div>';
      }).join('');
    }
  }
  renderDashboardMaterials();
  renderQuizHistory();
}

function renderQuizHistory() {
  var section = document.getElementById('quizHistorySection');
  var list = document.getElementById('quizHistoryList');
  if (!section || !list) return;
  dbFetchQuizSessions(5).then(function(res) {
    if (!res.success || !res.data || !res.data.length) { section.style.display = 'none'; return; }
    section.style.display = '';
    list.innerHTML = res.data.map(function(s) {
      var pct = Math.round((s.score / s.total) * 100);
      var date = new Date(s.created_at).toLocaleDateString();
      var cls = pct >= 70 ? 'good' : pct >= 50 ? 'ok' : 'bad';
      var missedCount = s.missed_data ? s.missed_data.length : s.total - s.score;
      return '<div class="quiz-history-item">' +
        '<div class="quiz-history-info"><div class="quiz-history-course">' + sanitize(s.course) + ' (' + sanitize(s.level) + 'L)' + '</div>' +
        '<div class="quiz-history-date">' + date + '</div></div>' +
        '<div class="quiz-history-score"><div class="quiz-history-pct ' + cls + '">' + pct + '%</div>' +
        '<div class="quiz-history-detail">' + s.score + '/' + s.total + ' · ' + missedCount + ' missed</div></div></div>';
    }).join('');
  });
}

function renderDashboardMaterials() {
  var container = document.getElementById('dashboardMaterials');
  if (!container) return;
  var visibleMats = getAccessibleMaterials();
  if (!visibleMats.length) { container.innerHTML = ''; return; }
  var recent = visibleMats.slice(0, 6);
  container.innerHTML = '<div style="margin-top:var(--space-10)">' +
    '<h2 class="section-heading">Recent Course Materials</h2>' +
    '<p class="section-desc">Lecture notes, PDFs, and study guides shared by students.</p>' +
    '<div class="material-grid" style="margin-top:var(--space-5)">' + recent.map(renderMaterialCard).join('') + '</div></div>';
}

function filterByCourse(level, course) {
  navigatePQ(level);
  setTimeout(function() {
    var sel = document.getElementById('filterCourse');
    if (sel) { sel.value = course; renderPQList(); }
  }, 50);
}

/* ─── PQ List ─────────────────────────────────────── */
function populateFilters(level) {
  var lvlQs = questions.filter(function(q) { return q.level === level; });
  var courses = [...new Set(lvlQs.map(function(q) { return q.course; }))];
  var years = [...new Set(lvlQs.map(function(q) { return q.year; }).filter(Boolean))].sort(function(a, b) { return b - a; });

  var cSel = document.getElementById('filterCourse');
  cSel.innerHTML = '<option value="">All Courses</option>' + courses.map(function(c) { return '<option value="' + sanitize(c) + '">' + sanitize(c) + '</option>'; }).join('');

  var ySel = document.getElementById('filterYear');
  ySel.innerHTML = '<option value="">All Years</option>' + years.map(function(y) { return '<option value="' + sanitize(y) + '">' + sanitize(y) + '</option>'; }).join('');

  document.getElementById('filterType').value = '';
}

function renderPQList() {
  pqPage = 1;
  renderPQListPage();
}

function renderPQListPage() {
  var level = currentLevel;
  var course = document.getElementById('filterCourse')?.value || '';
  var year = document.getElementById('filterYear')?.value || '';
  var type = document.getElementById('filterType')?.value || '';

  var filtered = questions.filter(function(q) {
    if (q.level !== level) return false;
    if (course && q.course !== course) return false;
    if (year && q.year !== year) return false;
    if (type && q.type !== type) return false;
    if (bookmarkFilterActive && !bookmarkedIds[q.id]) return false;
    return true;
  });

  var list = document.getElementById('pqList');
  if (!filtered.length) {
    list.innerHTML = '<div class="empty-state"><div class="empty-state-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg></div><h3>No questions found</h3><p>Try adjusting your filters or add a new question.</p><button class="btn-primary" onclick="navigate(\'add\')">Add Question</button></div>';
    document.getElementById('loadMoreWrap').style.display = 'none';
    return;
  }

  var start = 0;
  var end = pqPage * perPage;
  var pageItems = filtered.slice(start, end);

  list.innerHTML = pageItems.map(renderPQItem).join('');

  var loadMore = document.getElementById('loadMoreWrap');
  if (end < filtered.length) {
    loadMore.style.display = '';
    document.getElementById('loadMoreBtn').textContent = 'Show ' + (filtered.length - end) + ' more questions';
  } else {
    loadMore.style.display = 'none';
  }
}

function loadMoreQuestions() {
  pqPage++;
  renderPQListPage();
}

function renderPQItem(q) {
  var showAnsBtn = studyModeActive
    ? '<button class="pq-reveal-toggle" onclick="toggleAnswer(' + q.id + ')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> Reveal Answer</button>'
    : '<button class="pq-answer-toggle" onclick="toggleAnswer(' + q.id + ')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg> Show Answer</button>';

  var courseLabel = sanitize(q.course) + (q.code ? ' (' + sanitize(q.code) + ')' : '');
  var tags = '';
  if (q.year) tags += '<span class="tag tag-year">' + sanitize(q.year) + '</span>';
  if (q.topic) tags += '<span class="tag tag-topic">' + sanitize(q.topic) + '</span>';
  if (q.type) tags += '<span class="tag tag-type">' + sanitize(q.type) + '</span>';

  var mcqHtml = renderMCQOptions(q);
  var answerContent = mcqHtml || sanitize(q.answer).replace(/\n/g, '<br>');
  var answerHtml = q.answer ? showAnsBtn + '<div class="pq-answer" id="ans-' + q.id + '">' + answerContent + '</div>' : '';

  // Action buttons (edit/delete) for owner or admin/superuser
  var actions = '';
  var canEdit = currentUser && (currentUser.id === q.user_id || currentUserRole === 'admin' || currentUserRole === 'superuser');
  if (canEdit) {
    actions = '<div class="pq-actions">' +
      '<button class="btn-icon btn-icon-sm" onclick="showEditQuestion(' + q.id + ')" title="Edit question">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg></button>' +
      '<button class="btn-icon btn-icon-sm" onclick="confirmDeleteQuestion(' + q.id + ')" title="Delete question">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button></div>';
  }

  var isBookmarked = bookmarkedIds[q.id];
  var bookmarkBtn = '<button class="pq-bookmark' + (isBookmarked ? ' bookmarked' : '') + '" onclick="toggleBookmark(' + q.id + ')" title="Bookmark">' +
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="' + (isBookmarked ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg></button>';

  return '<div class="pq-item" id="pq-' + q.id + '">' +
    '<div class="pq-item-header"><div class="pq-meta">' + tags + '</div>' +
    '<span style="display:flex;align-items:center;gap:var(--space-1)">' + bookmarkBtn +
    '<span style="font-size:var(--text-xs);color:var(--color-text-faint);white-space:nowrap">' + courseLabel + '</span></span></div>' +
    '<p class="pq-question">' + sanitize(q.question) + '</p>' + answerHtml +
    actions + '</div>';
}

function toggleAnswer(id) {
  var ansEl = document.getElementById('ans-' + id);
  var btn = ansEl?.previousElementSibling;
  if (!ansEl) return;
  if (studyModeActive) {
    ansEl.classList.add('show');
    if (btn) btn.style.display = 'none';
    return;
  }
  var isShown = ansEl.classList.toggle('show');
  if (btn) {
    btn.innerHTML = isShown
      ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/></svg> Hide Answer'
      : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg> Show Answer';
  }
}

/* ─── Edit / Delete Questions ─────────────────────── */
function showEditQuestion(id) {
  var q = questions.find(function(x) { return x.id === id; });
  if (!q) return;
  document.getElementById('editQuestionId').value = q.id;
  document.getElementById('editLevel').value = q.level;
  document.getElementById('editCourse').value = q.course;
  document.getElementById('editCode').value = q.code || '';
  document.getElementById('editYear').value = q.year || '';
  document.getElementById('editTopic').value = q.topic || '';
  document.getElementById('editType').value = q.type || 'Theory';
  document.getElementById('editQuestion').value = q.question;
  onEditTypeChange();

  var parsed = extractMCQ(q);
  if (parsed) {
    document.getElementById('editOptA').value = parsed.options.A || '';
    document.getElementById('editOptB').value = parsed.options.B || '';
    document.getElementById('editOptC').value = parsed.options.C || '';
    document.getElementById('editOptD').value = parsed.options.D || '';
    document.getElementById('editCorrect').value = parsed.correct || '';
  } else {
    document.getElementById('editAnswer').value = q.answer || '';
  }

  document.getElementById('editModalOverlay').classList.remove('hidden');
  document.getElementById('editModal').classList.remove('hidden');
}

function onEditTypeChange() {
  var type = document.getElementById('editType').value;
  var mcqDiv = document.getElementById('editMcqOptions');
  var answerGroup = document.getElementById('editAnswerGroup');
  if (type === 'MCQ') {
    mcqDiv.style.display = 'block';
    answerGroup.style.display = 'none';
  } else {
    mcqDiv.style.display = 'none';
    answerGroup.style.display = '';
  }
}

function closeEditModal() {
  document.getElementById('editModalOverlay').classList.add('hidden');
  document.getElementById('editModal').classList.add('hidden');
}

async function handleEditQuestion(e) {
  e.preventDefault();
  var id = parseInt(document.getElementById('editQuestionId').value);
  var type = document.getElementById('editType').value;
  var answer;
  if (type === 'MCQ') {
    var options = {};
    options.A = document.getElementById('editOptA').value.trim();
    options.B = document.getElementById('editOptB').value.trim();
    options.C = document.getElementById('editOptC').value.trim();
    options.D = document.getElementById('editOptD').value.trim();
    var correct = document.getElementById('editCorrect').value;
    if (!options.A || !options.B || !options.C || !options.D || !correct) {
      showToast('error', 'Please fill all MCQ options and select the correct answer.');
      return;
    }
    answer = JSON.stringify({ correct: correct, options: options });
  } else {
    answer = document.getElementById('editAnswer').value.trim();
  }

  var data = {
    level: document.getElementById('editLevel').value,
    course: document.getElementById('editCourse').value.trim(),
    code: document.getElementById('editCode').value.trim(),
    year: document.getElementById('editYear').value.trim(),
    topic: document.getElementById('editTopic').value.trim(),
    type: type,
    question: document.getElementById('editQuestion').value.trim(),
    answer: answer,
  };

  var res = await dbUpdateQuestion(id, data);
  if (res.success) {
    closeEditModal();
    showToast('success', 'Question updated!');
    await refreshQuestions();
    renderPQList();
    updateBadges();
  } else {
    showToast('error', res.error || 'Failed to update question.');
  }
}

function confirmDeleteQuestion(id) {
  var q = questions.find(function(x) { return x.id === id; });
  if (!q) return;
  if (!confirm('Delete this question?\n\n"' + q.question.substring(0, 80) + (q.question.length > 80 ? '…' : '') + '"')) return;
  dbDeleteQuestion(id).then(function(res) {
    if (res.success) {
      showToast('success', 'Question deleted.');
      refreshQuestions().then(function() { renderPQList(); updateBadges(); });
    } else {
      showToast('error', res.error || 'Failed to delete.');
    }
  });
}

/* ─── Bookmarks ──────────────────────────────────── */
function toggleBookmarkFilter(active) {
  bookmarkFilterActive = active;
  renderPQList();
}

async function toggleBookmark(questionId) {
  var res = await dbToggleBookmark(questionId);
  if (res.success) {
    bookmarkedIds[questionId] = res.bookmarked;
    var btn = document.querySelector('#pq-' + questionId + ' .pq-bookmark');
    if (btn) {
      btn.classList.toggle('bookmarked', res.bookmarked);
      btn.querySelector('svg').setAttribute('fill', res.bookmarked ? 'currentColor' : 'none');
    }
    showToast('success', res.bookmarked ? 'Bookmarked!' : 'Removed bookmark.');
  } else {
    showToast('error', res.error || 'Failed to toggle bookmark.');
  }
}

/* ─── Study Mode ──────────────────────────────────── */
function toggleStudyMode(active) {
  studyModeActive = active;
  document.body.classList.toggle('study-mode', active);
  var banner = document.getElementById('studyBanner');
  if (banner) banner.classList.toggle('show', active);
  renderPQList();
}

/* ─── Level Materials ─────────────────────────────── */
function renderLevelMaterials(level) {
  var container = document.getElementById('levelMaterials');
  if (!container) return;
  var levelMats = materials.filter(function(m) { return m.level === level; });
  if (!levelMats.length) { container.innerHTML = ''; return; }
  var pqPdfs = levelMats.filter(function(m) { return m.type === 'Past Question PDF'; });
  var others = levelMats.filter(function(m) { return m.type !== 'Past Question PDF'; });
  var html = '';
  if (pqPdfs.length) {
    html += '<h2 class="section-heading" style="margin-top:var(--space-8)">Past Question PDFs</h2>' +
      '<div class="material-grid">' + pqPdfs.map(renderMaterialCard).join('') + '</div>';
  }
  if (others.length) {
    html += '<h2 class="section-heading" style="margin-top:var(--space-8)">Other Materials</h2>' +
      '<div class="material-grid">' + others.map(renderMaterialCard).join('') + '</div>';
  }
  container.innerHTML = html;
}

function renderMaterialCard(m) {
  var icons = { 'Past Question PDF': '📄', 'Lecture Note': '📝', 'Textbook': '📚', 'Other': '📎' };
  var sizeStr = m.file_size ? formatFileSize(m.file_size) : '';
  var dateStr = m.created_at ? new Date(m.created_at).toLocaleDateString() : '';
  var safeTitle = sanitize(m.title);
  var safeType = sanitize(m.type);
  var safeCourse = sanitize(m.course);
  var safeCode = m.code ? sanitize(m.code) : '';
  var safeUrl = sanitize(m.file_url);
  var safeFileName = sanitize(m.file_name || 'download');
  return '<div class="material-card">' +
    '<div class="material-card-header">' +
    '<div class="material-icon">' + (icons[m.type] || '📄') + '</div>' +
    '<div class="material-info"><div class="material-title" title="' + safeTitle + '">' + safeTitle + '</div>' +
    '<div class="material-meta"><span class="tag tag-type">' + safeType + '</span><span class="tag tag-type">' + sanitize(m.level) + 'L</span><span>' + safeCourse + (m.code ? ' (' + safeCode + ')' : '') + '</span></div>' +
    '<div class="material-meta" style="margin-top:var(--space-1)">' + (sizeStr ? '<span>' + sizeStr + '</span>' : '') + (dateStr ? '<span>' + dateStr + '</span>' : '') + '</div></div></div>' +
    '<div class="material-footer">' +
    '<button class="btn-primary btn-sm" onclick="window.open(\'' + safeUrl + '\',\'_blank\')">View</button>' +
    '<button class="btn-ghost btn-sm" onclick="downloadMaterial(\'' + safeUrl + '\',\'' + safeFileName + '\')">Download</button></div></div>';
}

function downloadMaterial(url, name) {
  var a = document.createElement('a');
  a.href = url; a.download = name; a.target = '_blank'; a.click();
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

/* ─── Add Question ────────────────────────────────── */
function onTypeChange() {
  var type = document.getElementById('fType').value;
  var mcqDiv = document.getElementById('mcqOptions');
  var answerGroup = document.getElementById('answerGroup');
  if (type === 'MCQ') {
    mcqDiv.style.display = 'block';
    answerGroup.style.display = 'none';
    document.getElementById('fAnswer').removeAttribute('required');
  } else {
    mcqDiv.style.display = 'none';
    answerGroup.style.display = '';
  }
}

async function handleAddQuestion(e) {
  e.preventDefault();
  if (!currentUser) { closeAuthModal(); return; }

  var type = document.getElementById('fType').value;
  var answer;
  if (type === 'MCQ') {
    var options = {};
    options.A = document.getElementById('fOptA').value.trim();
    options.B = document.getElementById('fOptB').value.trim();
    options.C = document.getElementById('fOptC').value.trim();
    options.D = document.getElementById('fOptD').value.trim();
    var correct = document.getElementById('fCorrect').value;
    if (!options.A || !options.B || !options.C || !options.D || !correct) {
      showToast('error', 'Please fill all MCQ options and select the correct answer.');
      return;
    }
    answer = JSON.stringify({ correct: correct, options: options });
  } else {
    answer = document.getElementById('fAnswer').value.trim();
  }

  var q = {
    level: document.getElementById('fLevel').value,
    course: document.getElementById('fCourse').value.trim(),
    code: document.getElementById('fCode').value.trim(),
    year: document.getElementById('fYear').value.trim(),
    topic: document.getElementById('fTopic').value.trim(),
    type: type,
    question: document.getElementById('fQuestion').value.trim(),
    answer: answer,
  };

  var res = await dbAddQuestion(q);
  if (res.success) {
    e.target.reset();
    onTypeChange();
    showToast('success', 'Question added successfully!');
    await refreshQuestions();
    updateBadges();
  } else {
    showToast('error', res.error || 'Failed to add question.');
  }
}

/* ─── PDF Extract ──────────────────────────────────── */
var extractedQuestions = [];

function handleExtractFileSelect(e) {
  var file = e.target.files[0];
  if (!file) return;
  document.getElementById('extractDropZone').classList.add('has-file');
  document.getElementById('extractFileInfo').textContent = file.name;
}

async function handleExtractPDF(e) {
  e.preventDefault();
  var file = document.getElementById('extractFile').files[0];
  var level = document.getElementById('eLevel').value;
  var course = document.getElementById('eCourse').value.trim();
  var code = document.getElementById('eCode').value.trim();
  var year = document.getElementById('eYear').value.trim();

  if (!file) { showToast('error', 'Please select a PDF file.'); return; }
  if (!level || !course) { showToast('error', 'Please fill level and course.'); return; }

  var btn = document.getElementById('extractBtn');
  btn.disabled = true;
  btn.textContent = 'Extracting…';

  try {
    var formData = new FormData();
    formData.append('pdf', file);

    var token = await dbGetAuthToken();
    var res = await fetch(SERVER_URL + '/api/extract', {
      method: 'POST',
      headers: token ? { 'Authorization': 'Bearer ' + token } : {},
      body: formData,
    });
    var data = await res.json();

    if (!data.success) throw new Error(data.error || 'Extraction failed');

    extractedQuestions = data.questions.map(function(q) {
      q._level = level;
      q._course = course;
      q._code = code;
      q._year = year;
      return q;
    });

    renderExtractedResults(data);
  } catch (err) {
    showToast('error', 'Extraction error: ' + err.message);
  }

  btn.disabled = false;
  btn.textContent = 'Extract Questions';
}

function renderExtractedResults(data) {
  var container = document.getElementById('extractResults');
  container.style.display = 'block';

  document.getElementById('extractSummary').innerHTML =
    '<span>📄 <strong>' + sanitize(data.fileName) + '</strong> — ' + data.questionsCount + ' question' + (data.questionsCount !== 1 ? 's' : '') + ' detected</span>';

  var list = document.getElementById('extractedQuestions');
  list.innerHTML = data.questions.map(function(q, i) {
    var typeClass = q.type || 'Theory';
    var optionsHtml = '';
    var answerHtml = '';

    if (q.type === 'MCQ' && q.options) {
      var labels = ['A', 'B', 'C', 'D'];
      optionsHtml = '<div class="extract-options">';
      labels.forEach(function(l) {
        var val = q.options[l] || '';
        optionsHtml += '<div class="extract-option">' +
          '<span class="extract-option-label">' + l + '.</span>' +
          '<input class="extract-option-input" id="eopt-' + i + '-' + l + '" value="' + sanitize(val) + '">' +
          '</div>';
      });
      optionsHtml += '</div>' +
        '<div style="margin-bottom:var(--space-2);font-size:var(--text-sm)">Correct answer: ' +
        '<select class="extract-correct-select" id="ecorrect-' + i + '">' +
        '<option value="">—</option>' +
        '<option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>' +
        '</select></div>';
    } else {
      answerHtml = '<textarea class="extract-answer-input" id="eanswer-' + i + '" placeholder="Enter answer / solution (optional)" rows="2">' + sanitize(q.answer || '') + '</textarea>';
    }

    return '<div class="extract-item">' +
      '<div class="extract-item-header">' +
      '<span class="extract-item-num">Question ' + (i + 1) + '</span>' +
      '<span class="extract-item-type ' + typeClass + '">' + typeClass + '</span>' +
      '</div>' +
      '<textarea class="extract-question-text" id="eqtext-' + i + '" style="width:100%;min-height:60px" rows="2">' + sanitize(q.question) + '</textarea>' +
      optionsHtml + answerHtml +
      '<div style="font-size:var(--text-xs);color:var(--color-text-faint);margin-top:var(--space-2)">' +
      '<label><input type="checkbox" checked id="einclude-' + i + '"> Include in save</label></div>' +
      '</div>';
  }).join('');

  document.getElementById('extractSaveActions').style.display = 'flex';
  container.scrollIntoView({ behavior: 'smooth' });
}

async function saveExtractedQuestions() {
  var toSave = [];
  var summary = document.getElementById('extractSummary');

  extractedQuestions.forEach(function(q, i) {
    var include = document.getElementById('einclude-' + i);
    if (include && !include.checked) return;

    var questionText = document.getElementById('eqtext-' + i)?.value.trim();
    if (!questionText) return;

    var answer = '';
    if (q.type === 'MCQ') {
      var options = {};
      ['A', 'B', 'C', 'D'].forEach(function(l) {
        var optEl = document.getElementById('eopt-' + i + '-' + l);
        if (optEl) options[l] = optEl.value.trim();
      });
      var correct = document.getElementById('ecorrect-' + i)?.value || '';
      answer = JSON.stringify({ correct: correct, options: options });
    } else {
      answer = document.getElementById('eanswer-' + i)?.value.trim() || '';
    }

    toSave.push({
      level: q._level,
      course: q._course,
      code: q._code || '',
      year: q._year || '',
      topic: '',
      type: q.type || 'Theory',
      question: questionText,
      answer: answer,
    });
  });

  if (!toSave.length) { showToast('error', 'No questions selected to save.'); return; }

  var saved = 0;
  for (var i = 0; i < toSave.length; i++) {
    var res = await dbAddQuestion(toSave[i]);
    if (res.success) saved++;
  }

  showToast('success', saved + ' of ' + toSave.length + ' questions saved!');
  if (saved > 0) {
    await refreshQuestions();
    updateBadges();
  }
  resetExtract();
}

function resetExtract() {
  extractedQuestions = [];
  document.getElementById('extractResults').style.display = 'none';
  document.getElementById('extractSaveActions').style.display = 'none';
  document.getElementById('extractForm').reset();
  document.getElementById('extractDropZone').classList.remove('has-file');
  document.getElementById('extractFileInfo').textContent = '';
}

/* ─── Material Upload ─────────────────────────────── */
function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active'); });
  document.getElementById('tab-' + tab)?.classList.add('active');
  var tabBtn = document.querySelector('.tab[data-tab="' + tab + '"]');
  if (tabBtn) tabBtn.classList.add('active');
}

function handleFileSelect(e) {
  var file = e.target.files[0];
  var dropZone = document.getElementById('fileDropZone');
  var info = document.getElementById('fileInfo');
  if (!file) return;
  var maxSize = 10 * 1024 * 1024;
  if (file.size > maxSize) { showToast('error', 'File too large. Max 10MB.'); e.target.value = ''; return; }
  var validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain'];
  if (!validTypes.includes(file.type)) { showToast('error', 'Invalid file type. Allowed: PDF, PNG, JPG, DOC, DOCX, PPT, PPTX, TXT.'); e.target.value = ''; return; }
  if (dropZone) dropZone.classList.add('has-file');
  if (info) info.textContent = file.name + ' (' + formatFileSize(file.size) + ')';
}

async function handleUploadMaterial(e) {
  e.preventDefault();
  if (!currentUser) { closeAuthModal(); return; }

  var file = document.getElementById('materialFile').files[0];
  if (!file) { showToast('error', 'Please select a file.'); return; }

  var metadata = {
    level: document.getElementById('mLevel').value,
    course: document.getElementById('mCourse').value.trim(),
    code: document.getElementById('mCode').value.trim(),
    title: document.getElementById('mTitle').value.trim(),
    type: document.getElementById('mType').value,
  };

  if (!metadata.level || !metadata.course || !metadata.title) {
    showToast('error', 'Please fill all required fields.');
    return;
  }

  var res = await dbUploadMaterial(file, metadata);
  if (res.success) {
    e.target.reset();
    var dz = document.getElementById('fileDropZone');
    if (dz) dz.classList.remove('has-file');
    var fi = document.getElementById('fileInfo');
    if (fi) fi.textContent = '';
    showToast('success', 'Material uploaded!');
    await refreshMaterials();
  } else {
    showToast('error', res.error || 'Upload failed.');
  }
}

/* ─── Practice Test & CBT Engine ─────────────────── */
function formatTime(secs) {
  var m = Math.floor(secs / 60);
  var s = secs % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

function setQuizMode(mode) {
  quizMode = mode;
  var input = document.getElementById('quizModeInput');
  if (input) input.value = mode;

  var cardExam = document.getElementById('modeCardExam');
  var cardPractice = document.getElementById('modeCardPractice');
  if (cardExam) cardExam.classList.toggle('active', mode === 'exam');
  if (cardPractice) cardPractice.classList.toggle('active', mode === 'practice');

  var durGroup = document.getElementById('quizDurationGroup');
  if (durGroup) {
    durGroup.style.opacity = mode === 'exam' ? '1' : '0.4';
    durGroup.style.pointerEvents = mode === 'exam' ? 'auto' : 'none';
  }
}

function initPracticeView() {
  if (quizTimerId) { clearInterval(quizTimerId); quizTimerId = null; }
  quizActive = false;
  var setup = document.getElementById('quizSetup');
  var engine = document.getElementById('quizEngine');
  var results = document.getElementById('quizResults');
  if (setup) setup.style.display = 'block';
  if (engine) engine.style.display = 'none';
  if (results) results.style.display = 'none';
  populateQuizFilters();
  loadMatricNumber();
  renderQuizHistory();
}

function loadMatricNumber() {
  var saved = localStorage.getItem('nifes_matric') || '';
  var el = document.getElementById('quizMatric');
  if (el) el.value = saved;
}

function populateQuizFilters() {
  var lSel = document.getElementById('quizLevel');
  var allLevels = ['100', '200', '300', '400', '500'];
  var allowedLevels = allLevels.filter(function(l) { return canAccessLevel(l); });
  if (lSel) {
    if (isAdminUser() || allowedLevels.length > 1) {
      lSel.innerHTML = '<option value="">Select Level</option>' +
        allowedLevels.map(function(l) { return '<option value="' + l + '">' + l + ' Level</option>'; }).join('');
      lSel.value = getUserLevel();
    } else {
      var myLvl = getUserLevel();
      lSel.innerHTML = '<option value="' + myLvl + '" selected>' + myLvl + ' Level (Your Level)</option>';
      lSel.value = myLvl;
    }
  }
  onQuizLevelChange();
}

function onQuizLevelChange() {
  var level = document.getElementById('quizLevel').value;
  var cSel = document.getElementById('quizCourse');
  if (!level) { cSel.innerHTML = '<option value="">All Courses</option>'; return; }
  var courses = [...new Set(questions.filter(function(q) { return q.level === level; }).map(function(q) { return q.course; }))];
  cSel.innerHTML = '<option value="">All Courses</option>' + courses.map(function(c) { return '<option value="' + sanitize(c) + '">' + sanitize(c) + '</option>'; }).join('');
}

function startQuiz() {
  if (!currentUser) {
    showAuthPage();
    showToast('warning', 'Please sign in or create an account to start your CBT practice test.');
    return;
  }
  var level = document.getElementById('quizLevel').value;
  var course = document.getElementById('quizCourse').value;
  var qCount = document.querySelector('input[name="quizCount"]:checked')?.value || '10';
  var qType = document.getElementById('quizType').value;
  var matric = document.getElementById('quizMatric').value.trim();
  quizMode = document.getElementById('quizModeInput')?.value || 'exam';
  quizDurationMins = parseInt(document.getElementById('quizDuration')?.value || '15', 10);

  if (!level) { showToast('error', 'Please select a level.'); return; }
  if (!canAccessLevel(level)) {
    showToast('error', level + ' Level CBT questions require Admin approval.');
    return;
  }
  if (matric) localStorage.setItem('nifes_matric', matric);

  var pool = questions.filter(function(q) { return q.level === level; });
  if (course) pool = pool.filter(function(q) { return q.course === course; });
  if (qType) pool = pool.filter(function(q) { return q.type === qType; });

  if (!pool.length) { showToast('error', 'No questions available for selected filters.'); return; }

  pool = shuffleArray(pool);
  var count = qCount === 'all' ? pool.length : Math.min(parseInt(qCount), pool.length);
  quizQuestions = pool.slice(0, count);
  quizTotal = quizQuestions.length;
  quizIndex = 0;
  quizScore = 0;
  quizMissed = [];
  quizSelectedOption = '';
  quizUserAnswers = new Array(quizTotal).fill(null);
  quizFlagged = new Array(quizTotal).fill(false);
  quizActive = true;
  quizStartTime = Date.now();

  document.getElementById('quizSetup').style.display = 'none';
  document.getElementById('quizEngine').style.display = 'block';
  document.getElementById('quizResults').style.display = 'none';

  // Countdown timer for Timed CBT
  var timerPill = document.getElementById('cbtTimerPill');
  if (quizMode === 'exam' && quizDurationMins > 0) {
    quizTimeLeft = quizDurationMins * 60;
    if (timerPill) timerPill.style.display = 'inline-flex';
    updateTimerDisplay();
    if (quizTimerId) clearInterval(quizTimerId);
    quizTimerId = setInterval(function() {
      if (quizTimeLeft > 0) {
        quizTimeLeft--;
        updateTimerDisplay();
      } else {
        clearInterval(quizTimerId);
        quizTimerId = null;
        showToast('error', 'Time is up! Automatically submitting your test...');
        submitCbtExam(true);
      }
    }, 1000);
  } else {
    if (timerPill) timerPill.style.display = 'none';
  }

  showQuizQuestion();
  renderCbtPalette();
}

function updateTimerDisplay() {
  var display = document.getElementById('cbtTimerDisplay');
  var pill = document.getElementById('cbtTimerPill');
  if (!display || !pill) return;
  display.textContent = formatTime(quizTimeLeft);

  pill.classList.remove('cbt-timer-warning', 'cbt-timer-danger');
  if (quizTimeLeft <= 30) {
    pill.classList.add('cbt-timer-danger');
  } else if (quizTimeLeft <= 120) {
    pill.classList.add('cbt-timer-warning');
  }
}

function showQuizQuestion() {
  if (quizIndex >= quizTotal) {
    if (quizMode === 'exam') {
      openCbtSubmitModal();
      return;
    } else {
      showQuizResults(false);
      return;
    }
  }

  var q = quizQuestions[quizIndex];

  document.getElementById('quizProgress').textContent = 'Question ' + (quizIndex + 1) + ' of ' + quizTotal;
  document.getElementById('quizProgressFill').style.width = (((quizIndex + 1) / quizTotal) * 100) + '%';
  document.getElementById('quizQuestionNum').textContent = 'Question ' + (quizIndex + 1);
  document.getElementById('quizLevelBadge').textContent = q.level + 'L · ' + sanitize(q.course);
  document.getElementById('quizQuestionText').innerHTML = sanitize(q.question);

  var typeBadge = document.getElementById('quizTypeBadge');
  if (typeBadge) typeBadge.textContent = q.type || 'Question';

  var isFlagged = !!quizFlagged[quizIndex];
  var flagBtn = document.getElementById('quizFlagBtn');
  var flagText = document.getElementById('quizFlagText');
  var cardFlagBadge = document.getElementById('quizCardFlagged');
  if (flagBtn) flagBtn.classList.toggle('active', isFlagged);
  if (flagText) flagText.textContent = isFlagged ? 'Flagged ⚑' : 'Flag';
  if (cardFlagBadge) cardFlagBadge.style.display = isFlagged ? 'inline-flex' : 'none';

  var prevBtn = document.getElementById('quizPrevBtn');
  var nextBtn = document.getElementById('quizNextBtn');
  if (prevBtn) prevBtn.disabled = (quizIndex === 0);
  if (nextBtn) {
    if (quizIndex === quizTotal - 1) {
      nextBtn.innerHTML = 'Review & Submit <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>';
    } else {
      nextBtn.innerHTML = 'Next <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>';
    }
  }

  var ansSection = document.getElementById('quizAnswerSection');
  var showBtn = document.getElementById('quizShowBtn');
  var paletteCard = document.getElementById('cbtPaletteCard');

  if (quizMode === 'exam') {
    if (ansSection) ansSection.classList.remove('show');
    if (showBtn) showBtn.style.display = 'none';
    if (paletteCard) paletteCard.style.display = 'block';
  } else {
    if (ansSection) ansSection.classList.remove('show');
    if (showBtn) showBtn.style.display = '';
    document.getElementById('quizGotIt').style.display = 'none';
    document.getElementById('quizMissedIt').style.display = 'none';
    if (paletteCard) paletteCard.style.display = 'block';
  }

  // Render options
  var optsEl = document.getElementById('quizOptions');
  var parsed = extractMCQ(q);
  var currentSelected = quizUserAnswers[quizIndex] || '';

  if (parsed) {
    optsEl.style.display = 'flex';
    var labels = ['A', 'B', 'C', 'D'];
    optsEl.innerHTML = labels.map(function(l) {
      var isSelected = (currentSelected === l);
      return '<div class="quiz-option' + (isSelected ? ' selected' : '') + '" data-opt="' + l + '" onclick="selectQuizOption(this,\'' + l + '\')">' +
        '<input type="radio" name="qopt" id="qopt-' + l + '" style="display:none"' + (isSelected ? ' checked' : '') + '>' +
        '<span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:var(--radius-sm);background:var(--color-surface-dynamic);font-weight:600;font-size:var(--text-xs);flex-shrink:0">' + l + '</span>' +
        '<span>' + sanitize(parsed.options[l] || '') + '</span></div>';
    }).join('');
  } else {
    optsEl.style.display = 'none';
  }

  var ansText = q.answer ? (parsed ? (parsed.correct ? 'Correct Answer: <strong>' + parsed.correct + '</strong>' : 'Solution not provided yet.') : sanitize(q.answer).replace(/\n/g, '<br>')) : 'Solution not provided yet.';
  document.getElementById('quizAnswerBox').innerHTML = ansText;

  renderCbtPalette();
}

function selectQuizOption(el, label) {
  var parent = document.getElementById('quizOptions');
  var all = parent.querySelectorAll('.quiz-option');
  all.forEach(function(o) { o.classList.remove('selected'); });
  el.classList.add('selected');
  
  quizUserAnswers[quizIndex] = label;
  quizSelectedOption = label;
  renderCbtPalette();
}

function toggleQuizFlag() {
  quizFlagged[quizIndex] = !quizFlagged[quizIndex];
  var isFlagged = quizFlagged[quizIndex];
  var flagBtn = document.getElementById('quizFlagBtn');
  var flagText = document.getElementById('quizFlagText');
  var cardFlagBadge = document.getElementById('quizCardFlagged');
  if (flagBtn) flagBtn.classList.toggle('active', isFlagged);
  if (flagText) flagText.textContent = isFlagged ? 'Flagged ⚑' : 'Flag';
  if (cardFlagBadge) cardFlagBadge.style.display = isFlagged ? 'inline-flex' : 'none';
  renderCbtPalette();
}

function quizPrev() {
  if (quizIndex > 0) {
    quizIndex--;
    showQuizQuestion();
  }
}

function quizNext() {
  if (quizIndex < quizTotal - 1) {
    quizIndex++;
    showQuizQuestion();
  } else {
    if (quizMode === 'exam') {
      openCbtSubmitModal();
    } else {
      showQuizResults(false);
    }
  }
}

function jumpToQuizQuestion(idx) {
  if (idx >= 0 && idx < quizTotal) {
    quizIndex = idx;
    showQuizQuestion();
  }
}

function renderCbtPalette() {
  var grid = document.getElementById('cbtPaletteGrid');
  if (!grid) return;
  grid.innerHTML = quizQuestions.map(function(q, i) {
    var isCurrent = (i === quizIndex);
    var isAnswered = (quizUserAnswers[i] !== null && quizUserAnswers[i] !== undefined);
    var isFlagged = !!quizFlagged[i];
    
    var cls = 'cbt-palette-btn';
    if (isCurrent) cls += ' current';
    if (isAnswered) cls += ' answered';
    if (isFlagged) cls += ' flagged';

    return '<button type="button" class="' + cls + '" onclick="jumpToQuizQuestion(' + i + ')" title="Question ' + (i + 1) + '">' +
      (i + 1) + '</button>';
  }).join('');
}

function openCbtSubmitModal() {
  var answeredCount = quizUserAnswers.filter(function(a) { return a !== null; }).length;
  var unansweredCount = quizTotal - answeredCount;
  var flaggedCount = quizFlagged.filter(Boolean).length;

  document.getElementById('modalTotalQ').textContent = quizTotal;
  document.getElementById('modalAnsweredQ').textContent = answeredCount;
  document.getElementById('modalUnansweredQ').textContent = unansweredCount;
  document.getElementById('modalFlaggedQ').textContent = flaggedCount;

  document.getElementById('cbtSubmitModal').classList.remove('hidden');
}

function closeCbtSubmitModal() {
  document.getElementById('cbtSubmitModal').classList.add('hidden');
}

function confirmCbtSubmit() {
  closeCbtSubmitModal();
  submitCbtExam(false);
}

function submitCbtExam(autoSubmitted) {
  if (quizTimerId) {
    clearInterval(quizTimerId);
    quizTimerId = null;
  }
  quizEndTime = Date.now();
  quizActive = false;

  quizScore = 0;
  quizMissed = [];

  quizQuestions.forEach(function(q, i) {
    var parsed = extractMCQ(q);
    var userAns = quizUserAnswers[i];
    var isCorrect = false;

    if (parsed && parsed.correct) {
      if (userAns === parsed.correct) {
        isCorrect = true;
      }
    }

    if (isCorrect) {
      quizScore++;
    } else {
      quizMissed.push({
        question: q,
        index: i,
        userAnswer: userAns,
        correctAnswer: parsed?.correct || q.answer || '',
        flagged: !!quizFlagged[i]
      });
    }
  });

  showQuizResults(autoSubmitted);
}

function showQuizAnswer() {
  var ansSection = document.getElementById('quizAnswerSection');
  ansSection.classList.add('show');
  document.getElementById('quizShowBtn').style.display = 'none';
  document.getElementById('quizGotIt').style.display = '';
  document.getElementById('quizMissedIt').style.display = '';

  var parsed = extractMCQ(quizQuestions[quizIndex]);
  if (parsed) {
    var optsEl = document.getElementById('quizOptions');
    var all = optsEl.querySelectorAll('.quiz-option');
    all.forEach(function(o) {
      var l = o.getAttribute('data-opt');
      if (parsed.correct && l === parsed.correct) { o.classList.remove('selected', 'wrong'); o.classList.add('correct'); }
      else if (l === quizSelectedOption) { o.classList.remove('selected', 'correct'); o.classList.add('wrong'); }
    });
  }
}

function quizGotIt() {
  quizScore++;
  quizIndex++;
  showQuizQuestion();
}

function quizMissedIt() {
  quizMissed.push({
    question: quizQuestions[quizIndex],
    index: quizIndex,
    userAnswer: quizSelectedOption || 'None',
    correctAnswer: quizQuestions[quizIndex].answer || '',
    flagged: !!quizFlagged[quizIndex]
  });
  quizIndex++;
  showQuizQuestion();
}

function showQuizResults(autoSubmitted) {
  quizActive = false;
  if (quizTimerId) { clearInterval(quizTimerId); quizTimerId = null; }
  document.getElementById('quizEngine').style.display = 'none';
  document.getElementById('quizResults').style.display = 'block';

  var pct = Math.round((quizScore / quizTotal) * 100);
  var wrong = quizTotal - quizScore;
  var durationSecs = Math.max(1, Math.round(((quizEndTime || Date.now()) - (quizStartTime || Date.now())) / 1000));
  var paceSecs = Math.round(durationSecs / (quizTotal || 1));

  document.getElementById('resultScore').textContent = quizScore + ' / ' + quizTotal;
  document.getElementById('resCorrectCount').textContent = quizScore;
  document.getElementById('resWrongCount').textContent = wrong;
  document.getElementById('resTimeSpent').textContent = formatTime(durationSecs);
  document.getElementById('resPace').textContent = paceSecs + 's / Q';

  var iconEl = document.getElementById('resultIcon');
  var labelEl = document.getElementById('resultLabel');
  if (pct === 100) { iconEl.textContent = '🏆'; labelEl.textContent = 'Flawless Victory! Perfect CBT Score!'; }
  else if (pct >= 80) { iconEl.textContent = '🎉'; labelEl.textContent = 'Outstanding! Distinction standard.'; }
  else if (pct >= 70) { iconEl.textContent = '👏'; labelEl.textContent = 'Great performance! Solid understanding.'; }
  else if (pct >= 50) { iconEl.textContent = '👍'; labelEl.textContent = 'Good effort! Review the missed questions below.'; }
  else if (pct >= 30) { iconEl.textContent = '💪'; labelEl.textContent = 'Keep practicing! Steady repetition brings mastery.'; }
  else { iconEl.textContent = '📚'; labelEl.textContent = 'Time to review the lecture notes and try again!'; }

  var pctEl = document.getElementById('resultPct');
  pctEl.textContent = pct + '%';
  pctEl.className = 'quiz-result-pct ' + (pct >= 70 ? 'good' : pct >= 50 ? 'ok' : 'bad');

  var fillEl = document.getElementById('resultFill');
  fillEl.style.width = pct + '%';
  var fillClass = pct >= 70 ? 'good' : pct >= 50 ? 'ok' : 'bad';
  fillEl.className = 'quiz-result-fill ' + fillClass;

  // Update Review Filter Counters
  var flaggedCount = quizFlagged.filter(Boolean).length;
  document.getElementById('countReviewAll').textContent = quizTotal;
  document.getElementById('countReviewCorrect').textContent = quizScore;
  document.getElementById('countReviewMissed').textContent = quizMissed.length;
  document.getElementById('countReviewFlagged').textContent = flaggedCount;

  currentReviewFilter = 'all';
  renderCbtReviewList();

  document.getElementById('resultRetryBtn').style.display = quizMissed.length ? '' : 'none';

  // Save Mock CBT Session to DB
  dbSaveQuizSession({
    matric_number: localStorage.getItem('nifes_matric') || '',
    level: quizQuestions[0]?.level || '',
    course: quizQuestions[0]?.course || '',
    question_type: quizMode === 'exam' ? 'Timed CBT' : 'Practice',
    score: quizScore,
    total: quizTotal,
    missed_data: quizMissed.map(function(m) { return m.question || m; })
  });
}

function filterCbtReview(filterType, btn) {
  currentReviewFilter = filterType;
  var allBtns = document.querySelectorAll('.cbt-review-filter-tabs .tab-btn');
  allBtns.forEach(function(b) { b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  renderCbtReviewList();
}

function renderCbtReviewList() {
  var container = document.getElementById('resultMissed');
  if (!container) return;

  var itemsToRender = [];

  quizQuestions.forEach(function(q, idx) {
    var parsed = extractMCQ(q);
    var userChoice = quizUserAnswers[idx];
    var isCorrect = (parsed && parsed.correct && userChoice === parsed.correct);
    var isFlagged = !!quizFlagged[idx];

    var match = false;
    if (currentReviewFilter === 'all') match = true;
    else if (currentReviewFilter === 'correct' && isCorrect) match = true;
    else if (currentReviewFilter === 'missed' && !isCorrect) match = true;
    else if (currentReviewFilter === 'flagged' && isFlagged) match = true;

    if (match) {
      itemsToRender.push({
        question: q,
        index: idx,
        userChoice: userChoice,
        parsed: parsed,
        isCorrect: isCorrect,
        isFlagged: isFlagged
      });
    }
  });

  if (!itemsToRender.length) {
    container.innerHTML = '<p style="color:var(--color-text-muted);text-align:center;padding:var(--space-6)">No questions match this filter.</p>';
    return;
  }

  container.innerHTML = itemsToRender.map(function(item) {
    var q = item.question;
    var statusClass = item.isCorrect ? 'correct' : (item.userChoice ? 'wrong' : 'skipped');
    var statusLabel = item.isCorrect ? '✓ Correct' : (item.userChoice ? '✕ Incorrect' : '○ Skipped');
    var flagBadge = item.isFlagged ? '<span class="flag-badge">⚑ Flagged</span>' : '';
    
    var renderedOptions = renderMCQOptions(q) || sanitize(q.answer).replace(/\n/g, '<br>');
    var userChoiceDisplay = item.userChoice ? '<strong>Option ' + item.userChoice + '</strong>' : '<span style="color:var(--color-text-muted)">No answer selected</span>';

    return '<div class="review-item-card">' +
      '<div class="review-item-header">' +
        '<span style="font-weight:700;font-size:var(--text-sm)">Question ' + (item.index + 1) + ' · ' + q.level + 'L ' + sanitize(q.course) + '</span>' +
        '<div style="display:flex;align-items:center;gap:var(--space-2)">' +
          flagBadge +
          '<span class="review-status-tag ' + statusClass + '">' + statusLabel + '</span>' +
        '</div>' +
      '</div>' +
      '<p style="margin-bottom:var(--space-3);color:var(--color-text);font-size:var(--text-sm);line-height:1.6">' + sanitize(q.question) + '</p>' +
      '<div style="font-size:var(--text-xs);margin-bottom:var(--space-2);color:var(--color-text-muted)">Your Answer: ' + userChoiceDisplay + '</div>' +
      '<div style="background:var(--color-surface-offset);border-left:3px solid var(--color-primary);padding:var(--space-2) var(--space-3);border-radius:var(--radius-sm);font-size:var(--text-xs);line-height:1.6">' +
        renderedOptions +
      '</div>' +
    '</div>';
  }).join('');
}

function retryMissed() {
  if (!quizMissed.length) return;
  quizQuestions = shuffleArray(quizMissed.map(function(m) { return m.question || m; }));
  quizTotal = quizQuestions.length;
  quizIndex = 0;
  quizScore = 0;
  quizMissed = [];
  quizSelectedOption = '';
  quizUserAnswers = new Array(quizTotal).fill(null);
  quizFlagged = new Array(quizTotal).fill(false);
  quizActive = true;
  quizStartTime = Date.now();

  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizEngine').style.display = 'block';

  var timerPill = document.getElementById('cbtTimerPill');
  if (quizMode === 'exam' && quizDurationMins > 0) {
    quizTimeLeft = Math.ceil(quizDurationMins * (quizTotal / 10)) * 60;
    if (timerPill) timerPill.style.display = 'inline-flex';
    updateTimerDisplay();
    if (quizTimerId) clearInterval(quizTimerId);
    quizTimerId = setInterval(function() {
      if (quizTimeLeft > 0) {
        quizTimeLeft--;
        updateTimerDisplay();
      } else {
        clearInterval(quizTimerId);
        quizTimerId = null;
        showToast('error', 'Time is up! Submitting your retry exam...');
        submitCbtExam(true);
      }
    }, 1000);
  }

  showQuizQuestion();
  renderCbtPalette();
}

function newTest() {
  initPracticeView();
}

function installPWA() {
  if (!deferredPWAInstallPrompt) return;
  deferredPWAInstallPrompt.prompt();
  deferredPWAInstallPrompt.userChoice.then(function(res) {
    if (res.outcome === 'accepted') {
      showToast('success', 'NIFES Study Hub has been installed to your device!');
    }
    deferredPWAInstallPrompt = null;
    var btn = document.getElementById('pwaInstallBtn');
    if (btn) btn.style.display = 'none';
  });
}

function shuffleArray(arr) {
  var a = [].concat(arr);
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

/* ─── Materials View ──────────────────────────────── */
function renderMaterialsView() {
  var accessibleMats = getAccessibleMaterials();
  var matLvlSel = document.getElementById('matFilterLevel');
  if (matLvlSel && !isAdminUser()) {
    var myLvl = getUserLevel();
    matLvlSel.innerHTML = '<option value="' + myLvl + '" selected>' + myLvl + ' Level (Your Level)</option>';
    matLvlSel.value = myLvl;
  }
  var levelFilter = matLvlSel?.value || '';
  var courseFilter = document.getElementById('matFilterCourse')?.value || '';

  // Populate course dropdown from accessible materials
  var courseSel = document.getElementById('matFilterCourse');
  if (courseSel) {
    var courses = [...new Set(accessibleMats.map(function(m) { return m.course; }))].sort();
    var prev = courseSel.value;
    courseSel.innerHTML = '<option value="">All Courses</option>' + courses.map(function(c) {
      return '<option value="' + sanitize(c) + '"' + (c === prev ? ' selected' : '') + '>' + sanitize(c) + '</option>';
    }).join('');
    if (prev) courseSel.value = prev;
  }

  var filtered = accessibleMats.filter(function(m) {
    if (levelFilter && m.level !== levelFilter) return false;
    if (courseFilter && m.course !== courseFilter) return false;
    return true;
  });

  var pqMats = filtered.filter(function(m) { return m.type === 'Past Question PDF'; });
  var otherMats = filtered.filter(function(m) { return m.type !== 'Past Question PDF'; });

  document.getElementById('pqMatsGrid').innerHTML = pqMats.map(renderMaterialCard).join('') ||
    '<div class="empty-state" style="grid-column:1/-1"><h3>No past question PDFs yet</h3><p>Upload PQs from the Contribute page.</p></div>';
  document.getElementById('otherMatsGrid').innerHTML = otherMats.map(renderMaterialCard).join('') ||
    '<div class="empty-state" style="grid-column:1/-1"><h3>No other materials yet</h3><p>Upload lecture notes and textbooks from the Contribute page.</p></div>';

  document.getElementById('pqMatsCount').textContent = pqMats.length + ' file' + (pqMats.length !== 1 ? 's' : '');
  document.getElementById('otherMatsCount').textContent = otherMats.length + ' file' + (otherMats.length !== 1 ? 's' : '');
  var countText = filtered.length + ' file' + (filtered.length !== 1 ? 's' : '');
  if (levelFilter) countText += ' (' + levelFilter + 'L)';
  document.getElementById('materialsSubtitle').textContent = countText;
}

function switchMaterialsTab(tab) {
  document.querySelectorAll('#view-materials .tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('#view-materials .tab-content').forEach(function(c) { c.classList.remove('active'); });
  var tabBtn = document.querySelector('#view-materials .tab[data-tab="' + tab + '"]');
  if (tabBtn) tabBtn.classList.add('active');
  document.getElementById('tab-' + tab).classList.add('active');
}

/* ─── Search ──────────────────────────────────────── */
function toggleSearch() {
  searchVisible = !searchVisible;
  var wrap = document.getElementById('searchWrap');
  wrap.style.display = searchVisible ? 'block' : 'none';
  if (searchVisible) document.getElementById('searchInput').focus();
}

function handleSearch(val) {
  if (!val.trim()) { navigate('dashboard'); return; }
  var q = val.toLowerCase();
  var results = getAccessibleQuestions().filter(function(qu) {
    return qu.question.toLowerCase().includes(q) || qu.course.toLowerCase().includes(q) ||
      (qu.topic || '').toLowerCase().includes(q) || (qu.answer || '').toLowerCase().includes(q);
  });
  navigate('search');
  document.getElementById('searchTitle').textContent = '"' + sanitize(val) + '" — ' + results.length + ' result' + (results.length !== 1 ? 's' : '');
  document.getElementById('searchList').innerHTML = results.length
    ? results.map(function(r) { return renderPQItem(r); }).join('')
    : '<div class="empty-state"><div class="empty-state-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg></div><h3>No results found</h3><p>Try different keywords.</p></div>';
}

/* ─── Badges ──────────────────────────────────────── */
function updateBadges() {
  updateLevelLocksUI();
  ['100', '200', '300', '400', '500'].forEach(function(l) {
    var el = document.getElementById('badge-' + l);
    if (!el) return;
    if (canAccessLevel(l)) {
      el.textContent = questions.filter(function(q) { return q.level === l; }).length;
    } else {
      el.textContent = '🔒';
    }
  });
  var matsEl = document.getElementById('badge-materials');
  if (matsEl) matsEl.textContent = getAccessibleMaterials().length;
}

/* ─── Toast ───────────────────────────────────────── */
function showToast(type, message) {
  var id = type === 'error' ? 'errorToast' : 'successToast';
  var el = document.getElementById(id);
  if (!el) return;
  var span = el.querySelector('span');
  if (span) span.textContent = message;
  el.classList.add('show');
  setTimeout(function() { el.classList.remove('show'); }, 3500);
}

/* ─── Multi-Theme System ──────────────────────────── */
var AVAILABLE_THEMES = {
  light:  { label: 'Parchment',    metaColor: '#f6f4ee' },
  dark:   { label: 'Midnight Ink', metaColor: '#141615' },
  sepia:  { label: 'Warm Sepia',   metaColor: '#f3ead8' },
  ocean:  { label: 'Ocean Slate',  metaColor: '#0f172a' },
  forest: { label: 'Forest Study', metaColor: '#0f1c16' },
  indigo: { label: 'Royal Indigo', metaColor: '#f4f6fb' }
};

function initTheme() {
  var saved = localStorage.getItem('nifes_theme');
  var theme = (saved && AVAILABLE_THEMES[saved]) ? saved : 'light';
  applyTheme(theme, false);
}

function applyTheme(theme, persist) {
  if (!AVAILABLE_THEMES[theme]) theme = 'light';
  document.documentElement.setAttribute('data-theme', theme);
  if (persist !== false) {
    localStorage.setItem('nifes_theme', theme);
  }
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', AVAILABLE_THEMES[theme].metaColor);

  document.querySelectorAll('.theme-option, .profile-theme-chip').forEach(function(el) {
    el.classList.toggle('active', el.getAttribute('data-theme-choice') === theme);
  });
}

function setTheme(theme) {
  applyTheme(theme, true);
  closeThemeMenu();
  if (AVAILABLE_THEMES[theme]) {
    showToast('success', 'Theme set to ' + AVAILABLE_THEMES[theme].label);
  }
}

function toggleThemeMenu(e) {
  if (e && e.stopPropagation) e.stopPropagation();
  var menu = document.getElementById('themeDropdown');
  if (menu) menu.classList.toggle('show');
}

function closeThemeMenu() {
  var menu = document.getElementById('themeDropdown');
  if (menu) menu.classList.remove('show');
}

function toggleTheme() {
  var keys = Object.keys(AVAILABLE_THEMES);
  var current = document.documentElement.getAttribute('data-theme') || 'light';
  var next = keys[(keys.indexOf(current) + 1) % keys.length];
  setTheme(next);
}

document.addEventListener('click', function(e) {
  var wrap = document.getElementById('themePickerWrap');
  if (wrap && !wrap.contains(e.target)) {
    closeThemeMenu();
  }
});

/* ─── Mobile Drawer ──────────────────────────────── */
function toggleMoreDrawer() {
  var drawer = document.getElementById('moreDrawer');
  var overlay = document.getElementById('drawerOverlay');
  var isOpen = drawer?.classList.contains('show');
  if (drawer) drawer.classList.toggle('show', !isOpen);
  if (overlay) overlay.classList.toggle('show', !isOpen);
}

function closeMoreDrawer() {
  var drawer = document.getElementById('moreDrawer');
  var overlay = document.getElementById('drawerOverlay');
  if (drawer) drawer.classList.remove('show');
  if (overlay) overlay.classList.remove('show');
}

function drawerNav(view) {
  closeMoreDrawer();
  navigate(view);
}
