# CareerTrack

A lightweight, offline-first job application tracker built with vanilla HTML, CSS, and JavaScript.

## Features

- Track applications with status, priority, location, source, and follow-up dates
- Search, filter, and sort (by date, company, priority, follow-up)
- Pagination for large lists
- Follow-up reminders (due today / upcoming / overdue)
- Bulk actions: archive, delete with undo
- Dashboard stats: totals, response rate, average days to response
- Status breakdown chart
- Export/import as JSON, export as CSV
- Dark mode with system preference detection
- Fully offline via service worker + PWA manifest
- All data stored locally in `localStorage` — no accounts, no servers, no tracking

## Run locally

Open `applications.html` directly in a browser, or serve it:

```bash
# Python 3
python -m http.server 8000

# Node
npx serve .