/* ==========================================================================
   utils.js — Shared helpers
   ========================================================================== */

/**
 * Local-timezone YYYY-MM-DD (fixes UTC offset bug).
 */
function todayISO() {
    return new Date().toLocaleDateString("en-CA");
}

/**
 * Escape HTML to prevent XSS / broken markup.
 */
function escapeHTML(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Debounce a function.
 */
function debounce(fn, delay = 200) {
    let t;
    return function (...args) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), delay);
    };
}

/**
 * Unique ID (crypto when available).
 */
function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/**
 * Parse date string (YYYY-MM-DD) as local midnight.
 */
function parseDate(str) {
    if (!str) return null;
    const [y, m, d] = str.split("-").map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

/**
 * Difference in days between two YYYY-MM-DD strings (b - a).
 */
function daysBetween(a, b) {
    const da = parseDate(a);
    const db = parseDate(b);
    if (!da || !db) return null;
    return Math.round((db - da) / 86400000);
}

/**
 * Validate URL (allows empty).
 */
function isValidURL(str) {
    if (!str) return true;
    try {
        const u = new URL(str);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
}

/**
 * Normalize a company name for duplicate comparison.
 */
function normalizeCompany(name) {
    return String(name ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Format relative time, e.g. "in 3 days", "2 days ago", "today".
 */
function relativeDays(isoDate) {
    const today = todayISO();
    const diff = daysBetween(today, isoDate);
    if (diff === null) return "";
    if (diff === 0) return "today";
    if (diff === 1) return "tomorrow";
    if (diff === -1) return "yesterday";
    if (diff > 0) return `in ${diff} days`;
    return `${Math.abs(diff)} days ago`;
}

/**
 * CSV export of an array of objects.
 */
function toCSV(rows, columns) {
    const escape = (v) => {
        const s = String(v ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = columns.map((c) => escape(c.label)).join(",");
    const body = rows
        .map((r) => columns.map((c) => escape(c.accessor(r))).join(","))
        .join("\n");
    return `${header}\n${body}`;
}