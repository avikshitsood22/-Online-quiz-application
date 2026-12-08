/**
 * views/auth.js
 * Student Authentication (Login, Registration, Demo Sign-In, Logout)
 * and Student Profile Management with full saved quiz history.
 */

import { DEFAULT_AVATAR_PATH } from '../data.js';
import { icon } from '../icons.js';
import {
  getAttemptsForStudent,
  getCurrentUser,
  getStudents,
  loginStudent,
  registerStudent,
  setCurrentUserId,
  updateStudentProfile,
} from '../storage.js';
import {
  downloadResultPDF,
  escapeHtml,
  formatDate,
  formatDurationVerbose,
  showToast,
} from '../utils.js';

/**
 * Renders Login & Student Registration view.
 */
export function renderAuthView(container, app) {
  let mode = 'login';

  function renderForm() {
    container.innerHTML = `
      <div class="container page-enter">
        <div class="auth-shell glass-panel">
          <div style="margin-bottom:20px;">
            <h1 style="font-size:1.6rem;margin-bottom:6px;">
              ${mode === 'login' ? 'Student Portal Sign In' : 'Create Student Account'}
            </h1>
            <p class="meta-line">
              ${
                mode === 'login'
                  ? 'Access your saved quiz history, analytics, and verified scorecards.'
                  : 'Register with your name and academic email to track progress.'
              }
            </p>
          </div>

          <div class="segmented-bar" role="tablist">
            <button type="button" class="segmented-btn ${mode === 'login' ? 'is-active' : ''}" id="tab-login">
              Sign In
            </button>
            <button type="button" class="segmented-btn ${mode === 'register' ? 'is-active' : ''}" id="tab-register">
              Register
            </button>
          </div>

          <form id="auth-form" style="display:flex;flex-direction:column;gap:14px;">
            ${
              mode === 'register'
                ? `
                  <div class="form-field">
                    <label class="form-label" for="auth-name">Full Name</label>
                    <input type="text" id="auth-name" class="form-input" placeholder="e.g. Jordan Patel" required />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="auth-dept">Academic Department</label>
                    <input type="text" id="auth-dept" class="form-input" placeholder="e.g. Computer Science" value="Computer Science" />
                  </div>
                `
                : ''
            }

            <div class="form-field">
              <label class="form-label" for="auth-email">Student Email</label>
              <input
                type="email"
                id="auth-email"
                class="form-input"
                placeholder="student@meridian.edu"
                value="${mode === 'login' ? 'clara.vance@meridian.edu' : ''}"
                required
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="auth-password">Password</label>
              <input
                type="password"
                id="auth-password"
                class="form-input"
                placeholder="Minimum 6 characters"
                value="${mode === 'login' ? 'password123' : ''}"
                minlength="6"
                required
              />
            </div>

            <p id="auth-error" style="color:var(--color-danger);font-size:0.85rem;display:none;"></p>

            <button type="submit" class="btn btn-gradient btn-lg" style="margin-top:6px;">
              ${mode === 'login' ? 'Sign In to Portal' : 'Create Account & Continue'}
            </button>
          </form>

          <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <span class="meta-line">Quick preview with sample history:</span>
            <button type="button" class="btn btn-secondary btn-sm" id="demo-login-btn">
              Use Demo Scholar
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#tab-login')?.addEventListener('click', () => {
      mode = 'login';
      renderForm();
    });

    container.querySelector('#tab-register')?.addEventListener('click', () => {
      mode = 'register';
      renderForm();
    });

    container.querySelector('#demo-login-btn')?.addEventListener('click', () => {
      const first = getStudents()[0];
      if (first) {
        setCurrentUserId(first.id);
        app.refreshChrome();
        showToast(`Signed in as ${first.name}.`, 'success');
        app.navigate('dashboard');
      }
    });

    container.querySelector('#auth-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = container.querySelector('#auth-email')?.value || '';
      const password = container.querySelector('#auth-password')?.value || '';
      const errEl = container.querySelector('#auth-error');

      if (mode === 'login') {
        const res = loginStudent(email, password);
        if (res.error) {
          if (errEl) {
            errEl.textContent = res.error;
            errEl.style.display = 'block';
          }
          return;
        }
        app.refreshChrome();
        showToast(`Welcome back, ${res.student.name}.`, 'success');
        app.navigate('dashboard');
      } else {
        const name = container.querySelector('#auth-name')?.value || '';
        const department = container.querySelector('#auth-dept')?.value || '';
        const res = registerStudent({ name, email, password, department });
        if (res.error) {
          if (errEl) {
            errEl.textContent = res.error;
            errEl.style.display = 'block';
          }
          return;
        }
        app.refreshChrome();
        showToast(`Account created. Welcome, ${res.student.name}.`, 'success');
        app.navigate('dashboard');
      }
    });
  }

  renderForm();
}

/**
 * Renders Student Profile Management & Personal Quiz History view.
 */
export function renderProfileView(container, app) {
  const user = getCurrentUser();
  if (!user) {
    app.navigate('auth');
    return;
  }

  const attempts = getAttemptsForStudent(user.id);
  const avgScore =
    attempts.length > 0
      ? (attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length).toFixed(1)
      : '0.0';

  container.innerHTML = `
    <div class="container page-enter">
      <div class="section-header">
        <div>
          <h1 class="section-title">Student Profile &amp; Transcript</h1>
          <p class="section-subtitle">
            Manage your academic details and review every examination recorded under your account.
          </p>
        </div>
        <button type="button" class="btn btn-secondary" id="profile-logout-btn">
          ${icon('logout', 16)}
          <span>Sign Out</span>
        </button>
      </div>

      <div class="profile-grid">
        <!-- Left: Edit Student Profile Form -->
        <section class="glass-panel">
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:20px;">
            <img
              src="${escapeHtml(user.avatar || DEFAULT_AVATAR_PATH)}"
              alt="${escapeHtml(user.name)}"
              class="avatar-img"
              referrerpolicy="no-referrer"
              onerror="this.src='${DEFAULT_AVATAR_PATH}'"
            />
            <div>
              <h2 style="font-size:1.15rem;">${escapeHtml(user.name)}</h2>
              <div class="meta-line">
                <span class="tabular">${escapeHtml(user.studentId)}</span>
                <span class="meta-sep">&middot;</span>
                <span>Avg ${avgScore}%</span>
              </div>
            </div>
          </div>

          <form id="profile-edit-form" style="display:flex;flex-direction:column;gap:14px;">
            <div class="form-field">
              <label class="form-label" for="prof-name">Full Name</label>
              <input type="text" id="prof-name" class="form-input" value="${escapeHtml(user.name)}" required />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-email">Email Address</label>
              <input type="email" id="prof-email" class="form-input" value="${escapeHtml(user.email)}" required />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-dept">Department / Major</label>
              <input type="text" id="prof-dept" class="form-input" value="${escapeHtml(user.department)}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-bio">Academic Bio</label>
              <textarea id="prof-bio" class="form-textarea">${escapeHtml(user.bio || '')}</textarea>
            </div>

            <button type="submit" class="btn btn-primary" style="margin-top:4px;">
              Save Profile Changes
            </button>
          </form>
        </section>

        <!-- Right: Complete Personal Quiz History -->
        <section class="glass-panel">
          <div class="chart-card-head">
            <div>
              <h2 style="font-size:1.15rem;">Complete Examination History</h2>
              <p class="meta-line">${attempts.length} graded attempts saved in localStorage</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="prof-new-quiz-btn">
              Take New Quiz
            </button>
          </div>

          ${
            attempts.length > 0
              ? `
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Examination</th>
                        <th>Date</th>
                        <th class="num-col">Marks</th>
                        <th class="num-col">Score</th>
                        <th>Status</th>
                        <th style="text-align:right;">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${attempts
                        .map(
                          (a) => `
                            <tr>
                              <td>
                                <div style="font-weight:600;">${escapeHtml(a.quizTitle)}</div>
                                <div class="meta-line">
                                  <span>${escapeHtml(a.category)}</span>
                                  <span class="meta-sep">&middot;</span>
                                  <span>${formatDurationVerbose(a.timeTakenSeconds)}</span>
                                </div>
                              </td>
                              <td style="white-space:nowrap;color:var(--text-muted);">${formatDate(a.completedAt)}</td>
                              <td class="num-col">${a.marksObtained} / ${a.totalMarks}</td>
                              <td class="num-col" style="font-weight:600;">${a.percentage.toFixed(1)}%</td>
                              <td>
                                <span class="status-label ${a.passed ? 'status-label--pass' : 'status-label--fail'}">
                                  ${icon(a.passed ? 'checkCircle' : 'xCircle', 15)}
                                  <span>${a.passed ? 'Pass' : 'Fail'}</span>
                                </span>
                              </td>
                              <td style="text-align:right;white-space:nowrap;">
                                <div class="table-actions">
                                  <button type="button" class="btn btn-secondary btn-sm" data-prof-review="${escapeHtml(a.id)}">Review</button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-prof-pdf="${escapeHtml(a.id)}" aria-label="Download PDF">
                                    ${icon('download', 15)}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
              : `<div class="empty-state">
                   <p>You have not completed any quizzes yet.</p>
                 </div>`
          }
        </section>
      </div>
    </div>
  `;

  container.querySelector('#profile-logout-btn')?.addEventListener('click', () => {
    setCurrentUserId(null);
    app.refreshChrome();
    showToast('You have been signed out.', 'info');
    app.navigate('auth');
  });

  container.querySelector('#prof-new-quiz-btn')?.addEventListener('click', () => {
    app.navigate('quizzes');
  });

  container.querySelector('#profile-edit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const updated = updateStudentProfile(user.id, {
      name: container.querySelector('#prof-name')?.value.trim() || user.name,
      email: container.querySelector('#prof-email')?.value.trim().toLowerCase() || user.email,
      department: container.querySelector('#prof-dept')?.value.trim() || 'General Studies',
      bio: container.querySelector('#prof-bio')?.value.trim() || '',
    });
    if (updated) {
      app.refreshChrome();
      showToast('Student profile updated successfully.', 'success');
      renderProfileView(container, app);
    }
  });

  container.querySelectorAll('[data-prof-review]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.navigate('result', { attemptId: btn.getAttribute('data-prof-review') });
    });
  });

  container.querySelectorAll('[data-prof-pdf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = attempts.find((a) => a.id === btn.getAttribute('data-prof-pdf'));
      if (found) downloadResultPDF(found, user);
    });
  });
}
