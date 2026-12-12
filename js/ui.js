/* ==========================================================================
   ui.js — Rendering helpers
   ========================================================================== */

const UI = (() => {

    const PAGE_SIZE = 10;

    function statusClass(status) {
        return status.toLowerCase().replaceAll(" ", "-");
    }

    function statusBadge(status) {
        return `<span class="status-badge ${statusClass(status)}" aria-label="Status: ${escapeHTML(status)}">${escapeHTML(status)}</span>`;
    }

    function priorityBadge(priority) {
        const p = (priority || "Medium").toLowerCase();
        return `<span class="priority-badge priority-${p}" aria-label="Priority: ${escapeHTML(priority)}">${escapeHTML(priority)}</span>`;
    }

    /**
     * Render a single application card.
     */
    function renderCard(app) {
        const followUpText = app.followUpDate
            ? `${escapeHTML(app.followUpDate)} <span class="relative">(${relativeDays(app.followUpDate)})</span>`
            : "Not scheduled";

        const meta = [
            app.location && `<span class="meta-item">📍 ${escapeHTML(app.location)}</span>`,
            app.workMode && `<span class="meta-item">🏢 ${escapeHTML(app.workMode)}</span>`,
            app.source && `<span class="meta-item">📥 ${escapeHTML(app.source)}</span>`
        ].filter(Boolean).join("");

        const urlLink = app.jobUrl && isValidURL(app.jobUrl)
            ? `<a class="job-link" href="${escapeHTML(app.jobUrl)}" target="_blank" rel="noopener noreferrer">View posting ↗</a>`
            : "";

        const notes = app.notes
            ? `<details class="notes-details"><summary>Notes</summary><p>${escapeHTML(app.notes)}</p></details>`
            : "";

        const archivedBadge = app.archived
            ? `<span class="archived-badge">Archived</span>`
            : "";

        return `
            <li class="application-card ${app.archived ? "is-archived" : ""}" data-id="${escapeHTML(app.id)}">
                <div class="card-header">
                    <label class="select-wrap">
                        <input type="checkbox" class="card-select" data-id="${escapeHTML(app.id)}" aria-label="Select application">
                    </label>
                    <div class="card-title">
                        <h3>${escapeHTML(app.company)} ${archivedBadge}</h3>
                        <p class="role">${escapeHTML(app.role)}</p>
                    </div>
                    <div class="card-badges">
                        ${statusBadge(app.status)}
                        ${priorityBadge(app.priority)}
                    </div>
                </div>

                <div class="card-meta">
                    <span class="meta-item">📅 Applied: ${escapeHTML(app.appliedDate || "—")}</span>
                    <span class="meta-item">🔔 Follow-up: ${followUpText}</span>
                    ${meta}
                </div>

                ${urlLink}
                ${notes}

                <div class="card-actions">
                    <button class="btn btn-primary btn-small" data-action="edit" data-id="${escapeHTML(app.id)}">Edit</button>
                    <button class="btn btn-secondary btn-small" data-action="archive" data-id="${escapeHTML(app.id)}">${app.archived ? "Unarchive" : "Archive"}</button>
                    <button class="btn btn-danger btn-small" data-action="delete" data-id="${escapeHTML(app.id)}">Delete</button>
                </div>
            </li>
        `;
    }

    /**
     * Render list with pagination.
     */
    function renderList(container, apps, page) {
        container.innerHTML = "";

        if (apps.length === 0) {
            container.innerHTML = `
                <li class="empty-state">
                    <p>No applications match your filters.</p>
                    <p class="empty-hint">Try clearing filters or adding a new application above.</p>
                </li>
            `;
            return { page: 1, totalPages: 1 };
        }

        const totalPages = Math.max(1, Math.ceil(apps.length / PAGE_SIZE));
        const safePage = Math.min(Math.max(1, page), totalPages);
        const start = (safePage - 1) * PAGE_SIZE;
        const slice = apps.slice(start, start + PAGE_SIZE);

        container.innerHTML = slice.map(renderCard).join("");
        return { page: safePage, totalPages };
    }

    /**
     * Render reminders.
     */
    function renderReminders(container, apps, today) {
        const active = apps.filter((a) => a.followUpDate && !a.archived);

        const dueToday = active.filter((a) => a.followUpDate === today);
        const overdue = active.filter((a) => a.followUpDate < today);
        const upcoming = active.filter((a) => a.followUpDate > today);

        document.getElementById("dueTodayCount").textContent = dueToday.length;
        document.getElementById("overdueCount").textContent = overdue.length;
        document.getElementById("upcomingCount").textContent = upcoming.length;

        const ordered = [...overdue, ...dueToday, ...upcoming].slice(0, 10);

        if (ordered.length === 0) {
            container.innerHTML = `<p class="empty-state">No follow-up reminders. Add follow-up dates to your applications.</p>`;
            return;
        }

        container.innerHTML = ordered.map((app) => {
            const isOverdue = app.followUpDate < today;
            const isToday = app.followUpDate === today;
            const cls = isOverdue ? "overdue" : isToday ? "today" : "upcoming";
            const label = isOverdue ? "Overdue" : isToday ? "Due Today" : "Upcoming";
            return `
                <div class="reminder-item reminder-${cls}">
                    <div>
                        <strong>${escapeHTML(app.company)}</strong>
                        <span class="role"> — ${escapeHTML(app.role)}</span>
                    </div>
                    <div class="reminder-meta">
                        <span>${escapeHTML(app.followUpDate)}</span>
                        <span class="reminder-tag">${label}</span>
                    </div>
                </div>
            `;
        }).join("");
    }

    /**
     * Render stats + chart.
     */
    function renderStats(apps) {
        const active = apps.filter((a) => !a.archived);
        const total = active.length;
        const interviews = active.filter((a) => a.status === "Interview Scheduled").length;
        const selected = active.filter((a) => a.status === "Selected").length;
        const rejected = active.filter((a) => a.status === "Rejected").length;

        document.getElementById("totalCount").textContent = total;
        document.getElementById("interviewCount").textContent = interviews;
        document.getElementById("selectedCount").textContent = selected;
        document.getElementById("rejectedCount").textContent = rejected;

        // Response rate: anything that moved past "Applied"
        const responded = active.filter((a) => a.status !== "Applied" && a.status !== "Under Review").length;
        const rate = total ? Math.round((responded / total) * 100) : 0;
        document.getElementById("responseRate").textContent = `${rate}%`;

        // Avg days to response using statusHistory
        const withResponse = active.filter((a) => {
            const h = a.statusHistory || [];
            return h.length >= 2;
        });
        let avg = "—";
        if (withResponse.length > 0) {
            const diffs = withResponse.map((a) => {
                const first = a.statusHistory[0];
                const second = a.statusHistory[1];
                return daysBetween(first.date, second.date);
            }).filter((d) => d !== null && d >= 0);
            if (diffs.length) {
                avg = Math.round(diffs.reduce((s, d) => s + d, 0) / diffs.length);
            }
        }
        document.getElementById("avgResponseDays").textContent = avg;

        // Chart
        renderChart(active);
    }

    function renderChart(apps) {
        const statuses = ["Applied", "Under Review", "Interview Scheduled", "Selected", "Rejected"];
        const counts = statuses.map((s) => apps.filter((a) => a.status === s).length);
        const max = Math.max(1, ...counts);

        const chart = document.getElementById("statusChart");
        chart.innerHTML = statuses.map((s, i) => {
            const pct = Math.round((counts[i] / max) * 100);
            return `
                <div class="chart-row">
                    <span class="chart-label">${s}</span>
                    <div class="chart-bar-track">
                        <div class="chart-bar chart-${statusClass(s)}" style="width:${pct}%"></div>
                    </div>
                    <span class="chart-value">${counts[i]}</span>
                </div>
            `;
        }).join("");
    }

    /**
     * Toast.
     */
    function toast(message, { actionLabel, onAction, timeout = 5000 } = {}) {
        const container = document.getElementById("toastContainer");
        const el = document.createElement("div");
        el.className = "toast";
        el.innerHTML = `
            <span>${escapeHTML(message)}</span>
            ${actionLabel ? `<button class="toast-action">${escapeHTML(actionLabel)}</button>` : ""}
        `;

        const remove = () => {
            el.classList.add("toast-out");
            setTimeout(() => el.remove(), 200);
        };

        if (actionLabel && onAction) {
            el.querySelector(".toast-action").addEventListener("click", () => {
                onAction();
                remove();
            });
        }

        container.appendChild(el);
        setTimeout(remove, timeout);
    }

    return {
        renderList,
        renderReminders,
        renderStats,
        toast,
        PAGE_SIZE
    };
})();