/**
 * views/dashboard.js
 * Student Home Dashboard featuring welcome header, student profile summary,
 * KPI statistics with progress bars, Chart.js analytics, recent quiz history,
 * and upcoming scheduled quizzes.
 */

import { renderCategoryPerformanceChart, renderScoreTrendChart } from '../charts.js';
import { DEFAULT_AVATAR_PATH } from '../data.js';
import { icon } from '../icons.js';
import {
  getAttemptsForStudent,
  getCurrentUser,
  getQuizzes,
  loadQuizProgress,
} from '../storage.js';
import {
  downloadResultPDF,
  escapeHtml,
  formatDate,
  formatDurationVerbose,
} from '../utils.js';

export function renderDashboardView(container, app) {
  const user = getCurrentUser();
  const quizzes = getQuizzes();
  const availableQuizzes = quizzes.filter((q) => !q.isUpcoming);
  const upcomingQuizzes = quizzes.filter((q) => q.isUpcoming);
  const attempts = user ? getAttemptsForStudent(user.id) : [];
  const savedProgress = loadQuizProgress();

  const totalAttempted = attempts.length;
  const averageScore =
    totalAttempted > 0
      ? attempts.reduce((sum, a) => sum + a.percentage, 0) / totalAttempted
      : 0;
  const bestScore =
    totalAttempted > 0 ? Math.max(...attempts.map((a) => a.percentage)) : 0;
  const passCount = attempts.filter((a) => a.passed).length;
  const completionRatio =
    availableQuizzes.length > 0
      ? Math.min(100, Math.round((new Set(attempts.map((a) => a.quizId)).size / availableQuizzes.length) * 100))
      : 0;

  const avatarSrc = user?.avatar || DEFAULT_AVATAR_PATH;

  container.innerHTML = `
    <div class="container page-enter">
      <!-- Welcome Header & Student Profile Summary -->
      <section class="dashboard-welcome">
        <div class="student-identity">
          <img
            src="${escapeHtml(avatarSrc)}"
            alt="${escapeHtml(user ? user.name : 'Guest Student')}"
            class="avatar-img"
            referrerpolicy="no-referrer"
            onerror="this.src='${DEFAULT_AVATAR_PATH}'"
          />
          <div>
            <h1 style="font-size:clamp(1.5rem,2.6vw,2.1rem);">
              Welcome back, ${escapeHtml(user ? user.name : 'Guest Scholar')}
            </h1>
            <div class="meta-line" style="margin-top:4px;">
              ${
                user
                  ? `
                    <span>${escapeHtml(user.studentId)}</span>
                    <span class="meta-sep" aria-hidden="true">&middot;</span>
                    <span>${escapeHtml(user.department)}</span>
                    <span class="meta-sep" aria-hidden="true">&middot;</span>
                    <span>${escapeHtml(user.email)}</span>
                  `
                  : `<span>Sign in to save personal quiz history and manage your student profile.</span>`
              }
            </div>
          </div>
        </div>

        <div class="control-group">
          <button type="button" class="btn btn-secondary" id="dash-profile-btn">
            ${icon('user', 16)}
            <span>${user ? 'Manage Profile' : 'Sign In / Register'}</span>
          </button>
          <button type="button" class="btn btn-primary" id="dash-browse-btn">
            <span>Take a Quiz</span>
            ${icon('arrowRight', 16)}
          </button>
        </div>
      </section>

      ${
        savedProgress
          ? `
            <div class="resume-banner">
              <div>
                <div style="font-weight:600;color:var(--text-primary);">
                  Unfinished Examination Saved: ${escapeHtml(savedProgress.quizTitle)}
                </div>
                <div class="meta-line" style="margin-top:2px;">
                  <span>Question ${savedProgress.currentIndex + 1} of ${savedProgress.questions.length}</span>
                  <span class="meta-sep">&middot;</span>
                  <span class="tabular">${Math.ceil(savedProgress.remainingSeconds / 60)} min remaining</span>
                </div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="dash-resume-btn">
                Resume Examination
              </button>
            </div>
          `
          : ''
      }

      <!-- 4-Column KPI Statistics Strip -->
      <section class="kpi-strip" aria-label="Student performance summary">
        <article class="kpi-card">
          <span class="kpi-label">Total Available Quizzes</span>
          <span class="kpi-value tabular">${availableQuizzes.length}</span>
          <span class="kpi-sub">${upcomingQuizzes.length} upcoming scheduled</span>
          <div class="progress-track">
            <div class="progress-fill" style="width:${completionRatio}%"></div>
          </div>
        </article>

        <article class="kpi-card">
          <span class="kpi-label">Quizzes Attempted</span>
          <span class="kpi-value tabular">${totalAttempted}</span>
          <span class="kpi-sub">${passCount} passed &middot; ${totalAttempted - passCount} below threshold</span>
          <div class="progress-track">
            <div class="progress-fill" style="width:${totalAttempted > 0 ? Math.round((passCount / totalAttempted) * 100) : 0}%"></div>
          </div>
        </article>

        <article class="kpi-card">
          <span class="kpi-label">Average Score</span>
          <span class="kpi-value tabular">${averageScore.toFixed(1)}%</span>
          <span class="kpi-sub">Cumulative accuracy across attempts</span>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(100, averageScore)}%"></div>
          </div>
        </article>

        <article class="kpi-card">
          <span class="kpi-label">Best Score</span>
          <span class="kpi-value tabular">${bestScore.toFixed(1)}%</span>
          <span class="kpi-sub">Highest examination mark achieved</span>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(100, bestScore)}%"></div>
          </div>
        </article>
      </section>

      <!-- Chart.js Performance Analytics -->
      <section class="dashboard-charts-grid" aria-label="Performance analytics charts">
        <div class="glass-panel">
          <div class="chart-card-head">
            <div>
              <h2 style="font-size:1.15rem;">Score Progression</h2>
              <p class="meta-line">Percentage trend across recent graded submissions</p>
            </div>
          </div>
          ${
            attempts.length > 0
              ? `<div class="chart-box"><canvas id="dash-trend-chart"></canvas></div>`
              : `<div class="empty-state">
                   <p>Complete your first quiz to visualize score progression over time.</p>
                   <button type="button" class="btn btn-primary btn-sm" data-empty-start>Start First Quiz</button>
                 </div>`
          }
        </div>

        <div class="glass-panel">
          <div class="chart-card-head">
            <div>
              <h2 style="font-size:1.15rem;">Subject Mastery</h2>
              <p class="meta-line">Average percentage by category</p>
            </div>
          </div>
          ${
            attempts.length > 0
              ? `<div class="chart-box"><canvas id="dash-category-chart"></canvas></div>`
              : `<div class="empty-state">
                   <p>Category proficiency scores will populate after your first attempt.</p>
                 </div>`
          }
        </div>
      </section>

      <!-- Recent History & Upcoming Quizzes -->
      <section class="dashboard-lower-grid">
        <div class="glass-panel">
          <div class="chart-card-head">
            <div>
              <h2 style="font-size:1.15rem;">Recent Quiz History</h2>
              <p class="meta-line">Inspect detailed answer keys, download PDFs, or retake assessments</p>
            </div>
          </div>

          ${
            attempts.length > 0
              ? `
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Quiz Title</th>
                        <th>Date</th>
                        <th class="num-col">Marks</th>
                        <th class="num-col">Score</th>
                        <th>Status</th>
                        <th style="text-align:right;">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${attempts
                        .slice(0, 8)
                        .map(
                          (attempt) => `
                            <tr>
                              <td>
                                <div style="font-weight:600;">${escapeHtml(attempt.quizTitle)}</div>
                                <div class="meta-line">
                                  <span>${escapeHtml(attempt.category)}</span>
                                  <span class="meta-sep">&middot;</span>
                                  <span>${formatDurationVerbose(attempt.timeTakenSeconds)}</span>
                                </div>
                              </td>
                              <td style="white-space:nowrap;color:var(--text-muted);">${formatDate(attempt.completedAt)}</td>
                              <td class="num-col">${attempt.marksObtained} / ${attempt.totalMarks}</td>
                              <td class="num-col" style="font-weight:600;">${attempt.percentage.toFixed(1)}%</td>
                              <td>
                                <span class="status-label ${attempt.passed ? 'status-label--pass' : 'status-label--fail'}">
                                  ${icon(attempt.passed ? 'checkCircle' : 'xCircle', 15)}
                                  <span>${attempt.passed ? 'Pass' : 'Fail'}</span>
                                </span>
                              </td>
                              <td style="text-align:right;white-space:nowrap;">
                                <div class="table-actions">
                                  <button type="button" class="btn btn-secondary btn-sm" data-review-attempt="${escapeHtml(attempt.id)}">
                                    Review
                                  </button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-pdf-attempt="${escapeHtml(attempt.id)}" title="Download Scorecard PDF" aria-label="Download PDF">
                                    ${icon('download', 15)}
                                  </button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-retake-quiz="${escapeHtml(attempt.quizId)}" title="Retake Quiz" aria-label="Retake Quiz">
                                    ${icon('refresh', 15)}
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
              : `
                <div class="empty-state">
                  <p>No graded attempts recorded yet.</p>
                  <button type="button" class="btn btn-primary btn-sm" data-empty-start>Browse Quizzes</button>
                </div>
              `
          }
        </div>

        <aside class="glass-panel">
          <div class="chart-card-head">
            <div>
              <h2 style="font-size:1.15rem;">Upcoming Quizzes</h2>
              <p class="meta-line">Scheduled departmental assessments</p>
            </div>
          </div>

          <div class="upcoming-list">
            ${
              upcomingQuizzes.length > 0
                ? upcomingQuizzes
                    .map(
                      (q) => `
                        <div class="upcoming-item">
                          <div style="font-weight:600;font-size:0.95rem;">${escapeHtml(q.title)}</div>
                          <div class="meta-line">
                            <span>${escapeHtml(q.category)}</span>
                            <span class="meta-sep">&middot;</span>
                            <span>${escapeHtml(q.difficulty)}</span>
                          </div>
                          <div class="meta-line">
                            ${icon('calendar', 14)}
                            <span>Scheduled ${formatDate(q.scheduledDate)}</span>
                            <span class="meta-sep">&middot;</span>
                            <span class="tabular">${q.duration} min</span>
                          </div>
                          <div style="margin-top:4px;">
                            <button type="button" class="btn btn-secondary btn-sm" data-preview-quiz="${escapeHtml(q.id)}">
                              View Syllabus &amp; Practice
                            </button>
                          </div>
                        </div>
                      `
                    )
                    .join('')
                : `<div class="empty-state" style="padding:20px 8px;">
                     <p>No upcoming scheduled exams. All quizzes are currently open.</p>
                   </div>`
            }
          </div>
        </aside>
      </section>
    </div>
  `;

  // Render Chart.js analytics if student has attempts
  if (attempts.length > 0) {
    renderScoreTrendChart('dash-trend-chart', attempts);
    renderCategoryPerformanceChart('dash-category-chart', attempts);
  }

  // Event bindings
  container.querySelector('#dash-profile-btn')?.addEventListener('click', () => {
    app.navigate(user ? 'profile' : 'auth');
  });

  container.querySelector('#dash-browse-btn')?.addEventListener('click', () => {
    app.navigate('quizzes');
  });

  container.querySelector('#dash-resume-btn')?.addEventListener('click', () => {
    app.navigate('exam', { resume: true });
  });

  container.querySelectorAll('[data-empty-start]').forEach((btn) => {
    btn.addEventListener('click', () => app.navigate('quizzes'));
  });

  container.querySelectorAll('[data-review-attempt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.navigate('result', { attemptId: btn.getAttribute('data-review-attempt') });
    });
  });

  container.querySelectorAll('[data-pdf-attempt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pdf-attempt');
      const found = attempts.find((a) => a.id === id);
      if (found) downloadResultPDF(found, user);
    });
  });

  container.querySelectorAll('[data-retake-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.navigate('instructions', { quizId: btn.getAttribute('data-retake-quiz') });
    });
  });

  container.querySelectorAll('[data-preview-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.navigate('instructions', { quizId: btn.getAttribute('data-preview-quiz') });
    });
  });
}
