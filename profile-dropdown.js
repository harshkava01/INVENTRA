/* =====================================================
   profile-dropdown.js
   Handles, on every dashboard page:
     1. Session guard (redirect to login.html if not logged in)
     2. Populating the topbar profile section from the
        logged-in user's session (name, email, role, avatar)
     3. Opening/closing the profile dropdown menu
     4. The logout confirmation modal + toast
        (both are injected automatically if the page doesn't
        already have them, so you don't need to add any extra
        HTML to your pages)

   Include this AFTER your page's own script tag, on every
   page that has the topbar, e.g.:
   <script src="profile-dropdown.js"></script>
   ===================================================== */

(function () {

    const SESSION_KEY = "srSession";

    /* ---------- 1. Session guard ---------- */

    if (localStorage.getItem("loggedIn") !== "true") {
        window.location.href = "login.html";
        return;
    }

    function getSession() {
        try {
            return JSON.parse(localStorage.getItem(SESSION_KEY)) || null;
        } catch (err) {
            return null;
        }
    }

    function getInitials(name) {
        if (!name) return "U";
        const parts = name.trim().split(/\s+/);
        const initials = parts.length > 1
            ? parts[0][0] + parts[parts.length - 1][0]
            : parts[0].slice(0, 2);
        return initials.toUpperCase();
    }

    const session = getSession() || {
        name: "User",
        email: "",
         role_id: 1
    };

    /* ---------- 2. Build the profile trigger + dropdown markup ---------- */

    const topbarActions = document.querySelector(".topbar-actions");

    if (topbarActions && !document.getElementById("profileDropdown")) {

        const initials = getInitials(session.name);

const roleMap = {
    1: "ADMIN",
    2: "MANAGER",
    3: "STAFF"
};

const roleLabel =
    roleMap[Number(session.role_id)] || "USER";

        const wrapper = document.createElement("div");
        wrapper.className = "profile-dropdown";
        wrapper.id = "profileDropdown";

        wrapper.innerHTML = `
            <button class="profile" id="profileTrigger" type="button" aria-haspopup="true" aria-expanded="false">
                <span class="profile-avatar">${initials}</span>
                <span class="profile-text">
                    <strong id="topbarProfileName">${session.name}</strong>
                    <span id="profileRole">${roleLabel}</span>
                </span>
                <i class="fa-solid fa-chevron-down"></i>
            </button>

            <div class="profile-menu" id="profileMenu" role="menu">
                <div class="profile-menu-header">
                    <span class="profile-avatar">${initials}</span>
                    <div>
                        <strong>${session.name}</strong>
                        <span>${session.email || ""}</span>
                        <span class="profile-menu-role">${roleLabel}</span>
                    </div>
                </div>
                <div class="profile-menu-divider"></div>
                <a href="settings.html" class="profile-menu-item">
                    <i class="fa-solid fa-user"></i> My Profile
                </a>
                <a href="settings.html" class="profile-menu-item">
                    <i class="fa-solid fa-gear"></i> Account Settings
                </a>
                <a href="help-support.html" class="profile-menu-item">
                    <i class="fa-solid fa-circle-question"></i> Help &amp; Support
                </a>
                <div class="profile-menu-divider"></div>
                <button type="button" class="profile-menu-item logout-item" id="logoutTrigger">
                    <i class="fa-solid fa-right-from-bracket"></i> Logout
                </button>
            </div>
        `;

        topbarActions.appendChild(wrapper);
    }

    /* ---------- 3. Open / close the dropdown ---------- */

    const profileDropdown = document.getElementById("profileDropdown");
    const profileTrigger = document.getElementById("profileTrigger");

    if (profileDropdown && profileTrigger) {
        profileTrigger.addEventListener("click", (e) => {
            e.stopPropagation();
            const isOpen = profileDropdown.classList.toggle("open");
            profileTrigger.setAttribute("aria-expanded", isOpen);
        });

        document.addEventListener("click", (e) => {
            if (!profileDropdown.contains(e.target)) {
                profileDropdown.classList.remove("open");
                profileTrigger.setAttribute("aria-expanded", "false");
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                profileDropdown.classList.remove("open");
                profileTrigger.setAttribute("aria-expanded", "false");
            }
        });
    }

    /* ---------- 4. Logout confirm modal (injected if missing) ---------- */

    if (!document.getElementById("logoutModalOverlay")) {
        const modal = document.createElement("div");
        modal.className = "modal-overlay";
        modal.id = "logoutModalOverlay";
        modal.innerHTML = `
            <div class="modal modal-sm">
                <div class="modal-body modal-confirm">
                    <div class="confirm-icon"><i class="fa-solid fa-right-from-bracket"></i></div>
                    <h3>Log out of SmartRetail?</h3>
                    <p>You'll need to sign in again to access your dashboard.</p>
                </div>
                <div class="modal-foot">
                    <button class="btn-secondary" id="logoutCancelBtn">Cancel</button>
                    <button class="btn-danger" id="logoutConfirmBtn">Log Out</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    if (!document.getElementById("toast")) {
        const toast = document.createElement("div");
        toast.className = "toast";
        toast.id = "toast";
        document.body.appendChild(toast);
    }

    const logoutTrigger = document.getElementById("logoutTrigger");
    const logoutModalOverlay = document.getElementById("logoutModalOverlay");
    const logoutCancelBtn = document.getElementById("logoutCancelBtn");
    const logoutConfirmBtn = document.getElementById("logoutConfirmBtn");
    const toastEl = document.getElementById("toast");

    function showToast(message) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add("show");
        setTimeout(() => toastEl.classList.remove("show"), 2200);
    }

    if (logoutTrigger && logoutModalOverlay) {
        logoutTrigger.addEventListener("click", () => {
            profileDropdown.classList.remove("open");
            logoutModalOverlay.classList.add("show");
        });
    }

    if (logoutCancelBtn && logoutModalOverlay) {
        logoutCancelBtn.addEventListener("click", () => {
            logoutModalOverlay.classList.remove("show");
        });

        logoutModalOverlay.addEventListener("click", (e) => {
            if (e.target === logoutModalOverlay) {
                logoutModalOverlay.classList.remove("show");
            }
        });
    }

    if (logoutConfirmBtn) {
    logoutConfirmBtn.addEventListener("click", async () => {

        const session = getSession() || {};

        try {

            await fetch(
                "https://inventra-api.mahaveersinghrajput1392.workers.dev/api/auth.php",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        action: "logout",
                        user_id: session.id || null,
                        user_name: session.name || "Unknown User",
                        user_email: session.email || ""
                    })
                }
            );

        } catch (err) {

            console.error(
                "Server logout failed:",
                err
            );

        }

        localStorage.removeItem("loggedIn");
        localStorage.removeItem(SESSION_KEY);

        logoutModalOverlay.classList.remove("show");
        showToast("Logging out...");

        setTimeout(() => {
            window.location.href = "login.html";
        }, 600);
    });
}

            

})();