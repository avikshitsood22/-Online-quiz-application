/**
 * views/admin.js
 * Professional Faculty Admin Dashboard supporting:
 * - Quiz Statistics & Chart.js Analytics Overview
 * - Add / Edit / Delete Quizzes with full Question & 4-Option MCQ Builder
 * - Set Correct Answers, Duration, Total Marks, Passing %, Negative Marking, Difficulty
 * - Manage Quiz Categories (Add / Delete)
 * - View & Filter All Student Results with PDF export & Review
 */

import { destroyAllCharts, renderAdminOverviewChart } from '../charts.js';
import { icon } from '../icons.js';
import {
  deleteQuizById,
  getAttempts,
  getCategories,
  getQuizById,
  getQuizzes,
  getStudents,
  saveCategories,
  upsertQuiz,
} from '../storage.js';
import {
  downloadResultPDF,
  escapeHtml,
  formatDate,
  formatDurationVerbose,
  openModal,
  showToast,
  uid,
} from '../utils.js';

export function renderAdminView(container, app) {
  let activeTab = 'overview';
  let editingQuizDraft = null;
  let resultsQuery = '';

  function createEmptyQuestion() {
    return {
      id: uid('q'),
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      marks: 4,
      explanation: '',
    };
  }

  function startNewQuizEditor() {
    const categories = getCategories();
    editingQuizDraft = {
      id: uid('quiz'),
      isNew: true,
      title: '',
      category: categories[0] || 'Computer Science',
      description: '',
      difficulty: 'Medium',
      duration: 10,
      totalMarks: 8,
      passingPercentage: 60,
      negativeMarking: 0,
      scheduledDate: new Date().toISOString().slice(0, 10),
      isUpcoming: false,
      questions: [createEmptyQuestion(), createEmptyQuestion()],
    };
    activeTab = 'editor';
    render();
  }

  function startEditQuiz(quizId) {
    const existing = getQuizById(quizId);
    if (!existing) return;
    editingQuizDraft = JSON.parse(JSON.stringify(existing));
    editingQuizDraft.isNew = false;
    activeTab = 'editor';
    render();
  }

  function syncDraftFromDom() {
    if (!editingQuizDraft) return;
    const titleEl = container.querySelector('#ed-title');
    if (!titleEl) return;

    editingQuizDraft.title = titleEl.value;
    editingQuizDraft.category = container.querySelector('#ed-category')?.value || editingQuizDraft.category;
    editingQuizDraft.description = container.querySelector('#ed-desc')?.value || '';
    editingQuizDraft.difficulty = container.querySelector('#ed-difficulty')?.value || 'Medium';
    editingQuizDraft.duration = Math.max(1, Number(container.querySelector('#ed-duration')?.value) || 10);
    editingQuizDraft.passingPercentage = Math.min(
      100,
      Math.max(1, Number(container.querySelector('#ed-passing')?.value) || 60)
    );
    editingQuizDraft.negativeMarking = Math.max(
      0,
      Number(container.querySelector('#ed-negative')?.value) || 0
    );
    editingQuizDraft.scheduledDate =
      container.querySelector('#ed-date')?.value || new Date().toISOString().slice(0, 10);
    editingQuizDraft.isUpcoming = Boolean(container.querySelector('#ed-upcoming')?.checked);

    const qCards = container.querySelectorAll('[data-q-index]');
    qCards.forEach((card) => {
      const idx = Number(card.getAttribute('data-q-index'));
      const q = editingQuizDraft.questions[idx];
      if (!q) return;
      q.question = card.querySelector('[data-q-text]')?.value || '';
      q.marks = Math.max(1, Number(card.querySelector('[data-q-marks]')?.value) || 4);
      q.explanation = card.querySelector('[data-q-exp]')?.value || '';
      for (let o = 0; o < 4; o += 1) {
        q.options[o] = card.querySelector(`[data-q-opt="${o}"]`)?.value || '';
      }
      const checkedRadio = card.querySelector(`input[name="correct-${idx}"]:checked`);
      if (checkedRadio) {
        q.correctIndex = Number(checkedRadio.value);
      }
    });

    editingQuizDraft.totalMarks = editingQuizDraft.questions.reduce(
      (sum, item) => sum + (Number(item.marks) || 1),
      0
    );
  }

  function renderOverviewTab(quizzes, attempts, students) {
    const totalQuestions = quizzes.reduce((s, q) => s + (q.questions?.length || 0), 0);
    const passCount = attempts.filter((a) => a.passed).length;
    const passRate = attempts.length > 0 ? ((passCount / attempts.length) * 100).toFixed(1) : '0.0';
    const avgScore =
      attempts.length > 0
        ? (attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length).toFixed(1)
        : '0.0';

    return `
      <div class="kpi-strip" style="margin-bottom:24px;">
        <article class="kpi-card">
          <span class="kpi-label">Total Quizzes</span>
          <span class="kpi-value tabular">${quizzes.length}</span>
          <span class="kpi-sub">${totalQuestions} active MCQ items</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Registered Students</span>
          <span class="kpi-value tabular">${students.length}</span>
          <span class="kpi-sub">Active portal accounts</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Total Submissions</span>
          <span class="kpi-value tabular">${attempts.length}</span>
          <span class="kpi-sub">${passCount} passed overall</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Average Score &amp; Pass Rate</span>
          <span class="kpi-value tabular">${avgScore}%</span>
          <span class="kpi-sub">Pass rate: ${passRate}%</span>
        </article>
      </div>

      <section class="glass-panel">
        <div class="chart-card-head">
          <div>
            <h2 style="font-size:1.15rem;">Quiz Performance &amp; Participation Analytics</h2>
            <p class="meta-line">Average student percentage and submission volume across all quizzes</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="admin-quick-add-btn">
            ${icon('plus', 15)}
            <span>Add New Quiz</span>
          </button>
        </div>
        <div class="chart-box" style="height:310px;">
          <canvas id="admin-stats-chart"></canvas>
        </div>
      </section>
    `;
  }

  function renderQuizzesTab(quizzes, attempts) {
    return `
      <section class="glass-panel">
        <div class="chart-card-head">
          <div>
            <h2 style="font-size:1.15rem;">Manage Examinations</h2>
            <p class="meta-line">${quizzes.length} quizzes configured in localStorage</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="admin-add-quiz-btn">
            ${icon('plus', 15)}
            <span>Add New Quiz</span>
          </button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Quiz Title</th>
                <th>Category</th>
                <th>Difficulty</th>
                <th class="num-col">Questions</th>
                <th class="num-col">Marks</th>
                <th class="num-col">Duration</th>
                <th class="num-col">Attempts</th>
                <th style="text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${quizzes
                .map((q) => {
                  const qAttempts = attempts.filter((a) => a.quizId === q.id).length;
                  return `
                    <tr>
                      <td>
                        <div style="font-weight:600;">${escapeHtml(q.title)}</div>
                        <div class="meta-line">
                          <span>Pass ${q.passingPercentage}%</span>
                          <span class="meta-sep">&middot;</span>
                          <span>${q.negativeMarking > 0 ? `-${q.negativeMarking} neg` : 'No negative'}</span>
                          ${q.isUpcoming ? `<span class="meta-sep">&middot;</span><span style="color:var(--brand-cyan);">Upcoming</span>` : ''}
                        </div>
                      </td>
                      <td>${escapeHtml(q.category)}</td>
                      <td>${escapeHtml(q.difficulty)}</td>
                      <td class="num-col">${q.questions.length}</td>
                      <td class="num-col">${q.totalMarks}</td>
                      <td class="num-col">${q.duration}m</td>
                      <td class="num-col">${qAttempts}</td>
                      <td style="text-align:right;white-space:nowrap;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-quiz="${escapeHtml(q.id)}">
                            ${icon('edit', 14)}
                            <span>Edit</span>
                          </button>
                          <button type="button" class="btn btn-ghost btn-sm" data-delete-quiz="${escapeHtml(q.id)}" aria-label="Delete quiz" style="color:var(--color-danger);">
                            ${icon('trash', 15)}
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderQuizEditorTab(categories) {
    const q = editingQuizDraft;
    if (!q) return '';

    const computedMarks = q.questions.reduce((sum, item) => sum + (Number(item.marks) || 1), 0);

    return `
      <section class="glass-panel">
        <div class="chart-card-head">
          <div>
            <h2 style="font-size:1.25rem;">${q.isNew ? 'Create New Quiz' : 'Edit Existing Quiz'}</h2>
            <p class="meta-line">Configure quiz metadata, duration, marking rules, and MCQ items below</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="editor-cancel-btn">
            Cancel &amp; Return
          </button>
        </div>

        <form id="quiz-editor-form">
          <div class="form-grid" style="margin-bottom:24px;">
            <div class="form-field form-field--full">
              <label class="form-label" for="ed-title">Quiz Title</label>
              <input type="text" id="ed-title" class="form-input" value="${escapeHtml(q.title)}" placeholder="e.g. Database Systems & SQL Normalization" required />
            </div>

            <div class="form-field">
              <label class="form-label" for="ed-category">Category</label>
              <select id="ed-category" class="form-select">
                ${categories
                  .map(
                    (cat) =>
                      `<option value="${escapeHtml(cat)}" ${cat === q.category ? 'selected' : ''}>${escapeHtml(cat)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="ed-difficulty">Difficulty Level</label>
              <select id="ed-difficulty" class="form-select">
                ${['Easy', 'Medium', 'Hard']
                  .map((d) => `<option value="${d}" ${d === q.difficulty ? 'selected' : ''}>${d}</option>`)
                  .join('')}
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="ed-duration">Duration (Minutes)</label>
              <input type="number" id="ed-duration" class="form-input tabular" min="1" max="180" value="${q.duration}" required />
            </div>

            <div class="form-field">
              <label class="form-label" for="ed-passing">Passing Percentage (%)</label>
              <input type="number" id="ed-passing" class="form-input tabular" min="1" max="100" value="${q.passingPercentage}" required />
            </div>

            <div class="form-field">
              <label class="form-label" for="ed-negative">Negative Marking (Deduction per wrong answer)</label>
              <input type="number" id="ed-negative" class="form-input tabular" min="0" max="10" step="0.25" value="${q.negativeMarking}" />
            </div>

            <div class="form-field">
              <label class="form-label" for="ed-date">Scheduled Date</label>
              <input type="date" id="ed-date" class="form-input" value="${escapeHtml(q.scheduledDate || '')}" />
            </div>

            <div class="form-field form-field--full">
              <label class="form-label" for="ed-desc">Description</label>
              <textarea id="ed-desc" class="form-textarea" placeholder="Brief summary of topics evaluated in this quiz..." required>${escapeHtml(q.description)}</textarea>
            </div>

            <div class="form-field form-field--full">
              <label class="checkbox-row">
                <input type="checkbox" id="ed-upcoming" ${q.isUpcoming ? 'checked' : ''} />
                <span>List under Upcoming Quizzes on Student Dashboard</span>
              </label>
            </div>
          </div>

          <!-- Questions Builder -->
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap;">
            <div>
              <h3 style="font-size:1.1rem;">Multiple Choice Questions (${q.questions.length})</h3>
              <p class="meta-line">Total Marks Auto-Calculated: <strong class="tabular">${computedMarks} Marks</strong> &middot; Select the radio button beside each correct option</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="add-question-btn">
              ${icon('plus', 15)}
              <span>Add Question</span>
            </button>
          </div>

          <div id="questions-builder-list">
            ${q.questions
              .map(
                (item, idx) => `
                  <div class="question-editor-card" data-q-index="${idx}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                      <strong class="tabular">Question ${idx + 1}</strong>
                      <div class="control-group">
                        <label class="meta-line">
                          <span>Marks:</span>
                          <input type="number" data-q-marks class="form-input tabular" style="width:74px;min-height:34px;padding:4px 8px;" min="1" max="50" value="${item.marks}" />
                        </label>
                        ${
                          q.questions.length > 1
                            ? `<button type="button" class="btn btn-ghost btn-sm" data-remove-q="${idx}" style="color:var(--color-danger);">
                                 ${icon('trash', 14)}
                                 <span>Remove</span>
                               </button>`
                            : ''
                        }
                      </div>
                    </div>

                    <div class="form-field">
                      <label class="form-label">Question Prompt</label>
                      <input type="text" data-q-text class="form-input" value="${escapeHtml(item.question)}" placeholder="Enter the multiple-choice question..." required />
                    </div>

                    <div class="form-grid">
                      ${['A', 'B', 'C', 'D']
                        .map(
                          (letter, oIdx) => `
                            <div class="option-edit-row">
                              <input
                                type="radio"
                                name="correct-${idx}"
                                value="${oIdx}"
                                ${item.correctIndex === oIdx ? 'checked' : ''}
                                title="Mark Option ${letter} as Correct Answer"
                                aria-label="Mark Option ${letter} as correct answer"
                              />
                              <input
                                type="text"
                                data-q-opt="${oIdx}"
                                class="form-input"
                                value="${escapeHtml(item.options[oIdx] || '')}"
                                placeholder="Option ${letter}"
                                required
                              />
                            </div>
                          `
                        )
                        .join('')}
                    </div>

                    <div class="form-field">
                      <label class="form-label">Answer Explanation</label>
                      <input type="text" data-q-exp class="form-input" value="${escapeHtml(item.explanation || '')}" placeholder="Short rationale displayed during Answer Review..." />
                    </div>
                  </div>
                `
              )
              .join('')}
          </div>

          <div class="control-group" style="justify-content:flex-end;margin-top:20px;">
            <button type="button" class="btn btn-secondary" id="editor-cancel-bottom">Cancel</button>
            <button type="submit" class="btn btn-gradient">
              ${icon('check', 16)}
              <span>Save Quiz to Portal</span>
            </button>
          </div>
        </form>
      </section>
    `;
  }

  function renderCategoriesTab(categories, quizzes) {
    return `
      <section class="glass-panel">
        <div class="chart-card-head">
          <div>
            <h2 style="font-size:1.15rem;">Manage Quiz Categories</h2>
            <p class="meta-line">Add or remove academic disciplines displayed across the portal</p>
          </div>
        </div>

        <form id="add-category-form" style="display:flex;gap:10px;margin-bottom:24px;flex-wrap:wrap;">
          <input
            type="text"
            id="new-category-input"
            class="form-input"
            style="max-width:340px;"
            placeholder="New category name (e.g. Cybersecurity)"
            required
          />
          <button type="submit" class="btn btn-primary">
            ${icon('plus', 15)}
            <span>Add Category</span>
          </button>
        </form>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Category Name</th>
                <th class="num-col">Assigned Quizzes</th>
                <th style="text-align:right;">Action</th>
              </tr>
            </thead>
            <tbody>
              ${categories
                .map((cat) => {
                  const count = quizzes.filter((q) => q.category === cat).length;
                  return `
                    <tr>
                      <td style="font-weight:600;">${escapeHtml(cat)}</td>
                      <td class="num-col">${count}</td>
                      <td style="text-align:right;">
                        <button
                          type="button"
                          class="btn btn-ghost btn-sm"
                          data-delete-cat="${escapeHtml(cat)}"
                          style="color:var(--color-danger);"
                          ${count > 0 ? 'title="Reassign or delete quizzes in this category first"' : ''}
                        >
                          ${icon('trash', 15)}
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderResultsTab(attempts) {
    const q = resultsQuery.trim().toLowerCase();
    const filtered = attempts.filter(
      (a) =>
        !q ||
        a.studentName.toLowerCase().includes(q) ||
        a.studentEmail.toLowerCase().includes(q) ||
        a.quizTitle.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );

    return `
      <section class="glass-panel">
        <div class="catalog-toolbar" style="margin-bottom:18px;">
          <div>
            <h2 style="font-size:1.15rem;">Student Examination Results</h2>
            <p class="meta-line">${filtered.length} matching records</p>
          </div>
          <div class="search-box">
            <span class="search-box-icon">${icon('search', 16)}</span>
            <input
              type="search"
              id="admin-results-search"
              class="form-input"
              placeholder="Search by student, email, or quiz..."
              value="${escapeHtml(resultsQuery)}"
            />
          </div>
        </div>

        ${
          filtered.length > 0
            ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Examination</th>
                      <th>Date</th>
                      <th class="num-col">Marks</th>
                      <th class="num-col">Percentage</th>
                      <th>Status</th>
                      <th style="text-align:right;">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map(
                        (a) => `
                          <tr>
                            <td>
                              <div style="font-weight:600;">${escapeHtml(a.studentName)}</div>
                              <div class="meta-line">${escapeHtml(a.studentEmail)}</div>
                            </td>
                            <td>
                              <div>${escapeHtml(a.quizTitle)}</div>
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
                                <button type="button" class="btn btn-secondary btn-sm" data-admin-review="${escapeHtml(a.id)}">
                                  Review
                                </button>
                                <button type="button" class="btn btn-ghost btn-sm" data-admin-pdf="${escapeHtml(a.id)}" aria-label="Download PDF">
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
            : `<div class="empty-state"><p>No student results match your search.</p></div>`
        }
      </section>
    `;
  }

  function render() {
    destroyAllCharts();
    const quizzes = getQuizzes();
    const categories = getCategories();
    const attempts = getAttempts();
    const students = getStudents();

    let tabBody = '';
    if (activeTab === 'overview') tabBody = renderOverviewTab(quizzes, attempts, students);
    else if (activeTab === 'quizzes') tabBody = renderQuizzesTab(quizzes, attempts);
    else if (activeTab === 'editor') tabBody = renderQuizEditorTab(categories);
    else if (activeTab === 'categories') tabBody = renderCategoriesTab(categories, quizzes);
    else if (activeTab === 'results') tabBody = renderResultsTab(attempts);

    container.innerHTML = `
      <div class="container page-enter">
        <div class="section-header">
          <div>
            <h1 class="section-title">Faculty Administration Panel</h1>
            <p class="section-subtitle">
              Create and edit timed quizzes, curate categories, monitor statistics, and audit student results.
            </p>
          </div>
          ${
            activeTab !== 'editor'
              ? `<button type="button" class="btn btn-gradient" id="admin-top-create-btn">
                   ${icon('plus', 16)}
                   <span>Create Quiz</span>
                 </button>`
              : ''
          }
        </div>

        <div class="admin-tabs" role="tablist" aria-label="Admin panel sections">
          <button type="button" class="filter-tab ${activeTab === 'overview' ? 'is-active' : ''}" data-admin-tab="overview">
            Statistics Overview
          </button>
          <button type="button" class="filter-tab ${activeTab === 'quizzes' || activeTab === 'editor' ? 'is-active' : ''}" data-admin-tab="quizzes">
            Manage Quizzes (${quizzes.length})
          </button>
          <button type="button" class="filter-tab ${activeTab === 'categories' ? 'is-active' : ''}" data-admin-tab="categories">
            Categories (${categories.length})
          </button>
          <button type="button" class="filter-tab ${activeTab === 'results' ? 'is-active' : ''}" data-admin-tab="results">
            Student Results (${attempts.length})
          </button>
        </div>

        ${tabBody}
      </div>
    `;

    // Render Overview chart
    if (activeTab === 'overview') {
      renderAdminOverviewChart('admin-stats-chart', quizzes, attempts);
    }

    // Bind navigation tabs
    container.querySelectorAll('[data-admin-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeTab = tab.getAttribute('data-admin-tab');
        editingQuizDraft = null;
        render();
      });
    });

    container.querySelector('#admin-top-create-btn')?.addEventListener('click', startNewQuizEditor);
    container.querySelector('#admin-quick-add-btn')?.addEventListener('click', startNewQuizEditor);
    container.querySelector('#admin-add-quiz-btn')?.addEventListener('click', startNewQuizEditor);

    // Edit & Delete Quiz handlers
    container.querySelectorAll('[data-edit-quiz]').forEach((btn) => {
      btn.addEventListener('click', () => startEditQuiz(btn.getAttribute('data-edit-quiz')));
    });

    container.querySelectorAll('[data-delete-quiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const quizId = btn.getAttribute('data-delete-quiz');
        const target = getQuizById(quizId);
        if (!target) return;
        openModal({
          title: 'Delete Examination',
          bodyHtml: `<p>Are you sure you want to permanently remove <strong>${escapeHtml(target.title)}</strong> from the quiz catalog?</p>`,
          confirmText: 'Delete Quiz',
          cancelText: 'Cancel',
          confirmClass: 'btn-danger',
          onConfirm: () => {
            deleteQuizById(quizId);
            showToast('Quiz deleted successfully.', 'info');
            render();
          },
        });
      });
    });

    // Quiz Editor handlers
    if (activeTab === 'editor' && editingQuizDraft) {
      const cancelEditor = () => {
        editingQuizDraft = null;
        activeTab = 'quizzes';
        render();
      };
      container.querySelector('#editor-cancel-btn')?.addEventListener('click', cancelEditor);
      container.querySelector('#editor-cancel-bottom')?.addEventListener('click', cancelEditor);

      container.querySelector('#add-question-btn')?.addEventListener('click', () => {
        syncDraftFromDom();
        editingQuizDraft.questions.push(createEmptyQuestion());
        render();
      });

      container.querySelectorAll('[data-remove-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          syncDraftFromDom();
          const idx = Number(btn.getAttribute('data-remove-q'));
          editingQuizDraft.questions.splice(idx, 1);
          render();
        });
      });

      container.querySelector('#quiz-editor-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        syncDraftFromDom();

        if (!editingQuizDraft.title.trim()) {
          showToast('Please enter a quiz title.', 'error');
          return;
        }
        const invalidQ = editingQuizDraft.questions.some(
          (item) => !item.question.trim() || item.options.some((o) => !o.trim())
        );
        if (invalidQ) {
          showToast('Please complete every question prompt and all four answer options.', 'error');
          return;
        }

        const cleanQuiz = {
          id: editingQuizDraft.id,
          title: editingQuizDraft.title.trim(),
          category: editingQuizDraft.category,
          description: editingQuizDraft.description.trim(),
          difficulty: editingQuizDraft.difficulty,
          duration: editingQuizDraft.duration,
          totalMarks: editingQuizDraft.totalMarks,
          passingPercentage: editingQuizDraft.passingPercentage,
          negativeMarking: editingQuizDraft.negativeMarking,
          scheduledDate: editingQuizDraft.scheduledDate,
          isUpcoming: editingQuizDraft.isUpcoming,
          questions: editingQuizDraft.questions.map((item) => ({
            id: item.id,
            question: item.question.trim(),
            options: item.options.map((o) => o.trim()),
            correctIndex: item.correctIndex,
            marks: item.marks,
            explanation: item.explanation.trim() || 'Official answer verified by course faculty.',
          })),
        };

        upsertQuiz(cleanQuiz);
        showToast(
          editingQuizDraft.isNew ? 'New quiz published to portal.' : 'Quiz changes saved.',
          'success'
        );
        editingQuizDraft = null;
        activeTab = 'quizzes';
        render();
      });
    }

    // Categories Management handlers
    container.querySelector('#add-category-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = container.querySelector('#new-category-input');
      const name = input?.value.trim();
      if (!name) return;
      const current = getCategories();
      if (current.some((c) => c.toLowerCase() === name.toLowerCase())) {
        showToast('This category already exists.', 'error');
        return;
      }
      saveCategories([...current, name]);
      showToast(`Category "${name}" added.`, 'success');
      render();
    });

    container.querySelectorAll('[data-delete-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.getAttribute('data-delete-cat');
        const usedBy = getQuizzes().filter((q) => q.category === cat).length;
        if (usedBy > 0) {
          showToast(`Cannot delete "${cat}" while ${usedBy} quiz(zes) are assigned to it.`, 'error');
          return;
        }
        saveCategories(getCategories().filter((c) => c !== cat));
        showToast(`Category "${cat}" removed.`, 'info');
        render();
      });
    });

    // Student Results Search & Actions
    const resSearch = container.querySelector('#admin-results-search');
    if (resSearch) {
      resSearch.addEventListener('input', (e) => {
        resultsQuery = e.target.value;
        const caret = e.target.selectionStart;
        render();
        const fresh = container.querySelector('#admin-results-search');
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(caret, caret);
        }
      });
    }

    container.querySelectorAll('[data-admin-review]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.navigate('result', { attemptId: btn.getAttribute('data-admin-review') });
      });
    });

    container.querySelectorAll('[data-admin-pdf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-admin-pdf');
        const found = getAttempts().find((a) => a.id === id);
        if (found) downloadResultPDF(found, null);
      });
    });
  }

  render();
}
