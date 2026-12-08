/**
 * views/instructions.js
 * Pre-examination briefing showing quiz metadata, total questions, total marks,
 * duration, passing threshold, difficulty level, negative marking rules,
 * randomization controls, and Start Quiz button.
 */

import { icon } from '../icons.js';
import { getQuizById, loadQuizProgress } from '../storage.js';
import { escapeHtml } from '../utils.js';

export function renderInstructionsView(container, app, params = {}) {
  const quiz = getQuizById(params.quizId);
  if (!quiz) {
    container.innerHTML = `
      <div class="container page-enter">
        <div class="glass-panel empty-state">
          <h2>Quiz Not Found</h2>
          <p>The selected examination could not be located or may have been removed.</p>
          <button type="button" class="btn btn-primary" id="back-to-catalog-btn">Back to Quiz Catalog</button>
        </div>
      </div>
    `;
    container.querySelector('#back-to-catalog-btn')?.addEventListener('click', () => app.navigate('quizzes'));
    return;
  }

  const savedSession = loadQuizProgress();
  const hasMatchingResume = savedSession && savedSession.quizId === quiz.id;
  const negRule =
    quiz.negativeMarking > 0
      ? `-${quiz.negativeMarking} mark deducted per incorrect answer`
      : 'No negative marking';

  container.innerHTML = `
    <div class="container page-enter">
      <div class="instructions-layout">
        <div style="margin-bottom:16px;">
          <button type="button" class="btn btn-ghost btn-sm" id="inst-back-btn">
            ${icon('arrowLeft', 16)}
            <span>Back to Catalog</span>
          </button>
        </div>

        <section class="glass-panel">
          <div class="meta-line" style="margin-bottom:8px;">
            <span style="color:var(--brand-cyan);font-weight:600;">${escapeHtml(quiz.category)}</span>
            <span class="meta-sep">&middot;</span>
            <span>Difficulty: ${escapeHtml(quiz.difficulty)}</span>
            ${quiz.isUpcoming ? `<span class="meta-sep">&middot;</span><span>Scheduled Preview Mode</span>` : ''}
          </div>

          <h1 style="font-size:clamp(1.5rem,2.6vw,2.1rem);margin-bottom:10px;">
            ${escapeHtml(quiz.title)}
          </h1>
          <p style="color:var(--text-secondary);max-width:68ch;">
            ${escapeHtml(quiz.description)}
          </p>

          <!-- Official Exam Specifications Grid -->
          <div class="spec-grid" aria-label="Examination specifications">
            <div class="spec-item">
              <span class="spec-label">Total Questions</span>
              <span class="spec-value tabular">${quiz.questions.length} MCQs</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Total Marks</span>
              <span class="spec-value tabular">${quiz.totalMarks} Marks</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Time Duration</span>
              <span class="spec-value tabular">${quiz.duration} Minutes</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Passing Percentage</span>
              <span class="spec-value tabular">${quiz.passingPercentage}%</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Difficulty Level</span>
              <span class="spec-value">${escapeHtml(quiz.difficulty)}</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Negative Marking</span>
              <span class="spec-value" style="font-size:0.98rem;">${escapeHtml(negRule)}</span>
            </div>
          </div>

          <!-- Examination Instructions -->
          <h2 style="font-size:1.1rem;">Candidate Guidelines &amp; Rules</h2>
          <ol class="rules-list">
            <li>Each question presents four multiple-choice options with exactly one correct answer.</li>
            <li>The live countdown timer begins immediately once you press <strong>Start Quiz</strong>.</li>
            <li>When the timer reaches <strong>00:00</strong>, your examination is automatically submitted and locked.</li>
            <li>Use the <strong>Question Navigation Panel</strong> on the right to jump freely between items, flag questions with <strong>Mark for Review</strong>, or reset a choice via <strong>Clear Answer</strong>.</li>
            <li>Unattempted questions carry <strong>0 marks</strong> and do not incur negative penalties.</li>
            <li>You may click <strong>Save &amp; Exit</strong> at any time to store your progress locally and resume later.</li>
          </ol>

          <!-- Randomization Preferences -->
          <div class="exam-options-bar">
            <label class="checkbox-row">
              <input type="checkbox" id="opt-shuffle-questions" checked />
              <span>Randomize question order</span>
            </label>
            <label class="checkbox-row">
              <input type="checkbox" id="opt-shuffle-options" checked />
              <span>Shuffle answer options</span>
            </label>
          </div>

          <!-- Primary Launch Actions -->
          <div class="control-group" style="justify-content:space-between;">
            <div class="control-group">
              <button type="button" class="btn btn-gradient btn-lg" id="start-quiz-btn">
                <span>Start Quiz Now</span>
                ${icon('arrowRight', 18)}
              </button>
              ${
                hasMatchingResume
                  ? `<button type="button" class="btn btn-secondary btn-lg" id="resume-quiz-btn">
                       Resume Saved Progress
                     </button>`
                  : ''
              }
            </div>
            <span class="meta-line">Keyboard shortcuts: 1–4 select &middot; Left/Right navigate</span>
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelector('#inst-back-btn')?.addEventListener('click', () => {
    app.navigate('quizzes');
  });

  container.querySelector('#start-quiz-btn')?.addEventListener('click', () => {
    const shuffleQuestions = Boolean(container.querySelector('#opt-shuffle-questions')?.checked);
    const shuffleOptions = Boolean(container.querySelector('#opt-shuffle-options')?.checked);
    app.navigate('exam', {
      quizId: quiz.id,
      shuffleQuestions,
      shuffleOptions,
      resume: false,
    });
  });

  container.querySelector('#resume-quiz-btn')?.addEventListener('click', () => {
    app.navigate('exam', { resume: true });
  });
}
