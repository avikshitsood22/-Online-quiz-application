/**
 * storage.js
 * Centralized localStorage persistence layer for students, quizzes, categories,
 * attempts, theme preferences, and in-progress quiz sessions.
 */

import {
  DEFAULT_CATEGORIES,
  SAMPLE_ATTEMPTS,
  SAMPLE_QUIZZES,
  SAMPLE_STUDENTS,
} from './data.js';

const KEYS = {
  THEME: 'meridian_theme',
  CATEGORIES: 'meridian_categories',
  QUIZZES: 'meridian_quizzes',
  STUDENTS: 'meridian_students',
  CURRENT_USER_ID: 'meridian_current_user_id',
  ATTEMPTS: 'meridian_attempts',
  IN_PROGRESS: 'meridian_in_progress_exam',
};

function readJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error('localStorage write error:', err);
  }
}

/**
 * Seeds initial demo data on first launch without overwriting existing edits.
 */
export function initializeStorage() {
  if (!window.localStorage.getItem(KEYS.CATEGORIES)) {
    writeJSON(KEYS.CATEGORIES, DEFAULT_CATEGORIES);
  }
  if (!window.localStorage.getItem(KEYS.QUIZZES)) {
    writeJSON(KEYS.QUIZZES, SAMPLE_QUIZZES);
  }
  if (!window.localStorage.getItem(KEYS.STUDENTS)) {
    writeJSON(KEYS.STUDENTS, SAMPLE_STUDENTS);
  }
  if (!window.localStorage.getItem(KEYS.ATTEMPTS)) {
    writeJSON(KEYS.ATTEMPTS, SAMPLE_ATTEMPTS);
  }
  if (!window.localStorage.getItem(KEYS.CURRENT_USER_ID)) {
    // Sign in default demo student Clara Vance automatically so dashboard & analytics shine immediately
    window.localStorage.setItem(KEYS.CURRENT_USER_ID, SAMPLE_STUDENTS[0].id);
  }
}

/* ---- Theme ---- */
export function getTheme() {
  return window.localStorage.getItem(KEYS.THEME) || 'dark';
}

export function setTheme(theme) {
  window.localStorage.setItem(KEYS.THEME, theme);
  document.documentElement.setAttribute('data-theme', theme);
}

/* ---- Categories ---- */
export function getCategories() {
  return readJSON(KEYS.CATEGORIES, DEFAULT_CATEGORIES);
}

export function saveCategories(categories) {
  writeJSON(KEYS.CATEGORIES, categories);
}

/* ---- Quizzes ---- */
export function getQuizzes() {
  return readJSON(KEYS.QUIZZES, SAMPLE_QUIZZES);
}

export function saveQuizzes(quizzes) {
  writeJSON(KEYS.QUIZZES, quizzes);
}

export function getQuizById(quizId) {
  return getQuizzes().find((q) => q.id === quizId) || null;
}

export function upsertQuiz(quiz) {
  const list = getQuizzes();
  const idx = list.findIndex((item) => item.id === quiz.id);
  if (idx >= 0) {
    list[idx] = quiz;
  } else {
    list.unshift(quiz);
  }
  saveQuizzes(list);
}

export function deleteQuizById(quizId) {
  const list = getQuizzes().filter((q) => q.id !== quizId);
  saveQuizzes(list);
}

/* ---- Students & Auth ---- */
export function getStudents() {
  return readJSON(KEYS.STUDENTS, SAMPLE_STUDENTS);
}

export function saveStudents(students) {
  writeJSON(KEYS.STUDENTS, students);
}

export function getCurrentUser() {
  const id = window.localStorage.getItem(KEYS.CURRENT_USER_ID);
  if (!id) return null;
  return getStudents().find((s) => s.id === id) || null;
}

export function setCurrentUserId(studentId) {
  if (!studentId) {
    window.localStorage.removeItem(KEYS.CURRENT_USER_ID);
  } else {
    window.localStorage.setItem(KEYS.CURRENT_USER_ID, studentId);
  }
}

export function registerStudent({ name, email, password, department }) {
  const students = getStudents();
  const normalizedEmail = email.trim().toLowerCase();
  if (students.some((s) => s.email.toLowerCase() === normalizedEmail)) {
    return { error: 'An account with this email already exists.' };
  }
  const nextNumber = String(600 + students.length + 1).padStart(4, '0');
  const newStudent = {
    id: `stu_${Date.now().toString(36)}`,
    name: name.trim(),
    email: normalizedEmail,
    password,
    studentId: `MRD-2026-${nextNumber}`,
    department: department?.trim() || 'General Studies',
    bio: 'Registered candidate on the Meridian Exam portal.',
    avatar: '',
    joinedAt: new Date().toISOString(),
  };
  students.push(newStudent);
  saveStudents(students);
  setCurrentUserId(newStudent.id);
  return { student: newStudent };
}

export function loginStudent(email, password) {
  const normalized = email.trim().toLowerCase();
  const found = getStudents().find(
    (s) => s.email.toLowerCase() === normalized && s.password === password
  );
  if (!found) {
    return { error: 'Invalid email or password. Try the Demo Student button below.' };
  }
  setCurrentUserId(found.id);
  return { student: found };
}

export function updateStudentProfile(studentId, updates) {
  const students = getStudents();
  const idx = students.findIndex((s) => s.id === studentId);
  if (idx < 0) return null;
  students[idx] = { ...students[idx], ...updates };
  saveStudents(students);

  // Sync updated name/email into historical attempts for display consistency
  const attempts = getAttempts().map((a) =>
    a.studentId === studentId
      ? {
          ...a,
          studentName: students[idx].name,
          studentEmail: students[idx].email,
        }
      : a
  );
  saveAttempts(attempts);
  return students[idx];
}

/* ---- Attempts / Results ---- */
export function getAttempts() {
  return readJSON(KEYS.ATTEMPTS, SAMPLE_ATTEMPTS);
}

export function saveAttempts(attempts) {
  writeJSON(KEYS.ATTEMPTS, attempts);
}

export function addAttempt(attempt) {
  const attempts = getAttempts();
  attempts.unshift(attempt);
  saveAttempts(attempts);
}

export function getAttemptsForStudent(studentId) {
  if (!studentId) return [];
  return getAttempts()
    .filter((a) => a.studentId === studentId)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
}

export function getAttemptById(attemptId) {
  return getAttempts().find((a) => a.id === attemptId) || null;
}

/* ---- In-Progress Quiz Session Persistence ---- */
export function saveQuizProgress(sessionState) {
  writeJSON(KEYS.IN_PROGRESS, sessionState);
}

export function loadQuizProgress() {
  return readJSON(KEYS.IN_PROGRESS, null);
}

export function clearQuizProgress() {
  window.localStorage.removeItem(KEYS.IN_PROGRESS);
}
