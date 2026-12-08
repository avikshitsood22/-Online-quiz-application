/**
 * views/result.js
 * Animated Result & Scorecard screen with SVG score ring, Chart.js answer breakdown,
 * PDF scorecard export, retake option, and full filterable Answer Review with explanations.
 */

import { renderResultBreakdownChart } from '../charts.js';
import { icon } from '../icons.js';
import { getAttemptById, getCurrentUser } from '../storage.js';
import {
  downloadResultPDF,
  escapeHtml,
  formatDate,
  formatDurationVerbose,
} from '../utils.js';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function renderResultView(container, app, params = {}) {
  const attempt = getAttemptById(params.attemptId);
  const user = getCurrentUser();

  if (!attempt) {
    container.innerHTML = `
      <div class="container page-enter">
        <div class="glass-panel empty-state">
          <h2>Result Record Not Found</h2>
          <p>This examination result could not be located.</p>
          <button type="button" class="btn btn-primary" id="result-go-dash">Go to Dashboard</button>
        </div>
      </div>
    `;
    container.querySelector('#result-go-dash')?.addEventListener('click', () => app.navigate('dashboard'));
    return;
  }

  let reviewFilter = 'all';
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (Math.min(100, attempt.percentage) / 100) * circumference;

  function renderReviewItemsHtml() {
    const list = attempt.answers || [];
    if (list.length === 0) {
      return `
        <div class="glass-panel empty-state">
          <p>Question-by-question review is available for examinations completed on this device.</p>
        </div>
      `;
    }

    const filtered = list.filter((item) => {
      if (reviewFilter === 'correct') return item.isCorrect;
      if (reviewFilter === 'incorrect') return item.selectedIndex !== null && !item.isCorrect;
      if (reviewFilter === 'unattempted') return item.selectedIndex === null;
      return true;
    });

    if (filtered.length === 0) {
      return `
        <div class="glass-panel empty-state">
          <p>No questions fall under the selected filter.</p>
        </div>
      `;
    }

    return filtered
      .map((item) => {
        const originalIdx = list.indexOf(item) + 1;
        const statusClass =
          item.selectedIndex === null
            ? 'status-label--warn'
            : item.isCorrect
              ? 'status-label--pass'
              : 'status-label--fail';
        const statusText =
          item.selectedIndex === null
            ? 'Unattempted'
            : item.isCorrect
              ? 'Correct'
              : 'Incorrect';
        const statusIcon =
          item.selectedIndex === null
            ? 'alert'
            : item.isCorrect
              ? 'checkCircle'
              : 'xCircle';

        return `
          <article class="review-item">
            <div class="meta-line" style="justify-content:space-between;margin-bottom:8px;">
              <span style="font-weight:600;color:var(--text-primary);">Question ${originalIdx} &middot; ${item.marks} Marks</span>
              <span class="status-label ${statusClass}">
                ${icon(statusIcon, 15)}
                <span>${statusText}</span>
              </span>
            </div>

            <h3 style="font-size:1.05rem;line-height:1.45;">${escapeHtml(item.question)}</h3>

            <div class="review-options">
              ${item.options
                .map((optText, oIdx) => {
                  const isCorrectOpt = oIdx === item.correctIndex;
                  const isSelectedOpt = oIdx === item.selectedIndex;
                  let optClass = 'review-option';
                  if (isCorrectOpt) optClass += ' review-option--correct';
                  else if (isSelectedOpt && !isCorrectOpt) optClass += ' review-option--wrong';

                  let tag = '';
                  if (isCorrectOpt && isSelectedOpt) {
                    tag = '<span class="status-label status-label--pass">Your Answer (Correct)</span>';
                  } else if (isCorrectOpt) {
                    tag = '<span class="status-label status-label--pass">Correct Answer</span>';
                  } else if (isSelectedOpt) {
                    tag = '<span class="status-label status-label--fail">Your Answer</span>';
                  }

                  return `
                    <div class="${optClass}">
                      <span><strong class="tabular">${OPTION_LETTERS[oIdx]}.</strong> ${escapeHtml(optText)}</span>
                      ${tag}
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="explanation-box">
              <strong>Explanation:</strong> ${escapeHtml(item.explanation)}
            </div>
          </article>
        `;
      })
      .join('');
  }

  container.innerHTML = `
    <div class="container page-enter">
      <!-- Animated Scorecard Hero -->
      <section class="glass-panel result-hero" aria-labelledby="result-title">
        <div class="score-ring-wrap">
          <svg class="score-ring-svg" viewBox="0 0 200 200" aria-hidden="true">
            <circle class="score-ring-bg" cx="100" cy="100" r="${radius}"></circle>
            <circle
              id="score-ring-progress"
              class="score-ring-fg"
              cx="100"
              cy="100"
              r="${radius}"
              stroke="${attempt.passed ? 'var(--color-success)' : 'var(--color-danger)'}"
              stroke-dasharray="${circumference}"
              stroke-dashoffset="${circumference}"
            ></circle>
          </svg>
          <div class="score-ring-center">
            <span class="score-ring-percent" id="animated-pct">0%</span>
            <span class="status-label ${attempt.passed ? 'status-label--pass' : 'status-label--fail'}" style="margin-top:4px;">
              ${icon(attempt.passed ? 'checkCircle' : 'xCircle', 15)}
              <span>${attempt.passed ? 'Passed' : 'Failed'}</span>
            </span>
          </div>
        </div>

        <div>
          <div class="meta-line" style="margin-bottom:6px;">
            <span style="color:var(--brand-cyan);font-weight:600;">${escapeHtml(attempt.category)}</span>
            <span class="meta-sep">&middot;</span>
            <span>${escapeHtml(attempt.difficulty)}</span>
            <span class="meta-sep">&middot;</span>
            <span>Completed ${formatDate(attempt.completedAt)}</span>
          </div>
          <h1 id="result-title" style="font-size:clamp(1.45rem,2.4vw,2rem);margin-bottom:8px;">
            ${escapeHtml(attempt.quizTitle)}
          </h1>
          <p style="color:var(--text-secondary);margin-bottom:18px;max-width:56ch;">
            ${
              attempt.passed
                ? `Congratulations, ${escapeHtml(attempt.studentName)}. You exceeded the ${attempt.passingPercentage}% passing requirement with ${attempt.marksObtained} out of ${attempt.totalMarks} marks.`
                : `You achieved ${attempt.percentage.toFixed(1)}%, below the ${attempt.passingPercentage}% threshold. Review the explanations below and retake the quiz when ready.`
            }
          </p>
          <div class="control-group">
            <button type="button" class="btn btn-gradient" id="res-download-pdf">
              ${icon('download', 16)}
              <span>Download PDF Scorecard</span>
            </button>
            <button type="button" class="btn btn-primary" id="res-retake-btn">
              ${icon('refresh', 16)}
              <span>Retake Quiz</span>
            </button>
            <button type="button" class="btn btn-secondary" id="res-dash-btn">
              Back to Dashboard
            </button>
          </div>
        </div>

        <div class="chart-box" style="height:210px;">
          <canvas id="result-breakdown-chart"></canvas>
        </div>
      </section>

      <!-- Detailed Scorecard Metrics -->
      <section class="result-stats-grid" aria-label="Scorecard breakdown">
        <article class="kpi-card">
          <span class="kpi-label">Total Marks Obtained</span>
          <span class="kpi-value tabular">${attempt.marksObtained} / ${attempt.totalMarks}</span>
          <span class="kpi-sub">Passing mark: ${attempt.passingPercentage}%</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Correct Answers</span>
          <span class="kpi-value tabular" style="color:var(--color-success);">${attempt.correctCount}</span>
          <span class="kpi-sub">Out of ${attempt.totalQuestions} total questions</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Incorrect &amp; Unattempted</span>
          <span class="kpi-value tabular">${attempt.incorrectCount} / ${attempt.unattemptedCount}</span>
          <span class="kpi-sub">Incorrect vs skipped items</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Time Taken</span>
          <span class="kpi-value tabular">${formatDurationVerbose(attempt.timeTakenSeconds)}</span>
          <span class="kpi-sub">Submitted by ${escapeHtml(attempt.studentName)}</span>
        </article>
      </section>

      <!-- Answer Review Section -->
      <section aria-labelledby="review-heading">
        <div class="section-header">
          <div>
            <h2 id="review-heading" class="section-title">Answer Review &amp; Explanations</h2>
            <p class="section-subtitle">
              Inspect every question, compare your responses against the official key, and read detailed explanations.
            </p>
          </div>

          <div class="filter-tabs" style="margin-bottom:0;" role="tablist" aria-label="Filter answer review">
            <button type="button" class="filter-tab is-active" data-rev-filter="all">All (${attempt.totalQuestions})</button>
            <button type="button" class="filter-tab" data-rev-filter="correct">Correct (${attempt.correctCount})</button>
            <button type="button" class="filter-tab" data-rev-filter="incorrect">Incorrect (${attempt.incorrectCount})</button>
            <button type="button" class="filter-tab" data-rev-filter="unattempted">Unattempted (${attempt.unattemptedCount})</button>
          </div>
        </div>

        <div class="review-list" id="review-list-container">
          ${renderReviewItemsHtml()}
        </div>
      </section>
    </div>
  `;

  // Render Chart.js doughnut breakdown
  renderResultBreakdownChart('result-breakdown-chart', attempt);

  // Trigger smooth animated SVG score ring & percentage count-up
  window.requestAnimationFrame(() => {
    const ring = container.querySelector('#score-ring-progress');
    if (ring) {
      ring.style.strokeDashoffset = String(targetOffset);
    }

    const pctEl = container.querySelector('#animated-pct');
    if (pctEl) {
      const target = attempt.percentage;
      const start = performance.now();
      const duration = 700;
      function step(now) {
        const elapsed = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        pctEl.textContent = `${(target * eased).toFixed(1)}%`;
        if (elapsed < 1) window.requestAnimationFrame(step);
      }
      window.requestAnimationFrame(step);
    }
  });

  // Bind buttons
  container.querySelector('#res-download-pdf')?.addEventListener('click', () => {
    downloadResultPDF(attempt, user);
  });

  container.querySelector('#res-retake-btn')?.addEventListener('click', () => {
    app.navigate('instructions', { quizId: attempt.quizId });
  });

  container.querySelector('#res-dash-btn')?.addEventListener('click', () => {
    app.navigate('dashboard');
  });

  container.querySelectorAll('[data-rev-filter]').forEach((tab) => {
    tab.addEventListener('click', () => {
      reviewFilter = tab.getAttribute('data-rev-filter');
      container.querySelectorAll('[data-rev-filter]').forEach((t) => {
        t.classList.toggle('is-active', t === tab);
      });
      const listEl = container.querySelector('#review-list-container');
      if (listEl) listEl.innerHTML = renderReviewItemsHtml();
    });
  });
}
