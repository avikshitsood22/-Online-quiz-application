/**
 * charts.js
 * Chart.js performance analytics renderer with automatic instance cleanup
 * and Light/Dark theme-aware color palettes.
 */

import Chart from 'chart.js/auto';

const activeCharts = new Map();

/**
 * Destroys all active Chart.js instances before rendering a new view.
 */
export function destroyAllCharts() {
  activeCharts.forEach((chart) => {
    try {
      chart.destroy();
    } catch {
      // Ignore already-destroyed canvases
    }
  });
  activeCharts.clear();
}

function getThemeColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    text: isDark ? '#cbd5e7' : '#3b4968',
    grid: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 27, 76, 0.08)',
    purple: isDark ? '#8b5cf6' : '#6328d9',
    purpleFill: isDark ? 'rgba(139, 92, 246, 0.2)' : 'rgba(99, 40, 217, 0.14)',
    cyan: isDark ? '#22d3ee' : '#0891b2',
    cyanFill: isDark ? 'rgba(34, 211, 238, 0.2)' : 'rgba(8, 145, 178, 0.16)',
    success: isDark ? '#34d399' : '#047857',
    danger: isDark ? '#f87171' : '#b91c1c',
    muted: isDark ? '#475569' : '#94a3b8',
  };
}

function registerChart(canvasId, config) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  if (activeCharts.has(canvasId)) {
    activeCharts.get(canvasId).destroy();
  }
  const instance = new Chart(canvas, config);
  activeCharts.set(canvasId, instance);
  return instance;
}

/**
 * Renders the student's score progression line chart on the Dashboard.
 */
export function renderScoreTrendChart(canvasId, attempts) {
  const c = getThemeColors();
  const ordered = [...attempts].reverse().slice(-8);
  const labels = ordered.map((a) =>
    a.quizTitle.length > 18 ? `${a.quizTitle.slice(0, 18)}…` : a.quizTitle
  );
  const data = ordered.map((a) => Number(a.percentage.toFixed(1)));

  return registerChart(canvasId, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Score (%)',
          data,
          borderColor: c.cyan,
          backgroundColor: c.cyanFill,
          fill: true,
          tension: 0.34,
          pointRadius: 5,
          pointHoverRadius: 7,
          pointBackgroundColor: c.purple,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 1.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Score: ${ctx.parsed.y}%`,
          },
        },
      },
      scales: {
        y: {
          min: 0,
          max: 100,
          ticks: { color: c.text, callback: (v) => `${v}%` },
          grid: { color: c.grid },
        },
        x: {
          ticks: { color: c.text, maxRotation: 0, autoSkip: true },
          grid: { display: false },
        },
      },
    },
  });
}

/**
 * Renders the category accuracy bar chart on the Dashboard.
 */
export function renderCategoryPerformanceChart(canvasId, attempts) {
  const c = getThemeColors();
  const grouped = new Map();
  attempts.forEach((a) => {
    const entry = grouped.get(a.category) || { sum: 0, count: 0 };
    entry.sum += a.percentage;
    entry.count += 1;
    grouped.set(a.category, entry);
  });

  const labels = Array.from(grouped.keys());
  const averages = labels.map((cat) => {
    const item = grouped.get(cat);
    return Number((item.sum / item.count).toFixed(1));
  });

  return registerChart(canvasId, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Average %',
          data: averages,
          backgroundColor: c.purple,
          borderRadius: 6,
          maxBarThickness: 32,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          min: 0,
          max: 100,
          ticks: { color: c.text, callback: (v) => `${v}%` },
          grid: { color: c.grid },
        },
        y: {
          ticks: { color: c.text },
          grid: { display: false },
        },
      },
    },
  });
}

/**
 * Renders the Result Screen answer breakdown doughnut chart.
 */
export function renderResultBreakdownChart(canvasId, attempt) {
  const c = getThemeColors();
  return registerChart(canvasId, {
    type: 'doughnut',
    data: {
      labels: ['Correct', 'Incorrect', 'Unattempted'],
      datasets: [
        {
          data: [attempt.correctCount, attempt.incorrectCount, attempt.unattemptedCount],
          backgroundColor: [c.success, c.danger, c.muted],
          borderWidth: 0,
          hoverOffset: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: c.text,
            boxWidth: 12,
            padding: 14,
            font: { size: 12 },
          },
        },
      },
    },
  });
}

/**
 * Renders the Admin Panel quiz analytics chart (average score & attempt count per quiz).
 */
export function renderAdminOverviewChart(canvasId, quizzes, attempts) {
  const c = getThemeColors();
  const stats = quizzes.map((quiz) => {
    const qAttempts = attempts.filter((a) => a.quizId === quiz.id);
    const avg =
      qAttempts.length > 0
        ? qAttempts.reduce((acc, item) => acc + item.percentage, 0) / qAttempts.length
        : 0;
    return {
      label: quiz.title.length > 20 ? `${quiz.title.slice(0, 20)}…` : quiz.title,
      avg: Number(avg.toFixed(1)),
      count: qAttempts.length,
    };
  });

  return registerChart(canvasId, {
    type: 'bar',
    data: {
      labels: stats.map((s) => s.label),
      datasets: [
        {
          label: 'Average Score (%)',
          data: stats.map((s) => s.avg),
          backgroundColor: c.cyan,
          borderRadius: 6,
          maxBarThickness: 28,
        },
        {
          label: 'Attempts (x10 scale)',
          data: stats.map((s) => Math.min(100, s.count * 10)),
          backgroundColor: c.purple,
          borderRadius: 6,
          maxBarThickness: 28,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { color: c.text, boxWidth: 12 },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (ctx.datasetIndex === 1) {
                return `Total Attempts: ${stats[ctx.dataIndex].count}`;
              }
              return `Average Score: ${ctx.parsed.y}%`;
            },
          },
        },
      },
      scales: {
        y: {
          min: 0,
          max: 100,
          ticks: { color: c.text },
          grid: { color: c.grid },
        },
        x: {
          ticks: { color: c.text, maxRotation: 24 },
          grid: { display: false },
        },
      },
    },
  });
}
