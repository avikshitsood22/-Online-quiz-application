/**
 * app.js
 * Main Vanilla JavaScript entry point and client-side router for Meridian Exam.
 * Coordinates top navigation, responsive mobile drawer, Dark/Light theme toggle,
 * view lifecycle cleanup, and footer actions.
 */

import { destroyAllCharts } from './charts.js';
import { icon } from './icons.js';
import { getCurrentUser, getTheme, initializeStorage, setTheme } from './storage.js';
import { escapeHtml, showToast } from './utils.js';
import { renderAdminView } from './views/admin.js';
import { renderAuthView, renderProfileView } from './views/auth.js';
import { renderCatalogView } from './views/catalog.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderExamView } from './views/exam.js';
import { renderInstructionsView } from './views/instructions.js';
import { renderLandingView } from './views/landing.js';
import { renderLeaderboardView } from './views/leaderboard.js';
import { renderResultView } from './views/result.js';

const NAV_ITEMS = [
  { id: 'landing', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'admin', label: 'Admin' },
];

const state = {
  currentView: 'landing',
  currentParams: {},
  mobileMenuOpen: false,
  cleanupCurrentView: null,
};

/**
 * Renders the 3-zone Top Navigation Bar and responsive Mobile Drawer.
 */
function renderHeader() {
  const header = document.getElementById('site-header');
  const drawer = document.getElementById('mobile-drawer');
  if (!header || !drawer) return;

  const user = getCurrentUser();
  const theme = getTheme();
  const activeNav =
    state.currentView === 'instructions' || state.currentView === 'exam'
      ? 'quizzes'
      : state.currentView;

  const accountLabel = user ? user.name.split(' ')[0] : 'Sign In';

  header.innerHTML = `
    <div class="container header-inner">
      <!-- Zone 1: Single-line Brand Wordmark -->
      <a href="#home" class="brand-link" id="brand-home-link">
        <span class="brand-mark">${icon('logo', 17)}</span>
        <span>Meridian Exam</span>
      </a>

      <!-- Zone 2: 5 Clean Single-Line Navigation Links -->
      <nav class="primary-nav" aria-label="Primary navigation">
        ${NAV_ITEMS.map(
          (item) => `
            <button
              type="button"
              class="nav-link ${activeNav === item.id ? 'is-active' : ''}"
              data-nav-target="${item.id}"
            >
              ${item.label}
            </button>
          `
        ).join('')}
      </nav>

      <!-- Zone 3: Theme Toggle & Account Primary Action -->
      <div class="header-actions">
        <button
          type="button"
          class="icon-btn"
          id="theme-toggle-btn"
          aria-label="Toggle ${theme === 'dark' ? 'light' : 'dark'} theme"
          title="Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode"
        >
          ${icon(theme === 'dark' ? 'sun' : 'moon', 18)}
        </button>

        <button
          type="button"
          class="btn ${user ? 'btn-secondary' : 'btn-primary'} btn-sm"
          id="header-account-btn"
        >
          ${icon('user', 15)}
          <span>${escapeHtml(accountLabel)}</span>
        </button>

        <button
          type="button"
          class="icon-btn mobile-menu-toggle"
          id="mobile-menu-btn"
          aria-label="Toggle menu"
          aria-expanded="${state.mobileMenuOpen ? 'true' : 'false'}"
        >
          ${icon(state.mobileMenuOpen ? 'close' : 'menu', 20)}
        </button>
      </div>
    </div>
  `;

  drawer.classList.toggle('is-open', state.mobileMenuOpen);
  drawer.setAttribute('aria-hidden', state.mobileMenuOpen ? 'false' : 'true');
  drawer.innerHTML = `
    ${NAV_ITEMS.map(
      (item) => `
        <button
          type="button"
          class="mobile-nav-item ${activeNav === item.id ? 'is-active' : ''}"
          data-mobile-nav="${item.id}"
        >
          <span>${item.label}</span>
          ${icon('arrowRight', 16)}
        </button>
      `
    ).join('')}
    <button
      type="button"
      class="mobile-nav-item"
      data-mobile-nav="${user ? 'profile' : 'auth'}"
    >
      <span>${user ? `Profile (${escapeHtml(user.name)})` : 'Student Sign In'}</span>
      ${icon('user', 16)}
    </button>
  `;

  header.querySelector('#brand-home-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    app.navigate('landing');
  });

  header.querySelectorAll('[data-nav-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.navigate(btn.getAttribute('data-nav-target'));
    });
  });

  drawer.querySelectorAll('[data-mobile-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mobileMenuOpen = false;
      app.navigate(btn.getAttribute('data-mobile-nav'));
    });
  });

  header.querySelector('#header-account-btn')?.addEventListener('click', () => {
    app.navigate(user ? 'profile' : 'auth');
  });

  header.querySelector('#mobile-menu-btn')?.addEventListener('click', () => {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    renderHeader();
  });

  header.querySelector('#theme-toggle-btn')?.addEventListener('click', () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next);
    renderHeader();
    showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode.`, 'info');

    // Re-render views containing Chart.js graphs so canvas text/grid colors update immediately
    if (['dashboard', 'result', 'admin'].includes(state.currentView)) {
      app.navigate(state.currentView, state.currentParams, { preserveScroll: true });
    }
  });
}

/**
 * Renders the quiet academic footer.
 */
function renderFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) return;

  footer.innerHTML = `
    <div class="container footer-inner">
      <span>&copy; ${new Date().getFullYear()} Meridian Exam Portal &middot; Online Examination Platform</span>
      <div class="footer-links">
        <button type="button" data-footer-nav="quizzes">Quiz Catalog</button>
        <button type="button" data-footer-nav="dashboard">Dashboard</button>
        <button type="button" data-footer-nav="leaderboard">Leaderboard</button>
        <button type="button" data-footer-nav="admin">Admin Panel</button>
      </div>
    </div>
  `;

  footer.querySelectorAll('[data-footer-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.navigate(btn.getAttribute('data-footer-nav'));
    });
  });
}

/**
 * Public application router & controller passed to every view.
 */
export const app = {
  refreshChrome() {
    renderHeader();
    renderFooter();
  },

  navigate(viewName, params = {}, options = {}) {
    // Cleanup previous view listeners / exam countdown timer / Chart.js instances
    if (typeof state.cleanupCurrentView === 'function') {
      state.cleanupCurrentView();
      state.cleanupCurrentView = null;
    }
    destroyAllCharts();

    state.currentView = viewName;
    state.currentParams = params;
    state.mobileMenuOpen = false;

    renderHeader();

    const main = document.getElementById('app-main');
    if (!main) return;

    switch (viewName) {
      case 'landing':
        renderLandingView(main, app);
        break;
      case 'dashboard':
        renderDashboardView(main, app);
        break;
      case 'quizzes':
        renderCatalogView(main, app, params);
        break;
      case 'instructions':
        renderInstructionsView(main, app, params);
        break;
      case 'exam':
        state.cleanupCurrentView = renderExamView(main, app, params);
        break;
      case 'result':
        renderResultView(main, app, params);
        break;
      case 'leaderboard':
        renderLeaderboardView(main, app);
        break;
      case 'auth':
        renderAuthView(main, app);
        break;
      case 'profile':
        renderProfileView(main, app);
        break;
      case 'admin':
        renderAdminView(main, app);
        break;
      default:
        renderLandingView(main, app);
        break;
    }

    if (!options.preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  },
};

/**
 * Bootstraps the application on DOM ready.
 */
function bootstrap() {
  initializeStorage();
  setTheme(getTheme());
  renderFooter();
  app.navigate('landing');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
