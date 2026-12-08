/**
 * views/landing.js
 * University examination portal landing page featuring welcome hero,
 * live portal metrics, interactive 8-category explorer, and workflow guide.
 */

import { HERO_IMAGE_PATH } from '../data.js';
import { getCategoryIcon, icon } from '../icons.js';
import { getAttempts, getCategories, getCurrentUser, getQuizzes, getStudents } from '../storage.js';
import { escapeHtml } from '../utils.js';

export function renderLandingView(container, app) {
  const quizzes = getQuizzes();
  const categories = getCategories();
  const attempts = getAttempts();
  const students = getStudents();
  const user = getCurrentUser();

  const totalQuestions = quizzes.reduce((acc, q) => acc + (q.questions?.length || 0), 0);
  const avgScore =
    attempts.length > 0
      ? (attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length).toFixed(1)
      : '0.0';

  container.innerHTML = `
    <div class="container page-enter">
      <!-- Welcome Hero Section -->
      <section class="hero-split" aria-labelledby="hero-heading">
        <div class="hero-content">
          <p class="hero-kicker">Academic Examination &amp; Assessment Portal</p>
          <h1 id="hero-heading" class="hero-title">
            Precision testing built for <span class="hero-title-accent">modern scholars</span>
          </h1>
          <p class="hero-description">
            Take timed university assessments across eight academic disciplines, monitor your mastery
            through live analytics, review detailed answer explanations, and manage custom exams from
            one unified examination environment.
          </p>
          <div class="hero-cta-row">
            <button type="button" class="btn btn-gradient btn-lg" id="landing-start-btn">
              <span>Explore Quizzes</span>
              ${icon('arrowRight', 18)}
            </button>
            <button type="button" class="btn btn-secondary btn-lg" id="landing-dashboard-btn">
              <span>${user ? 'Open Student Dashboard' : 'Student Sign In'}</span>
            </button>
          </div>
          <div class="meta-line" style="margin-top:4px;">
            <span>Timed MCQs with Auto-Submit</span>
            <span class="meta-sep" aria-hidden="true">&middot;</span>
            <span>Instant PDF Scorecards</span>
            <span class="meta-sep" aria-hidden="true">&middot;</span>
            <span>Faculty Admin Suite</span>
          </div>
        </div>

        <div class="hero-media">
          <img
            src="${HERO_IMAGE_PATH}"
            alt="Meridian Exam university digital examination hall at twilight"
            referrerpolicy="no-referrer"
            onerror="this.style.display='none'"
          />
          <div class="hero-media-scrim">
            <div class="hero-media-caption">Autumn Examination Term</div>
            <div class="hero-media-meta">
              ${quizzes.length} structured assessments &middot; ${totalQuestions} peer-reviewed questions ready
            </div>
          </div>
        </div>
      </section>

      <!-- Live Portal Statistics Strip -->
      <section class="kpi-strip" aria-label="Portal statistics">
        <article class="kpi-card">
          <span class="kpi-label">Available Examinations</span>
          <span class="kpi-value tabular">${quizzes.length}</span>
          <span class="kpi-sub">Across ${categories.length} academic departments</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Curated Question Bank</span>
          <span class="kpi-value tabular">${totalQuestions}</span>
          <span class="kpi-sub">Complete with step-by-step explanations</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Registered Scholars</span>
          <span class="kpi-value tabular">${students.length}</span>
          <span class="kpi-sub">${attempts.length} graded submissions recorded</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Portal Average Accuracy</span>
          <span class="kpi-value tabular">${avgScore}%</span>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(100, Number(avgScore))}%"></div>
          </div>
        </article>
      </section>

      <!-- Quiz Categories Directory -->
      <section aria-labelledby="categories-heading">
        <div class="section-header">
          <div>
            <h2 id="categories-heading" class="section-title">Examination Disciplines</h2>
            <p class="section-subtitle">
              Select an academic subject below to browse available exams, inspect difficulty rules, and begin testing.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="landing-all-cats-btn">
            View Full Catalog
          </button>
        </div>

        <div class="category-grid">
          ${categories
            .map((cat) => {
              const count = quizzes.filter((q) => q.category === cat).length;
              return `
                <button type="button" class="category-card" data-category="${escapeHtml(cat)}">
                  <span class="category-icon">${getCategoryIcon(cat)}</span>
                  <span class="category-name">${escapeHtml(cat)}</span>
                  <span class="meta-line">
                    <span class="tabular">${count} ${count === 1 ? 'Quiz' : 'Quizzes'}</span>
                    <span class="meta-sep" aria-hidden="true">&middot;</span>
                    <span>Browse</span>
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
      </section>

      <!-- Examination Process Overview -->
      <section aria-labelledby="workflow-heading">
        <div class="section-header">
          <div>
            <h2 id="workflow-heading" class="section-title">Structured Examination Workflow</h2>
            <p class="section-subtitle">
              Designed for focus and clarity from pre-exam briefing through verified scorecard export.
            </p>
          </div>
        </div>

        <div class="workflow-grid">
          <article class="workflow-step">
            <div class="workflow-num">01</div>
            <h3>Review Exam Rules</h3>
            <p>
              Inspect total marks, time limit, passing criteria, and negative marking policies before
              the countdown clock starts.
            </p>
          </article>
          <article class="workflow-step">
            <div class="workflow-num">02</div>
            <h3>Interactive Timed Testing</h3>
            <p>
              Navigate questions seamlessly via the palette, flag uncertain items for review, clear
              answers cleanly, and rely on automatic submission at zero.
            </p>
          </article>
          <article class="workflow-step">
            <div class="workflow-num">03</div>
            <h3>Analytics &amp; Answer Review</h3>
            <p>
              Receive immediate graded scorecards, study rationale for every question, track trends
              in Chart.js graphs, and download a PDF transcript.
            </p>
          </article>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#landing-start-btn')?.addEventListener('click', () => {
    app.navigate('quizzes');
  });

  container.querySelector('#landing-dashboard-btn')?.addEventListener('click', () => {
    app.navigate(user ? 'dashboard' : 'auth');
  });

  container.querySelector('#landing-all-cats-btn')?.addEventListener('click', () => {
    app.navigate('quizzes');
  });

  container.querySelectorAll('.category-card').forEach((card) => {
    card.addEventListener('click', () => {
      const cat = card.getAttribute('data-category');
      app.navigate('quizzes', { category: cat });
    });
  });
}
