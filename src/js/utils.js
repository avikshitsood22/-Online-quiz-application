/**
 * utils.js
 * Reusable helper functions: HTML escaping, array shuffling, time formatting,
 * toast notifications, modal dialogs, and PDF scorecard generation.
 */

import { jsPDF } from 'jspdf';
import { icon } from './icons.js';

/**
 * Escapes untrusted strings before inserting into HTML templates.
 * @param {string | number} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Generates a compact unique identifier.
 * @param {string} [prefix='id']
 * @returns {string}
 */
export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Fisher-Yates unbiased shuffle returning a new array copy.
 * @template T
 * @param {T[]} list
 * @returns {T[]}
 */
export function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Formats seconds into MM:SS with zero padding.
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatTimer(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats elapsed duration cleanly (e.g. "4m 18s").
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatDurationVerbose(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Formats an ISO date string into a readable academic date.
 * @param {string} isoString
 * @returns {string}
 */
export function formatDate(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Displays a non-blocking toast notification.
 * @param {string} message
 * @param {'success'|'error'|'info'} [type='info']
 */
export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  const glyph =
    type === 'success'
      ? icon('checkCircle', 18)
      : type === 'error'
        ? icon('xCircle', 18)
        : icon('alert', 18);

  toast.innerHTML = `<span style="display:inline-flex;flex-shrink:0;">${glyph}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
    window.setTimeout(() => toast.remove(), 200);
  }, 3400);
}

/**
 * Opens an accessible confirmation or informational modal dialog.
 * @param {object} config
 * @param {string} config.title
 * @param {string} config.bodyHtml
 * @param {string} [config.confirmText='Confirm']
 * @param {string} [config.cancelText='Cancel']
 * @param {string} [config.confirmClass='btn-primary']
 * @param {() => void} [config.onConfirm]
 */
export function openModal({
  title,
  bodyHtml,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  confirmClass = 'btn-primary',
  onConfirm,
}) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">
        <h3 id="modal-title" style="font-size:1.25rem;">${escapeHtml(title)}</h3>
        <button type="button" class="icon-btn" id="modal-close-btn" aria-label="Close dialog">
          ${icon('close', 18)}
        </button>
      </div>
      <div style="color:var(--text-secondary);font-size:0.93rem;line-height:1.6;">
        ${bodyHtml}
      </div>
      <div class="modal-actions">
        ${cancelText ? `<button type="button" class="btn btn-secondary" id="modal-cancel-btn">${escapeHtml(cancelText)}</button>` : ''}
        <button type="button" class="btn ${confirmClass}" id="modal-confirm-btn">${escapeHtml(confirmText)}</button>
      </div>
    </div>
  `;

  root.classList.add('is-open');
  root.setAttribute('aria-hidden', 'false');

  const close = () => {
    root.classList.remove('is-open');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
    document.removeEventListener('keydown', onKeyDown);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
  };

  document.addEventListener('keydown', onKeyDown);
  root.addEventListener(
    'click',
    (e) => {
      if (e.target === root) close();
    },
    { once: true }
  );

  root.querySelector('#modal-close-btn')?.addEventListener('click', close);
  root.querySelector('#modal-cancel-btn')?.addEventListener('click', close);
  root.querySelector('#modal-confirm-btn')?.addEventListener('click', () => {
    close();
    if (typeof onConfirm === 'function') onConfirm();
  });
}

/**
 * Generates and downloads a formatted official Examination Scorecard PDF.
 * @param {object} attempt
 * @param {object|null} student
 */
export function downloadResultPDF(attempt, student) {
  try {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header Navy Band
    doc.setFillColor(15, 27, 76);
    doc.rect(0, 0, pageWidth, 92, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text('Meridian Exam — Official Scorecard', 40, 42);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(196, 214, 248);
    doc.text(`Issued ${formatDate(attempt.completedAt)}  |  Certificate Ref: ${attempt.id.toUpperCase()}`, 40, 64);

    // Candidate & Quiz Details
    let y = 128;
    doc.setTextColor(11, 20, 55);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(attempt.quizTitle, 40, y);

    y += 22;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Category: ${attempt.category}   |   Difficulty: ${attempt.difficulty}   |   Passing Threshold: ${attempt.passingPercentage}%`,
      40,
      y
    );

    y += 26;
    doc.setDrawColor(216, 224, 238);
    doc.line(40, y, pageWidth - 40, y);

    y += 24;
    doc.setTextColor(11, 20, 55);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Candidate Details', 40, y);

    y += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(`Student Name: ${student?.name || attempt.studentName}`, 40, y);
    doc.text(`Email: ${student?.email || attempt.studentEmail}`, 300, y);

    y += 26;
    // Result Summary Card
    doc.setFillColor(244, 247, 252);
    doc.roundedRect(40, y, pageWidth - 80, 114, 8, 8, 'F');

    const statusColor = attempt.passed ? [4, 120, 87] : [185, 28, 28];
    doc.setTextColor(...statusColor);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(`STATUS: ${attempt.passed ? 'PASSED' : 'FAILED'}  (${attempt.percentage.toFixed(1)}%)`, 58, y + 30);

    doc.setTextColor(11, 20, 55);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(`Marks Obtained: ${attempt.marksObtained} / ${attempt.totalMarks}`, 58, y + 58);
    doc.text(`Total Questions: ${attempt.totalQuestions}`, 300, y + 58);
    doc.text(`Correct: ${attempt.correctCount}   |   Incorrect: ${attempt.incorrectCount}   |   Unattempted: ${attempt.unattemptedCount}`, 58, y + 82);
    doc.text(`Time Taken: ${formatDurationVerbose(attempt.timeTakenSeconds)}`, 300, y + 82);

    // Question Breakdown
    y += 144;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(11, 20, 55);
    doc.text('Question-by-Question Review', 40, y);
    y += 18;

    (attempt.answers || []).forEach((item, index) => {
      if (y > 740) {
        doc.addPage();
        y = 50;
      }

      const outcome =
        item.selectedIndex === null
          ? 'Unattempted'
          : item.isCorrect
            ? 'Correct'
            : 'Incorrect';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(11, 20, 55);
      const qLines = doc.splitTextToSize(`Q${index + 1}. ${item.question}`, pageWidth - 80);
      doc.text(qLines, 40, y);
      y += qLines.length * 13 + 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      const yourAns =
        item.selectedIndex !== null ? item.options[item.selectedIndex] : 'No answer selected';
      const rightAns = item.options[item.correctIndex];
      doc.text(`Result: ${outcome}  |  Your Answer: ${yourAns}`, 50, y);
      y += 13;
      doc.setTextColor(4, 120, 87);
      doc.text(`Correct Answer: ${rightAns}`, 50, y);
      y += 18;
    });

    const safeName = attempt.quizTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    doc.save(`meridian-scorecard-${safeName}.pdf`);
    showToast('Scorecard PDF downloaded.', 'success');
  } catch (err) {
    console.error('PDF export failed:', err);
    showToast('Unable to generate PDF in this browser.', 'error');
  }
}
