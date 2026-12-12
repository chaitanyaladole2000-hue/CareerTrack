/* ==========================================================================
   app.js — Main controller
   ========================================================================== */

(function () {
    "use strict";

    // ---------- State ----------
    let applications = Storage.load();
    let currentPage = 1;
    let selectedIds = new Set();
    let pendingDelete = null; // for undo
    let editDirty = false;

    // ---------- Elements ----------
    const el = {
        form: document.getElementById("applicationForm"),
        list: document.getElementById("applicationList"),
        searchInput: document.getElementById("searchInput"),
        filterStatus: document.getElementById("filterStatus"),
        filterPriority: document.getElementById("filterPriority"),
        sortBy: document.getElementById("sortBy"),
        showArchived: document.getElementById("showArchived"),
        clearFilters: document.getElementById("clearFilters"),
        resultCount: document.getElementById("resultCount"),
        pagination: document.getElementById("pagination"),
        prevPage: document.getElementById("prevPage"),
        nextPage: document.getElementById("nextPage"),
        pageInfo: document.getElementById("pageInfo"),
        bulkBar: document.getElementById("bulkBar"),
        selectedCount: document.getElementById("selectedCount"),
        exportBtn: document.getElementById("exportBtn"),
        importBtn: document.getElementById("importBtn"),
        importFile: document.getElementById("importFile"),
        themeToggle: document.getElementById("themeToggle"),
        editDialog: document.getElementById("editDialog"),
        editForm: document.getElementById("editForm"),
        cancelEditBtn: document.getElementById("cancelEditBtn"),
        followUpDate: document.getElementById("followUpDate"),
        appliedDate: document.getElementById("appliedDate")
    };

    // ---------- Init ----------
    function init() {
        // Restore filter state from sessionStorage
        restoreFilterState();

        // Set date defaults
        const today = todayISO();
        el.appliedDate.value = today;
        el.appliedDate.max = today;
        el.followUpDate.min = today;

        initTheme();
        bindEvents();
        render();
    }

    // ---------- Filter state persistence ----------
    function saveFilterState() {
        try {
            sessionStorage.setItem("careertrack.filters", JSON.stringify({
                search: el.searchInput.value,
                status: el.filterStatus.value,
                priority: el.filterPriority.value,
                sort: el.sortBy.value,
                archived: el.showArchived.checked
            }));
        } catch {}
    }

    function restoreFilterState() {
        try {
            const raw = sessionStorage.getItem("careertrack.filters");
            if (!raw) return;
            const f = JSON.parse(raw);
            if (f.search != null) el.searchInput.value = f.search;
            if (f.status) el.filterStatus.value = f.status;
            if (f.priority) el.filterPriority.value = f.priority;
            if (f.sort) el.sortBy.value = f.sort;
            if (f.archived != null) el.showArchived.checked = f.archived;
        } catch {}
    }

    // ---------- Filtering / sorting ----------
    function getFiltered() {
        const search = el.searchInput.value.toLowerCase().trim();
        const status = el.filterStatus.value;
        const priority = el.filterPriority.value;
        const showArchived = el.showArchived.checked;

        let result = applications.filter((app) => {
            if (!showArchived && app.archived) return false;
            if (status !== "All" && app.status !== status) return false;
            if (priority !== "All" && app.priority !== priority) return false;
            if (search) {
                const hay = `${app.company} ${app.role} ${app.notes} ${app.location}`.toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });

        // Sort
        const sort = el.sortBy.value;
        const priorityRank = { High: 0, Medium: 1, Low: 2 };
        result.sort((a, b) => {
            switch (sort) {
                case "oldest":
                    return (a.createdAt || 0) - (b.createdAt || 0);
                case "company":
                    return a.company.localeCompare(b.company);
                case "followUp": {
                    if (!a.followUpDate && !b.followUpDate) return 0;
                    if (!a.followUpDate) return 1;
                    if (!b.followUpDate) return -1;
                    return a.followUpDate.localeCompare(b.followUpDate);
                }
                case "priority":
                    return (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
                case "recent":
                default:
                    return (b.createdAt || 0) - (a.createdAt || 0);
            }
        });

        return result;
    }

    // ---------- Render ----------
    function render() {
        const filtered = getFiltered();
        const { page, totalPages } = UI.renderList(el.list, filtered, currentPage);
        currentPage = page;

        el.resultCount.textContent = filtered.length
            ? `${filtered.length} of ${applications.length}`
            : "";

        // Pagination
        if (totalPages > 1) {
            el.pagination.hidden = false;
            el.pageInfo.textContent = `Page ${page} of ${totalPages}`;
            el.prevPage.disabled = page <= 1;
            el.nextPage.disabled = page >= totalPages;
        } else {
            el.pagination.hidden = true;
        }

        UI.renderReminders(document.getElementById("reminderList"), applications, todayISO());
        UI.renderStats(applications);

        // Restore checkboxes
        document.querySelectorAll(".card-select").forEach((cb) => {
            cb.checked = selectedIds.has(cb.dataset.id);
        });

        updateBulkBar();
    }

    // ---------- Form handling ----------
    function clearFormErrors() {
        document.querySelectorAll(".field-error").forEach((e) => (e.textContent = ""));
    }

    function setFieldError(name, message) {
        const el = document.querySelector(`.field-error[data-for="${name}"]`);
        if (el) el.textContent = message;
    }

    function validateForm(data, { skipDuplicateCheck = false } = {}) {
        clearFormErrors();
        let ok = true;

        if (!data.company) {
            setFieldError("company", "Company is required.");
            ok = false;
        }
        if (!data.role) {
            setFieldError("role", "Role is required.");
            ok = false;
        }
        if (data.jobUrl && !isValidURL(data.jobUrl)) {
            setFieldError("jobUrl", "Enter a valid http(s) URL.");
            ok = false;
        }
        if (data.followUpDate && data.appliedDate && data.followUpDate < data.appliedDate) {
            setFieldError("followUpDate", "Follow-up can't be before applied date.");
            ok = false;
        }

        if (!skipDuplicateCheck) {
            const dup = applications.find((a) =>
                !a.archived &&
                normalizeCompany(a.company) === normalizeCompany(data.company) &&
                a.role.trim().toLowerCase() === data.role.trim().toLowerCase()
            );
            if (dup && !confirm(`An application for "${data.role}" at "${data.company}" already exists. Add anyway?`)) {
                ok = false;
            }
        }

        return ok;
    }

    function readForm() {
        return {
            company: document.getElementById("company").value.trim(),
            role: document.getElementById("role").value.trim(),
            status: document.getElementById("status").value,
            location: document.getElementById("location").value.trim(),
            workMode: document.getElementById("workMode").value,
            source: document.getElementById("source").value,
            appliedDate: document.getElementById("appliedDate").value || todayISO(),
            followUpDate: document.getElementById("followUpDate").value,
            priority: document.getElementById("priority").value,
            jobUrl: document.getElementById("jobUrl").value.trim(),
            notes: document.getElementById("notes").value.trim()
        };
    }

    function handleAdd(e) {
        e.preventDefault();
        const data = readForm();

        if (!validateForm(data)) return;

        const app = {
            id: uid(),
            ...data,
            archived: false,
            statusHistory: [{ status: data.status, date: todayISO() }],
            createdAt: Date.now()
        };

        applications.push(app);
        if (!Storage.save(applications)) return;

        el.form.reset();
        el.appliedDate.value = todayISO();
        el.followUpDate.min = todayISO();

        currentPage = 1;
        render();
        UI.toast(`Added "${data.role}" at "${data.company}".`);
    }

    // ---------- Edit ----------
    function openEdit(id) {
        const app = applications.find((a) => a.id === id);
        if (!app) return;

        document.getElementById("editId").value = app.id;
        document.getElementById("editCompany").value = app.company;
        document.getElementById("editRole").value = app.role;
        document.getElementById("editStatus").value = app.status;
        document.getElementById("editFollowUpDate").value = app.followUpDate || "";
        document.getElementById("editNotes").value = app.notes || "";

        editDirty = false;
        el.editDialog.showModal();
        document.getElementById("editCompany").focus();
    }

    function handleEditSubmit(e) {
        e.preventDefault();
        const id = document.getElementById("editId").value;
        const app = applications.find((a) => a.id === id);
        if (!app) return;

        const newCompany = document.getElementById("editCompany").value.trim();
        const newRole = document.getElementById("editRole").value.trim();
        const newStatus = document.getElementById("editStatus").value;
        const newFollowUp = document.getElementById("editFollowUpDate").value;
        const newNotes = document.getElementById("editNotes").value.trim();

        if (!newCompany || !newRole) {
            alert("Company and Role are required.");
            return;
        }

        if (newStatus !== app.status) {
            app.statusHistory = app.statusHistory || [];
            app.statusHistory.push({ status: newStatus, date: todayISO() });
        }

        app.company = newCompany;
        app.role = newRole;
        app.status = newStatus;
        app.followUpDate = newFollowUp;
        app.notes = newNotes;

        if (!Storage.save(applications)) return;

        el.editDialog.close();
        editDirty = false;
        render();
        UI.toast("Application updated.");
    }

    // ---------- Delete / Undo ----------
    function handleDelete(id) {
        const app = applications.find((a) => a.id === id);
        if (!app) return;

        if (!confirm(`Delete "${app.role}" at "${app.company}"?`)) return;

        const index = applications.findIndex((a) => a.id === id);
        const removed = applications[index];
        applications.splice(index, 1);
        Storage.save(applications);
        render();

        UI.toast(`Deleted "${removed.role}" at "${removed.company}".`, {
            actionLabel: "Undo",
            onAction: () => {
                applications.splice(index, 0, removed);
                Storage.save(applications);
                render();
                UI.toast("Restored.");
            }
        });
    }

    // ---------- Archive ----------
    function handleArchive(id) {
        const app = applications.find((a) => a.id === id);
        if (!app) return;
        app.archived = !app.archived;
        Storage.save(applications);
        render();
        UI.toast(app.archived ? "Archived." : "Unarchived.");
    }

    // ---------- Bulk ----------
    function updateBulkBar() {
        // Remove selections for items no longer present
        const presentIds = new Set(applications.map((a) => a.id));
        for (const id of [...selectedIds]) {
            if (!presentIds.has(id)) selectedIds.delete(id);
        }

        el.bulkBar.hidden = selectedIds.size === 0;
        el.selectedCount.textContent = selectedIds.size;
    }

    function handleBulk(action) {
        if (action === "clear") {
            selectedIds.clear();
            render();
            return;
        }
        if (selectedIds.size === 0) return;

        if (action === "archive") {
            applications.forEach((a) => {
                if (selectedIds.has(a.id)) a.archived = true;
            });
            Storage.save(applications);
            selectedIds.clear();
            render();
            UI.toast("Archived selected.");
            return;
        }

        if (action === "delete") {
            if (!confirm(`Delete ${selectedIds.size} application(s)?`)) return;
            const removed = applications.filter((a) => selectedIds.has(a.id));
            applications = applications.filter((a) => !selectedIds.has(a.id));
            Storage.save(applications);
            selectedIds.clear();
            render();
            UI.toast(`Deleted ${removed.length} application(s).`, {
                actionLabel: "Undo",
                onAction: () => {
                    applications = applications.concat(removed);
                    Storage.save(applications);
                    render();
                }
            });
        }
    }

    // ---------- Event wiring ----------
    function bindEvents() {
        // Add
        el.form.addEventListener("submit", handleAdd);

        // Filter / search (debounced)
        el.searchInput.addEventListener("input", debounce(() => {
            currentPage = 1;
            saveFilterState();
            render();
        }, 200));

        [el.filterStatus, el.filterPriority, el.sortBy, el.showArchived].forEach((e) => {
            e.addEventListener("change", () => {
                currentPage = 1;
                saveFilterState();
                render();
            });
        });

        el.clearFilters.addEventListener("click", () => {
            el.searchInput.value = "";
            el.filterStatus.value = "All";
            el.filterPriority.value = "All";
            el.sortBy.value = "recent";
            el.showArchived.checked = false;
            currentPage = 1;
            saveFilterState();
            render();
        });

        // Pagination
        el.prevPage.addEventListener("click", () => {
            currentPage = Math.max(1, currentPage - 1);
            render();
        });
        el.nextPage.addEventListener("click", () => {
            currentPage += 1;
            render();
        });

        // Card actions (delegated)
        el.list.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-action]");
            if (btn) {
                const id = btn.dataset.id;
                const action = btn.dataset.action;
                if (action === "edit") openEdit(id);
                if (action === "delete") handleDelete(id);
                if (action === "archive") handleArchive(id);
                return;
            }

            const checkbox = e.target.closest(".card-select");
            if (checkbox) {
                if (checkbox.checked) selectedIds.add(checkbox.dataset.id);
                else selectedIds.delete(checkbox.dataset.id);
                updateBulkBar();
            }
        });

        // Bulk
        el.bulkBar.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-bulk]");
            if (btn) handleBulk(btn.dataset.bulk);
        });

        // Edit dialog
        el.editForm.addEventListener("submit", handleEditSubmit);
        el.cancelEditBtn.addEventListener("click", () => {
            el.editDialog.close();
            editDirty = false;
        });
        el.editForm.addEventListener("input", () => (editDirty = true));

        // Escape to close dialog handled natively; focus returns automatically

        // Export / import
        el.exportBtn.addEventListener("click", () => {
            if (applications.length === 0) {
                alert("No data to export.");
                return;
            }
            // Shift-click for CSV
            if (window.event && window.event.shiftKey) {
                Storage.exportCSV(applications);
            } else {
                Storage.exportJSON(applications);
            }
            UI.toast("Exported. (Shift+click for CSV)");
        });

        el.importBtn.addEventListener("click", () => el.importFile.click());
        el.importFile.addEventListener("change", async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
                const imported = await Storage.importFile(file);
                if (!confirm(`Import ${imported.length} application(s)? They'll be merged with existing data.`)) return;
                // Merge — skip exact id collisions
                const existingIds = new Set(applications.map((a) => a.id));
                imported.forEach((a) => {
                    if (existingIds.has(a.id)) a.id = uid();
                    applications.push(a);
                });
                Storage.save(applications);
                render();
                UI.toast(`Imported ${imported.length} application(s).`);
            } catch (err) {
                alert("Import failed: " + err.message);
            } finally {
                el.importFile.value = "";
            }
        });

        // Theme
        el.themeToggle.addEventListener("click", toggleTheme);

        // Unload guard
        window.addEventListener("beforeunload", (e) => {
            if (editDirty && el.editDialog.open) {
                e.preventDefault();
                e.returnValue = "";
            }
        });
    }

    // ---------- Theme ----------
    function initTheme() {
        const saved = localStorage.getItem("careertrack.theme");
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        const theme = saved || (prefersDark ? "dark" : "light");
        document.documentElement.dataset.theme = theme;
        el.themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
    }

    function toggleTheme() {
        const current = document.documentElement.dataset.theme;
        const next = current === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        localStorage.setItem("careertrack.theme", next);
        el.themeToggle.textContent = next === "dark" ? "☀️" : "🌙";
    }

    // ---------- Go ----------
    init();

    // Optional: offline support
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
}
})();
