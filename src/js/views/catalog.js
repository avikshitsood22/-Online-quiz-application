/**
 * views/catalog.js
 * Quiz Catalog & Category Explorer with live title search, interactive
 * category filter tabs, difficulty filtering, and saved session resume banner.
 */

import { getCategoryIcon, icon } from '../icons.js';
import {
  clearQuizProgress,
  getAttemptsForStudent,
  getCategories,
  getCurrentUser,
  getQuizzes,
  loadQuizProgress,
} from '../storage.js';
import { escapeHtml, showToast } from '../utils.js';

export function renderCatalogView(container, app, params = {}) {
  const categories = getCategories();
  const quizzes = getQuizzes();
  const user = getCurrentUser();
  const userAttempts = user ? getAttemptsForStudent(user.id) : [];

  const filterState = {
    search: '',
    category: params.category || 'All',
    difficulty: 'All',
  };

  function getFilteredQuizzes() {
    const query = filterState.search.trim().toLowerCase();
    return quizzes.filter((q) => {
      const matchesCat = filterState.category === 'All' || q.category === filterState.category;
      const matchesDiff = filterState.difficulty === 'All' || q.difficulty === filterState.difficulty;
      const matchesSearch =
        !query ||
        q.title.toLowerCase().includes(query) ||
        q.category.toLowerCase().includes(query) ||
        q.description.toLowerCase().includes(query);
      return matchesCat && matchesDiff && matchesSearch;
    });
  }

  function renderCardsHtml() {
    const list = getFilteredQuizzes();
    if (list.length === 0) {
      return `
        <div class="glass-panel empty-state" style="grid-column:1/-1;">
          <p>No quizzes match your current search or filter criteria.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="reset-catalog-filters">
            Reset Filters
          </button>
        </div>
      `;
    }

    return list
      .map((quiz) => {
        const bestAttempt = userAttempts
          .filter((a) => a.quizId === quiz.id)
          .sort((a, b) => b.percentage - a.percentage)[0];

        return `
          <article class="quiz-card">
            <div>
              <div class="meta-line" style="justify-content:space-between;">
                <span style="display:inline-flex;align-items:center;gap:6px;color:var(--brand-cyan);font-weight:600;">
                  ${getCategoryIcon(quiz.category)}
                  <span>${escapeHtml(quiz.category)}</span>
                </span>
                <span>${escapeHtml(quiz.difficulty)}</span>
              </div>
              <h3 class="quiz-card-title">${escapeHtml(quiz.title)}</h3>
              <p class="quiz-card-desc">${escapeHtml(quiz.description)}</p>
            </div>

            <div>
              <div class="meta-line" style="margin-bottom:14px;">
                <span class="tabular">${quiz.questions.length} Questions</span>
                <span class="meta-sep">&middot;</span>
                <span class="tabular">${quiz.totalMarks} Marks</span>
                <span class="meta-sep">&middot;</span>
                <span class="tabular">${quiz.duration} min</span>
                ${
                  quiz.negativeMarking > 0
                    ? `<span class="meta-sep">&middot;</span><span class="tabular">-${quiz.negativeMarking} neg</span>`
                    : ''
                }
              </div>

              <div class="quiz-card-footer">
                ${
                  bestAttempt
                    ? `<span class="status-label ${bestAttempt.passed ? 'status-label--pass' : 'status-label--warn'}">
                         ${icon(bestAttempt.passed ? 'checkCircle' : 'alert', 15)}
                         <span class="tabular">Best: ${bestAttempt.percentage.toFixed(0)}%</span>
                       </span>`
                    : `<span class="meta-line">Pass mark: ${quiz.passingPercentage}%</span>`
                }

                <button type="button" class="btn btn-primary btn-sm" data-open-quiz="${escapeHtml(quiz.id)}">
                  <span>${bestAttempt ? 'Retake Quiz' : 'Start Quiz'}</span>
                  ${icon('arrowRight', 15)}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  const savedProgress = loadQuizProgress();

  container.innerHTML = `
    <div class="container page-enter">
      <div class="section-header">
        <div>
          <h1 class="section-title">Examination Catalog</h1>
          <p class="section-subtitle">
            Search by title or filter by academic department and difficulty level to begin an assessment.
          </p>
        </div>
        <div class="meta-line">
          <span class="tabular" id="catalog-count">${quizzes.length}</span>
          <span>assessments available</span>
        </div>
      </div>

      ${
        savedProgress
          ? `
            <div class="resume-banner" id="catalog-resume-banner">
              <div>
                <div style="font-weight:600;">In-Progress Session Found: ${escapeHtml(savedProgress.quizTitle)}</div>
                <div class="meta-line">
                  <span>Saved on question ${savedProgress.currentIndex + 1} of ${savedProgress.questions.length}</span>
                  <span class="meta-sep">&middot;</span>
                  <span class="tabular">${Math.ceil(savedProgress.remainingSeconds / 60)} min left</span>
                </div>
              </div>
              <div class="control-group">
                <button type="button" class="btn btn-secondary btn-sm" id="discard-saved-btn">Discard</button>
                <button type="button" class="btn btn-primary btn-sm" id="resume-saved-btn">Resume Exam</button>
              </div>
            </div>
          `
          : ''
      }

      <!-- Search & Difficulty Toolbar -->
      <div class="catalog-toolbar">
        <div class="search-box">
          <span class="search-box-icon">${icon('search', 16)}</span>
          <input
            type="search"
            id="catalog-search-input"
            class="form-input"
            placeholder="Search quizzes by title, topic, or discipline..."
            aria-label="Search quizzes"
          />
        </div>

        <div class="control-group">
          <label for="catalog-difficulty-select" class="form-label" style="white-space:nowrap;">Difficulty:</label>
          <select id="catalog-difficulty-select" class="form-select" style="width:auto;min-width:140px;">
            <option value="All">All Levels</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>
      </div>

      <!-- Interactive Category Filter Tabs -->
      <div class="filter-tabs" role="tablist" aria-label="Filter by category">
        <button type="button" class="filter-tab ${filterState.category === 'All' ? 'is-active' : ''}" data-filter-cat="All">
          All Categories
        </button>
        ${categories
          .map(
            (cat) => `
              <button
                type="button"
                class="filter-tab ${filterState.category === cat ? 'is-active' : ''}"
                data-filter-cat="${escapeHtml(cat)}"
              >
                ${escapeHtml(cat)}
              </button>
            `
          )
          .join('')}
      </div>

      <!-- Quiz Grid -->
      <div class="quiz-grid" id="catalog-quiz-grid">
        ${renderCardsHtml()}
      </div>
    </div>
  `;

  function updateGrid() {
    const grid = container.querySelector('#catalog-quiz-grid');
    const countEl = container.querySelector('#catalog-count');
    const filtered = getFilteredQuizzes();
    if (countEl) countEl.textContent = String(filtered.length);
    if (grid) {
      grid.innerHTML = renderCardsHtml();
      bindCardEvents();
    }
  }

  function bindCardEvents() {
    container.querySelectorAll('[data-open-quiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.navigate('instructions', { quizId: btn.getAttribute('data-open-quiz') });
      });
    });

    container.querySelector('#reset-catalog-filters')?.addEventListener('click', () => {
      filterState.search = '';
      filterState.category = 'All';
      filterState.difficulty = 'All';
      const searchEl = container.querySelector('#catalog-search-input');
      const diffEl = container.querySelector('#catalog-difficulty-select');
      if (searchEl) searchEl.value = '';
      if (diffEl) diffEl.value = 'All';
      container.querySelectorAll('[data-filter-cat]').forEach((t) => {
        t.classList.toggle('is-active', t.getAttribute('data-filter-cat') === 'All');
      });
      updateGrid();
    });
  }

  bindCardEvents();

  container.querySelector('#catalog-search-input')?.addEventListener('input', (e) => {
    filterState.search = e.target.value;
    updateGrid();
  });

  container.querySelector('#catalog-difficulty-select')?.addEventListener('change', (e) => {
    filterState.difficulty = e.target.value;
    updateGrid();
  });

  container.querySelectorAll('[data-filter-cat]').forEach((tab) => {
    tab.addEventListener('click', () => {
      filterState.category = tab.getAttribute('data-filter-cat');
      container.querySelectorAll('[data-filter-cat]').forEach((t) => {
        t.classList.toggle('is-active', t === tab);
      });
      updateGrid();
    });
  });

  container.querySelector('#resume-saved-btn')?.addEventListener('click', () => {
    app.navigate('exam', { resume: true });
  });

  container.querySelector('#discard-saved-btn')?.addEventListener('click', () => {
    clearQuizProgress();
    container.querySelector('#catalog-resume-banner')?.remove();
    showToast('Saved quiz progress cleared.', 'info');
  });
}
