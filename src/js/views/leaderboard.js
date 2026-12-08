/**
 * views/leaderboard.js
 * Global academic leaderboard ranking top performers by average accuracy,
 * total marks earned, and examinations completed, with category filtering.
 */

import { icon } from '../icons.js';
import { getAttempts, getCategories, getCurrentUser, getStudents } from '../storage.js';
import { escapeHtml } from '../utils.js';

export function renderLeaderboardView(container) {
  const categories = getCategories();
  const students = getStudents();
  const allAttempts = getAttempts();
  const currentUser = getCurrentUser();

  let selectedCategory = 'All';

  function computeRankings() {
    const filteredAttempts =
      selectedCategory === 'All'
        ? allAttempts
        : allAttempts.filter((a) => a.category === selectedCategory);

    const byStudent = new Map();

    filteredAttempts.forEach((a) => {
      const key = a.studentId || a.studentEmail;
      const studentObj = students.find((s) => s.id === a.studentId);
      const entry = byStudent.get(key) || {
        studentId: a.studentId,
        name: studentObj?.name || a.studentName,
        email: studentObj?.email || a.studentEmail,
        department: studentObj?.department || 'General Studies',
        attemptsCount: 0,
        passedCount: 0,
        totalPercentage: 0,
        bestScore: 0,
        totalMarks: 0,
      };
      entry.attemptsCount += 1;
      if (a.passed) entry.passedCount += 1;
      entry.totalPercentage += a.percentage;
      entry.bestScore = Math.max(entry.bestScore, a.percentage);
      entry.totalMarks = Math.round((entry.totalMarks + a.marksObtained) * 100) / 100;
      byStudent.set(key, entry);
    });

    return Array.from(byStudent.values())
      .map((entry) => ({
        ...entry,
        avgScore: entry.attemptsCount > 0 ? entry.totalPercentage / entry.attemptsCount : 0,
      }))
      .sort((a, b) => {
        if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
        return b.totalMarks - a.totalMarks;
      });
  }

  function renderContent() {
    const rankings = computeRankings();
    const topThree = rankings.slice(0, 3);

    const podiumHtml =
      topThree.length > 0
        ? `
          <section class="podium-grid" aria-label="Top three scholars">
            ${topThree
              .map(
                (row, idx) => `
                  <article class="podium-card ${idx === 0 ? 'podium-card--first' : ''}">
                    <div class="meta-line" style="justify-content:space-between;">
                      <span class="podium-rank">Rank #${idx + 1}</span>
                      ${icon('award', 18)}
                    </div>
                    <h2 style="font-size:1.25rem;">${escapeHtml(row.name)}</h2>
                    <div class="meta-line">${escapeHtml(row.department)}</div>
                    <div style="margin-top:8px;display:flex;align-items:baseline;justify-content:space-between;">
                      <span class="kpi-value tabular" style="font-size:1.65rem;">${row.avgScore.toFixed(1)}%</span>
                      <span class="meta-line tabular">${row.attemptsCount} ${row.attemptsCount === 1 ? 'exam' : 'exams'} &middot; ${row.totalMarks} pts</span>
                    </div>
                  </article>
                `
              )
              .join('')}
          </section>
        `
        : '';

    const tableHtml =
      rankings.length > 0
        ? `
          <div class="glass-panel">
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:70px;">Rank</th>
                    <th>Scholar</th>
                    <th>Department</th>
                    <th class="num-col">Quizzes</th>
                    <th class="num-col">Best Score</th>
                    <th class="num-col">Total Marks</th>
                    <th class="num-col">Avg. Score</th>
                  </tr>
                </thead>
                <tbody>
                  ${rankings
                    .map((row, idx) => {
                      const isMe = currentUser && row.studentId === currentUser.id;
                      return `
                        <tr style="${isMe ? 'background:var(--brand-purple-soft);' : ''}">
                          <td class="tabular" style="font-weight:700;">#${idx + 1}</td>
                          <td>
                            <div style="font-weight:600;">
                              ${escapeHtml(row.name)}
                              ${isMe ? '<span style="color:var(--brand-cyan);font-size:0.78rem;margin-left:6px;">(You)</span>' : ''}
                            </div>
                            <div class="meta-line">${escapeHtml(row.email)}</div>
                          </td>
                          <td style="color:var(--text-secondary);">${escapeHtml(row.department)}</td>
                          <td class="num-col">${row.attemptsCount}</td>
                          <td class="num-col">${row.bestScore.toFixed(1)}%</td>
                          <td class="num-col">${row.totalMarks}</td>
                          <td class="num-col" style="font-weight:700;color:var(--brand-cyan);">${row.avgScore.toFixed(1)}%</td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        `
        : `
          <div class="glass-panel empty-state">
            <p>No graded submissions recorded in this category yet.</p>
          </div>
        `;

    const body = container.querySelector('#leaderboard-body');
    if (body) {
      body.innerHTML = `${podiumHtml}${tableHtml}`;
    }
  }

  container.innerHTML = `
    <div class="container page-enter">
      <div class="section-header">
        <div>
          <h1 class="section-title">Academic Leaderboard</h1>
          <p class="section-subtitle">
            Top-performing students ranked by average examination percentage and cumulative marks earned.
          </p>
        </div>
      </div>

      <div class="filter-tabs" role="tablist" aria-label="Filter leaderboard by category">
        <button type="button" class="filter-tab is-active" data-lb-cat="All">All Disciplines</button>
        ${categories
          .map(
            (cat) => `
              <button type="button" class="filter-tab" data-lb-cat="${escapeHtml(cat)}">
                ${escapeHtml(cat)}
              </button>
            `
          )
          .join('')}
      </div>

      <div id="leaderboard-body"></div>
    </div>
  `;

  renderContent();

  container.querySelectorAll('[data-lb-cat]').forEach((tab) => {
    tab.addEventListener('click', () => {
      selectedCategory = tab.getAttribute('data-lb-cat');
      container.querySelectorAll('[data-lb-cat]').forEach((t) => {
        t.classList.toggle('is-active', t === tab);
      });
      renderContent();
    });
  });
}
