/* =====================================================
   login.js
   One script covering everything on login.html:
     1. Local "user store" (localStorage demo DB)
     2. View switching between Login / Create Account /
        Forgot Password (no page reloads)
     3. Login form (Admin only)
     4. Sign in with Google
     5. Create Account form
     6. Forgot Password (2-step reset)

   NOTE: Login, Create Account, and Logout now call the real PHP backend
   (api/auth.php) so a proper server-side session is created - this is what
   makes "Recent Activities" / "Audit Logs" show your real name instead of
   "Guest". Forgot Password and the Google Sign-In demo button below still
   use a local browser-only store, since there's no backend support for
   password-reset emails or verified Google OAuth in this project yet -
   actions taken after those two specific flows will still log as "Guest"
   until you wire up real backend support for them.
   ===================================================== */
	const WORKER_API ="https://inventra-api.mahaveersinghrajput1392.workers.dev";
/* =====================================================
   1. LOCAL USER STORE
   ===================================================== */

const AUTH_SESSION_KEY = "srSession";

function setSession(user) {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({
        id: user.id,
        name: user.name,
        email: user.email,
        role_id: user.role_id,
        loginMethod: user.loginMethod || "password"
    }));

    localStorage.setItem("loggedIn", "true");
}



/* =====================================================
   2. VIEW SWITCHING (Login / Signup / Forgot Password)
   ===================================================== */

function showView(viewId) {
    document.querySelectorAll(".auth-view").forEach((v) => v.classList.remove("active"));
    document.getElementById(viewId).classList.add("active");
}

document.querySelectorAll("[data-goto]").forEach((link) => {
    link.addEventListener("click", (e) => {
        e.preventDefault();
        showView(link.dataset.goto);
    });
});

/* =====================================================
   3. LOGIN VIEW
   ===================================================== */

const selectedRole = "admin";

const togglePassword = document.getElementById("togglePassword");
const passwordInput = document.getElementById("password");

togglePassword.addEventListener("click", () => {
    const isHidden = passwordInput.type === "password";
    passwordInput.type = isHidden ? "text" : "password";
    togglePassword.classList.toggle("fa-eye");
    togglePassword.classList.toggle("fa-eye-slash");
});

const loginMessage = document.getElementById("loginMessage");

function showLoginMessage(text, type) {
    loginMessage.textContent = text;
    loginMessage.className = "form-message show " + type;
}

document.getElementById("loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();

    try {
        const res = await fetch(`${WORKER_API}/api/auth.php`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "login", email, password }),
        });
        const result = await res.json();

        if (!result.success) {
            showLoginMessage(result.error || "Invalid email or password.", "error");
            return;
        }

        // A real PHP session ($_SESSION['user_id']/['user_name']) now exists on
        // the server, so every action you take (creating orders, editing
        // products, etc.) will be logged under your real name instead of
        // "Guest" in Recent Activities / Audit Logs.
        setSession({
    id: result.user.id,
    name: result.user.name,
    email: result.user.email,
    role_id: result.user.role_id,
    loginMethod: "password"
});

        showLoginMessage("Login successful! Redirecting...", "success");
        setTimeout(() => { window.location.href = "index.html"; }, 700);

    } catch (err) {
        console.error("Login request failed:", err);
        showLoginMessage(
    "Unable to connect to the Inventra API. Please try again.",
    "error"
);
    }
});

/* ---------- Sign in with Google ---------- */

/*
 * To enable real "Sign in with Google":
 * 1. Go to https://console.cloud.google.com/apis/credentials
 * 2. Create an OAuth 2.0 Client ID (Web application).
 * 3. Add your site's URL under "Authorized JavaScript origins".
 * 4. Paste the generated Client ID below.
 *
 * Until you do this, a "Continue with Google" DEMO button is
 * shown automatically so the flow can still be tested.
 */
const GOOGLE_CLIENT_ID = "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com";

async function handleGoogleLogin(response) {
    const payload = decodeGoogleJWT(response.credential);

    if (!payload || !payload.email) {
        showLoginMessage(
            "Google sign-in failed. Please try again.",
            "error"
        );
        return;
    }

    try {
        const res = await fetch(`${WORKER_API}/api/auth.php`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                action: "google_login",
                name: payload.name || payload.email,
                email: payload.email,
                google_id: payload.sub
            })
        });

        const result = await res.json();

        console.log("Google Login API response:", result);

        if (!res.ok || !result.success) {
            showLoginMessage(
                result.error || "Google sign-in failed.",
                "error"
            );
            return;
        }

        setSession({
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            role_id: result.user.role_id,
            loginMethod: "google"
        });

        showLoginMessage(
            `Signed in as ${payload.email}. Redirecting...`,
            "success"
        );

        setTimeout(() => {
            window.location.href = "index.html";
        }, 700);

    } catch (err) {
        console.error("Google login request failed:", err);

        showLoginMessage(
            "Unable to connect to the Inventra API.",
            "error"
        );
    }
}

function decodeGoogleJWT(token) {
    try {
        const base64Url = token.split(".")[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        return JSON.parse(decodeURIComponent(escape(atob(base64))));
    } catch (err) {
        console.error("Could not decode Google credential", err);
        return null;
    }
}

if (window.google && GOOGLE_CLIENT_ID.indexOf("YOUR_GOOGLE_CLIENT_ID") === -1) {
    google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleGoogleLogin });
    google.accounts.id.renderButton(
        document.getElementById("googleBtnContainer"),
        { theme: "outline", size: "large", shape: "pill", width: 300 }
    );
}

document.getElementById("googleFallbackBtn").addEventListener("click", () => {
    const demoEmail = prompt("Demo mode (no Google Client ID configured yet).\nEnter the Gmail address to simulate signing in with:");
    if (!demoEmail) return;

 document.getElementById("googleFallbackBtn").addEventListener("click", () => {
    showLoginMessage(
        "Google Sign-In is not configured yet. Please use email and password.",
        "error"
    );
});

    setSession({ ...user, loginMethod: "google-demo" });
    showLoginMessage(`Signed in as ${demoEmail} (demo). Redirecting...`, "success");
    setTimeout(() => { window.location.href = "index.html"; }, 700);
});

/* =====================================================
   4. CREATE ACCOUNT VIEW
   ===================================================== */

const toggleSignupPassword = document.getElementById("toggleSignupPassword");
const signupPasswordInput = document.getElementById("signupPassword");

toggleSignupPassword.addEventListener("click", () => {
    const isHidden = signupPasswordInput.type === "password";
    signupPasswordInput.type = isHidden ? "text" : "password";
    toggleSignupPassword.classList.toggle("fa-eye");
    toggleSignupPassword.classList.toggle("fa-eye-slash");
});

const signupMessage = document.getElementById("signupMessage");

function showSignupMessage(text, type) {
    signupMessage.textContent = text;
    signupMessage.className = "form-message show " + type;
}

document.getElementById("signupForm").addEventListener("submit", async function (e) {
    e.preventDefault();

    const fullName = document.getElementById("fullName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    if (!fullName || !email || !password || !confirmPassword) {
        showSignupMessage("Please fill in every field.", "error");
        return;
    }
    if (password.length < 6) {
        showSignupMessage("Password must be at least 6 characters.", "error");
        return;
    }
    if (password !== confirmPassword) {
        showSignupMessage("Passwords do not match.", "error");
        return;
    }

    try {
        const res = await fetch(`${WORKER_API}/api/auth.php`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "signup", fullName, email, password }),
        });
        const result = await res.json();

        if (!result.success) {
            showSignupMessage(result.error || "Could not create account.", "error");
            return;
        }

        showSignupMessage("Account created successfully! Redirecting to login...", "success");

        setTimeout(() => {
            document.getElementById("signupForm").reset();
            showView("loginView");
        }, 900);

    } catch (err) {
        console.error("Signup request failed:", err);
        showSignupMessage(
    "Unable to connect to the Inventra API. Please try again.",
    "error"
);
    }
});

/* =====================================================
   5. FORGOT PASSWORD VIEW
   ===================================================== */

const forgotMessage = document.getElementById("forgotMessage");
const emailStep = document.getElementById("emailStep");
const passwordStep = document.getElementById("passwordStep");
const stepDot1 = document.getElementById("stepDot1");
const stepDot2 = document.getElementById("stepDot2");
const forgotSubtitle = document.getElementById("forgotSubtitle");

let verifiedEmail = null;

function showForgotMessage(text, type) {
    forgotMessage.textContent = text;
    forgotMessage.className = "form-message show " + type;
}

/*emailStep.addEventListener("submit", function (e) {
    e.preventDefault();

    const email = document.getElementById("resetEmail").value.trim();*/
    emailStep.addEventListener("submit", async function (e) {
    e.preventDefault();

    const email = document
        .getElementById("resetEmail")
        .value
        .trim()
        .toLowerCase();

    if (!email) {
        showForgotMessage(
            "Please enter your email address.",
            "error"
        );
        return;
    }

    try {
        const res = await fetch(`${WORKER_API}/api/auth.php`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                action: "check_reset_email",
                email: email
            })
        });

        const result = await res.json();

        console.log("Reset email response:", result);

        if (!res.ok || !result.success) {
            showForgotMessage(
                result.error || "No account found with that email.",
                "error"
            );
            return;
        }

        verifiedEmail = email;

        emailStep.classList.remove("active");
        passwordStep.classList.add("active");

        stepDot1.classList.remove("active");
        stepDot2.classList.add("active");

        forgotSubtitle.textContent =
            "Set a new password for your account";

        showForgotMessage(
            `Email verified for ${email}. Choose a new password.`,
            "success"
        );

    } catch (err) {
        console.error("Reset email request failed:", err);

        showForgotMessage(
            "Unable to connect to the Inventra API.",
            "error"
        );
    }
});

// =====================================================
// STEP 2: RESET PASSWORD
// =====================================================

passwordStep.addEventListener("submit", async function (e) {
    e.preventDefault();

    const newPassword =
        document.getElementById("newPassword").value;

    const confirmNewPassword =
        document.getElementById("confirmNewPassword").value;

    if (!newPassword || !confirmNewPassword) {
        showForgotMessage(
            "Please fill in both password fields.",
            "error"
        );
        return;
    }

    if (newPassword.length < 6) {
        showForgotMessage(
            "Password must be at least 6 characters.",
            "error"
        );
        return;
    }

    if (newPassword !== confirmNewPassword) {
        showForgotMessage(
            "Passwords do not match.",
            "error"
        );
        return;
    }

    if (!verifiedEmail) {
        showForgotMessage(
            "Please verify your email first.",
            "error"
        );
        return;
    }

    try {

        const res = await fetch(
            `${WORKER_API}/api/auth.php`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    action: "reset_password",
                    email: verifiedEmail,
                    newPassword: newPassword
                })
            }
        );

        const result = await res.json();

        console.log(
            "Password reset response:",
            result
        );

        if (!res.ok || !result.success) {
            showForgotMessage(
                result.error ||
                "Unable to reset password.",
                "error"
            );
            return;
        }

        showForgotMessage(
            "Password reset successfully. Redirecting to login...",
            "success"
        );

        document
            .getElementById("passwordStep")
            .reset();

        setTimeout(() => {

            verifiedEmail = null;

            emailStep.reset();

            passwordStep.classList.remove("active");
            emailStep.classList.add("active");

            stepDot2.classList.remove("active");
            stepDot1.classList.add("active");

            forgotSubtitle.textContent =
                "Enter your account email to reset your password";

            showView("loginView");

        }, 1200);

    } catch (err) {

        console.error(
            "Password reset request failed:",
            err
        );

        showForgotMessage(
            "Unable to connect to the Inventra API.",
            "error"
        );
    }
});