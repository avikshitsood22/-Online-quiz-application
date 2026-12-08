/**
 * views/exam.js
 * Interactive University Examination Interface featuring:
 * - Question & option shuffling with accurate answer mapping
 * - Live countdown timer with <= 60s visual warning & auto-submit at 00:00
 * - Question navigation palette (Current, Answered, Marked, Unanswered)
 * - Next/Previous, Mark for Review, Clear Answer, Save & Exit
 * - Final submission confirmation modal & post-submission answer locking
 */

import { icon } from '../icons.js';
import {
  addAttempt,
  clearQuizProgress,
  getCurrentUser,
  getQuizById,
  loadQuizProgress,
  saveQuizProgress,
} from '../storage.js';
import {
  escapeHtml,
  formatTimer,
  openModal,
  showToast,
  shuffleArray,
  uid,
} from '../utils.js';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Prepares quiz questions with optional question order and option shuffling.
 */
function buildExamQuestions(rawQuestions, shuffleQuestions, shuffleOptions) {
  const ordered = shuffleQuestions ? shuffleArray(rawQuestions) : [...rawQuestions];

  return ordered.map((q) => {
    const indexedOptions = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));
    const finalOptions = shuffleOptions ? shuffleArray(indexedOptions) : indexedOptions;
    const newCorrectIndex = finalOptions.findIndex((o) => o.isCorrect);

    return {
      id: q.id,
      question: q.question,
      options: finalOptions.map((o) => o.text),
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
      marks: Number(q.marks) || 1,
      explanation: q.explanation || 'Review the course notes for additional detail on this topic.',
    };
  });
}

export function renderExamView(container, app, params = {}) {
  let session = null;

  if (params.resume) {
    session = loadQuizProgress();
  }

  if (!session) {
    const quiz = getQuizById(params.quizId);
    if (!quiz || !quiz.questions?.length) {
      showToast('Quiz unavailable or has no questions.', 'error');
      app.navigate('quizzes');
      return () => {};
    }

    const totalSeconds = Math.max(60, Math.round(quiz.duration * 60));
    const preparedQuestions = buildExamQuestions(
      quiz.questions,
      params.shuffleQuestions !== false,
      params.shuffleOptions !== false
    );

    session = {
      quizId: quiz.id,
      quizTitle: quiz.title,
      category: quiz.category,
      difficulty: quiz.difficulty,
      totalMarks: preparedQuestions.reduce((acc, q) => acc + q.marks, 0),
      passingPercentage: quiz.passingPercentage,
      negativeMarking: Number(quiz.negativeMarking) || 0,
      totalSeconds,
      remainingSeconds: totalSeconds,
      currentIndex: 0,
      questions: preparedQuestions,
      selections: Array(preparedQuestions.length).fill(null),
      marked: Array(preparedQuestions.length).fill(false),
      submitted: false,
    };
    saveQuizProgress(session);
  }

  let timerInterval = null;

  function computeCounts() {
    const answered = session.selections.filter((s) => s !== null).length;
    const marked = session.marked.filter(Boolean).length;
    const unanswered = session.questions.length - answered;
    return { answered, marked, unanswered };
  }

  function finalizeSubmission(autoSubmitted = false) {
    if (session.submitted) return;
    session.submitted = true;

    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }

    const user = getCurrentUser();
    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;
    let rawMarks = 0;

    const answerRecords = session.questions.map((q, idx) => {
      const selectedIndex = session.selections[idx];
      let isCorrect = false;

      if (selectedIndex === null) {
        unattemptedCount += 1;
      } else if (selectedIndex === q.correctIndex) {
        correctCount += 1;
        isCorrect = true;
        rawMarks += q.marks;
      } else {
        incorrectCount += 1;
        rawMarks -= session.negativeMarking;
      }

      return {
        questionId: q.id,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        selectedIndex,
        isCorrect,
        marks: q.marks,
        explanation: q.explanation,
      };
    });

    const marksObtained = Math.max(0, Math.round(rawMarks * 100) / 100);
    const totalMarks = session.totalMarks || 1;
    const percentage = Math.max(0, Math.min(100, (marksObtained / totalMarks) * 100));
    const timeTakenSeconds = Math.max(1, session.totalSeconds - session.remainingSeconds);

    const attempt = {
      id: uid('att'),
      studentId: user ? user.id : 'guest',
      studentName: user ? user.name : 'Guest Candidate',
      studentEmail: user ? user.email : 'guest@meridian.edu',
      quizId: session.quizId,
      quizTitle: session.quizTitle,
      category: session.category,
      difficulty: session.difficulty,
      totalQuestions: session.questions.length,
      correctCount,
      incorrectCount,
      unattemptedCount,
      marksObtained,
      totalMarks,
      percentage: Math.round(percentage * 10) / 10,
      passingPercentage: session.passingPercentage,
      passed: percentage >= session.passingPercentage,
      timeTakenSeconds,
      completedAt: new Date().toISOString(),
      answers: answerRecords,
    };

    addAttempt(attempt);
    clearQuizProgress();

    if (autoSubmitted) {
      showToast('Time expired. Your quiz has been submitted automatically.', 'info');
    } else {
      showToast('Examination submitted and graded.', 'success');
    }

    app.navigate('result', { attemptId: attempt.id });
  }

  function promptSubmitConfirmation() {
    if (session.submitted) return;
    const { answered, unanswered, marked } = computeCounts();

    openModal({
      title: 'Confirm Final Submission',
      bodyHtml: `
        <p style="margin-bottom:14px;">
          Once submitted, your answers are locked and cannot be modified. Please verify your summary below:
        </p>
        <div class="spec-grid" style="margin:12px 0;padding:14px 0;">
          <div class="spec-item">
            <span class="spec-label">Answered</span>
            <span class="spec-value tabular" style="color:var(--color-success);">${answered}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Unanswered</span>
            <span class="spec-value tabular" style="color:var(--color-danger);">${unanswered}</span>
          </div>
          <div class="spec-item">
            <span class="spec-label">Marked for Review</span>
            <span class="spec-value tabular" style="color:var(--color-warning);">${marked}</span>
          </div>
        </div>
        ${
          unanswered > 0
            ? `<p style="font-size:0.86rem;color:var(--color-warning);">You still have ${unanswered} unanswered question${unanswered === 1 ? '' : 's'}.</p>`
            : `<p style="font-size:0.86rem;color:var(--color-success);">All questions have been answered.</p>`
        }
      `,
      confirmText: 'Submit Examination',
      cancelText: 'Continue Testing',
      confirmClass: 'btn-gradient',
      onConfirm: () => finalizeSubmission(false),
    });
  }

  function updateTimerDisplay() {
    const timerEl = container.querySelector('#exam-timer-box');
    const timeText = container.querySelector('#exam-timer-text');
    const warnText = container.querySelector('#exam-timer-warn');
    if (!timerEl || !timeText) return;

    timeText.textContent = formatTimer(session.remainingSeconds);
    const isLow = session.remainingSeconds <= 60;
    timerEl.classList.toggle('is-warning', isLow);
    if (warnText) {
      warnText.textContent = isLow ? 'Low Time' : 'Remaining';
    }
  }

  function renderUI() {
    const q = session.questions[session.currentIndex];
    const selectedIdx = session.selections[session.currentIndex];
    const isMarked = session.marked[session.currentIndex];
    const { answered, unanswered, marked } = computeCounts();
    const progressPct = Math.round(((session.currentIndex + 1) / session.questions.length) * 100);
    const isLowTime = session.remainingSeconds <= 60;

    container.innerHTML = `
      <div class="container page-enter">
        <!-- Exam Top Strip: Title, Progress, Countdown Timer -->
        <div class="exam-topbar">
          <div>
            <div class="meta-line">
              <span style="color:var(--brand-cyan);font-weight:600;">${escapeHtml(session.category)}</span>
              <span class="meta-sep">&middot;</span>
              <span>${escapeHtml(session.difficulty)}</span>
              ${
                session.negativeMarking > 0
                  ? `<span class="meta-sep">&middot;</span><span class="tabular">-${session.negativeMarking} negative</span>`
                  : ''
              }
            </div>
            <h1 style="font-size:1.25rem;margin-top:2px;">${escapeHtml(session.quizTitle)}</h1>
          </div>

          <div class="control-group">
            <div class="exam-timer ${isLowTime ? 'is-warning' : ''}" id="exam-timer-box" role="timer" aria-live="off">
              ${icon('clock', 18)}
              <span id="exam-timer-text">${formatTimer(session.remainingSeconds)}</span>
              <span id="exam-timer-warn" style="font-family:var(--font-body);font-size:0.75rem;font-weight:600;">
                ${isLowTime ? 'Low Time' : 'Remaining'}
              </span>
            </div>

            <button type="button" class="btn btn-secondary btn-sm" id="exam-save-exit-btn">
              Save &amp; Exit
            </button>

            <button type="button" class="btn btn-gradient btn-sm" id="exam-submit-top-btn">
              Finish &amp; Submit
            </button>
          </div>
        </div>

        <!-- Question Progress Bar -->
        <div style="margin-bottom:20px;">
          <div class="meta-line" style="justify-content:space-between;margin-bottom:6px;">
            <span>Question <strong class="tabular">${session.currentIndex + 1}</strong> of <strong class="tabular">${session.questions.length}</strong></span>
            <span>
              <span class="tabular">${answered}</span> Answered &middot;
              <span class="tabular">${unanswered}</span> Unanswered &middot;
              <span class="tabular">${marked}</span> Marked
            </span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${progressPct}%"></div>
          </div>
        </div>

        <!-- Two-Zone Exam Stage -->
        <div class="exam-grid">
          <!-- Left Zone: Active Question & Options -->
          <section class="glass-panel question-stage" aria-label="Active examination question">
            <div class="question-header">
              <div class="meta-line">
                <span style="font-weight:600;color:var(--text-primary);">Question ${session.currentIndex + 1}</span>
                <span class="meta-sep">&middot;</span>
                <span class="tabular">${q.marks} ${q.marks === 1 ? 'Mark' : 'Marks'}</span>
              </div>
              ${
                isMarked
                  ? `<span class="status-label status-label--warn">${icon('flag', 15)}<span>Marked for Review</span></span>`
                  : ''
              }
            </div>

            <h2 class="question-prompt">${escapeHtml(q.question)}</h2>

            <div class="options-stack" role="radiogroup" aria-label="Answer choices">
              ${q.options
                .map(
                  (optText, idx) => `
                    <button
                      type="button"
                      class="option-btn ${selectedIdx === idx ? 'is-selected' : ''}"
                      data-option-index="${idx}"
                      role="radio"
                      aria-checked="${selectedIdx === idx ? 'true' : 'false'}"
                      ${session.submitted ? 'disabled' : ''}
                    >
                      <span class="option-key">${OPTION_LETTERS[idx] || idx + 1}</span>
                      <span>${escapeHtml(optText)}</span>
                    </button>
                  `
                )
                .join('')}
            </div>

            <div class="question-controls">
              <div class="control-group">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-mark-review">
                  ${icon('flag', 15)}
                  <span>${isMarked ? 'Unmark Review' : 'Mark for Review'}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-clear-answer" ${selectedIdx === null ? 'disabled' : ''}>
                  Clear Answer
                </button>
              </div>

              <div class="control-group">
                <button type="button" class="btn btn-secondary" id="btn-prev-q" ${session.currentIndex === 0 ? 'disabled' : ''}>
                  ${icon('arrowLeft', 16)}
                  <span>Previous</span>
                </button>
                ${
                  session.currentIndex < session.questions.length - 1
                    ? `<button type="button" class="btn btn-primary" id="btn-next-q">
                         <span>Next Question</span>
                         ${icon('arrowRight', 16)}
                       </button>`
                    : `<button type="button" class="btn btn-gradient" id="btn-submit-bottom">
                         <span>Submit Quiz</span>
                         ${icon('check', 16)}
                       </button>`
                }
              </div>
            </div>
          </section>

          <!-- Right Zone: Question Navigation Palette -->
          <aside class="glass-panel palette-sidebar" aria-label="Question navigation panel">
            <div>
              <h3 style="font-size:1.02rem;margin-bottom:4px;">Question Palette</h3>
              <p class="meta-line">Click any number to jump directly</p>
            </div>

            <div class="palette-grid">
              ${session.questions
                .map((_, idx) => {
                  const classes = ['palette-btn'];
                  if (idx === session.currentIndex) {
                    classes.push('is-current');
                  } else if (session.marked[idx]) {
                    classes.push('is-marked');
                  } else if (session.selections[idx] !== null) {
                    classes.push('is-answered');
                  }
                  return `
                    <button
                      type="button"
                      class="${classes.join(' ')}"
                      data-jump-index="${idx}"
                      aria-label="Go to question ${idx + 1}"
                    >
                      ${idx + 1}
                    </button>
                  `;
                })
                .join('')}
            </div>

            <div class="palette-legend">
              <div class="legend-item">
                <span class="legend-swatch legend-swatch--current"></span>
                <span>Current</span>
              </div>
              <div class="legend-item">
                <span class="legend-swatch legend-swatch--answered"></span>
                <span>Answered (${answered})</span>
              </div>
              <div class="legend-item">
                <span class="legend-swatch legend-swatch--marked"></span>
                <span>Review (${marked})</span>
              </div>
              <div class="legend-item">
                <span class="legend-swatch legend-swatch--unanswered"></span>
                <span>Unanswered (${unanswered})</span>
              </div>
            </div>

            <button type="button" class="btn btn-gradient" id="palette-submit-btn" style="width:100%;">
              Submit Final Answers
            </button>
          </aside>
        </div>
      </div>
    `;

    // Bind option selection
    container.querySelectorAll('[data-option-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (session.submitted) return;
        session.selections[session.currentIndex] = Number(btn.getAttribute('data-option-index'));
        saveQuizProgress(session);
        renderUI();
      });
    });

    // Bind palette jump
    container.querySelectorAll('[data-jump-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        session.currentIndex = Number(btn.getAttribute('data-jump-index'));
        saveQuizProgress(session);
        renderUI();
      });
    });

    container.querySelector('#btn-mark-review')?.addEventListener('click', () => {
      session.marked[session.currentIndex] = !session.marked[session.currentIndex];
      saveQuizProgress(session);
      renderUI();
    });

    container.querySelector('#btn-clear-answer')?.addEventListener('click', () => {
      if (session.submitted) return;
      session.selections[session.currentIndex] = null;
      saveQuizProgress(session);
      renderUI();
    });

    container.querySelector('#btn-prev-q')?.addEventListener('click', () => {
      if (session.currentIndex > 0) {
        session.currentIndex -= 1;
        saveQuizProgress(session);
        renderUI();
      }
    });

    container.querySelector('#btn-next-q')?.addEventListener('click', () => {
      if (session.currentIndex < session.questions.length - 1) {
        session.currentIndex += 1;
        saveQuizProgress(session);
        renderUI();
      }
    });

    container.querySelector('#exam-save-exit-btn')?.addEventListener('click', () => {
      saveQuizProgress(session);
      showToast('Quiz progress saved. You can resume anytime from Dashboard or Catalog.', 'info');
      app.navigate('dashboard');
    });

    container.querySelector('#exam-submit-top-btn')?.addEventListener('click', promptSubmitConfirmation);
    container.querySelector('#btn-submit-bottom')?.addEventListener('click', promptSubmitConfirmation);
    container.querySelector('#palette-submit-btn')?.addEventListener('click', promptSubmitConfirmation);
  }

  // Keyboard shortcuts for accessibility & efficiency
  function handleKeyDown(e) {
    if (session.submitted) return;
    if (document.getElementById('modal-root')?.classList.contains('is-open')) return;

    if (e.key >= '1' && e.key <= '4') {
      const idx = Number(e.key) - 1;
      if (idx < session.questions[session.currentIndex].options.length) {
        session.selections[session.currentIndex] = idx;
        saveQuizProgress(session);
        renderUI();
      }
    } else if (e.key === 'ArrowRight' && session.currentIndex < session.questions.length - 1) {
      session.currentIndex += 1;
      saveQuizProgress(session);
      renderUI();
    } else if (e.key === 'ArrowLeft' && session.currentIndex > 0) {
      session.currentIndex -= 1;
      saveQuizProgress(session);
      renderUI();
    }
  }

  document.addEventListener('keydown', handleKeyDown);
  renderUI();

  // Start live 1-second countdown timer
  timerInterval = window.setInterval(() => {
    if (session.submitted) return;
    session.remainingSeconds -= 1;
    saveQuizProgress(session);

    if (session.remainingSeconds === 60) {
      showToast('1 minute remaining in this examination.', 'info');
    }

    if (session.remainingSeconds <= 0) {
      session.remainingSeconds = 0;
      updateTimerDisplay();
      finalizeSubmission(true);
      return;
    }

    updateTimerDisplay();
  }, 1000);

  // Return cleanup function invoked by app router when leaving the Exam view
  return () => {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
    document.removeEventListener('keydown', handleKeyDown);
  };
}
