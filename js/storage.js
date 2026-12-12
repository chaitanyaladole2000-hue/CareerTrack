/* ==========================================================================
   storage.js — Persistence, export/import, schema versioning
   ========================================================================== */

const STORAGE_KEY = "careertrack.applications";
const SCHEMA_VERSION = 2;
const STORAGE_LIMIT_WARN_BYTES = 4 * 1024 * 1024; // 4MB warn

const Storage = (() => {

    /**
     * Load applications. Handles old (v1) array format and corrupt data.
     */
    function load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];

            let parsed;
            try {
                parsed = JSON.parse(raw);
            } catch (e) {
                console.error("Corrupt JSON, resetting.", e);
                // Attempt to back up the corrupt blob
                try {
                    localStorage.setItem(`${STORAGE_KEY}.corrupt.${Date.now()}`, raw);
                } catch {}
                return [];
            }

            // v1 = plain array
            if (Array.isArray(parsed)) {
                return parsed.map(migrateV1toV2);
            }

            // v2 = { version, data }
            if (parsed && Array.isArray(parsed.data)) {
                return parsed.data.map(migrateV1toV2);
            }

            return [];
        } catch (e) {
            console.error("Storage load failed:", e);
            return [];
        }
    }

    function migrateV1toV2(app) {
        return {
            id: String(app.id ?? uid()),
            company: app.company || "",
            role: app.role || "",
            status: app.status || "Applied",
            appliedDate: app.appliedDate || todayISO(),
            followUpDate: app.followUpDate || "",
            location: app.location || "",
            workMode: app.workMode || "",
            source: app.source || "",
            priority: app.priority || "Medium",
            jobUrl: app.jobUrl || "",
            notes: app.notes || "",
            archived: app.archived === true,
            statusHistory: app.statusHistory || [
                { status: app.status || "Applied", date: app.appliedDate || todayISO() }
            ],
            createdAt: app.createdAt || Date.now()
        };
    }

    /**
     * Save applications. Returns true/false.
     */
    function save(applications) {
        try {
            const payload = JSON.stringify({
                version: SCHEMA_VERSION,
                data: applications
            });

            if (payload.length > STORAGE_LIMIT_WARN_BYTES) {
                console.warn("Storage near limit:", payload.length);
            }

            localStorage.setItem(STORAGE_KEY, payload);
            return true;
        } catch (e) {
            console.error("Save failed:", e);
            const isQuota =
                e.name === "QuotaExceededError" ||
                e.code === 22 ||
                e.code === 1014;
            const msg = isQuota
                ? "Storage is full. Export your data and remove old applications."
                : "Could not save. Please try again.";
            alert(msg);
            return false;
        }
    }

    /**
     * Export as JSON file download.
     */
    function exportJSON(applications) {
        const payload = {
            version: SCHEMA_VERSION,
            exportedAt: new Date().toISOString(),
            data: applications
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json"
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `careertrack-${todayISO()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }

    /**
     * Export as CSV.
     */
    function exportCSV(applications) {
        const csv = toCSV(applications, [
            { label: "Company", accessor: (r) => r.company },
            { label: "Role", accessor: (r) => r.role },
            { label: "Status", accessor: (r) => r.status },
            { label: "Priority", accessor: (r) => r.priority },
            { label: "Location", accessor: (r) => r.location },
            { label: "Work Mode", accessor: (r) => r.workMode },
            { label: "Source", accessor: (r) => r.source },
            { label: "Applied", accessor: (r) => r.appliedDate },
            { label: "Follow-up", accessor: (r) => r.followUpDate },
            { label: "Job URL", accessor: (r) => r.jobUrl },
            { label: "Notes", accessor: (r) => r.notes }
        ]);
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `careertrack-${todayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    /**
     * Import from a File object. Returns parsed array or throws.
     */
    function importFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("Could not read file."));
            reader.onload = () => {
                try {
                    const parsed = JSON.parse(reader.result);
                    const data = Array.isArray(parsed)
                        ? parsed
                        : Array.isArray(parsed.data)
                        ? parsed.data
                        : null;
                    if (!data) throw new Error("Invalid file format.");
                    resolve(data.map(migrateV1toV2));
                } catch (e) {
                    reject(e);
                }
            };
            reader.readAsText(file);
        });
    }

    return { load, save, exportJSON, exportCSV, importFile };
})();