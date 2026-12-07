// ================= MOBILE SIDEBAR TOGGLE =================
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const overlay = document.getElementById('overlay');
menuToggle?.addEventListener('click', () => {
  sidebar.classList.add('open');
  overlay.classList.add('show');
});
overlay?.addEventListener('click', () => {
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
});

// ================= SETTINGS DATA =================

const WORKER_API = "https://inventra-api.mahaveersinghrajput1392.workers.dev";
const STORAGE_KEY = "smartretail_settings";
const AUTH_SESSION_KEY = "srSession";
let toastTimeout = null;
function getCurrentUserId() {
  try {
    const session = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || "{}");
    return Number(session.id || 0);
  } catch (err) {
    console.error("Invalid login session", err);
    return 0;
  }
}

function defaultSettings(){
  return {
    general: {
      bizName: '', bizEmail: '', bizPhone: '', bizGST: '', bizAddress: '',
      bizCurrency: 'INR', bizTimezone: 'Asia/Kolkata', bizDateFormat: 'dd-mm-yyyy',
      lowStockThreshold: 10,
    },
    profile: {
      name: '', email: '', phone: '', role: 'Admin', language: 'en', bio: '', image: '',
    },
    security: {
      twoFactor: false, loginAlerts: true,
    },
    notifications: {
      email: true, sms: false, push: true,
      lowStock: true, newOrder: true, newCustomer: false, weeklyReport: true,
    },
    appearance: {
      theme: 'light', density: 'comfortable',
    },
  };
}

let settings = defaultSettings();

/**
 * Call this once your backend settings are ready to populate the page.
 * @param {Object} data - shape matches defaultSettings(); missing keys fall back to defaults.
 */
function loadSettings(data){
  settings = {
    general: { ...defaultSettings().general, ...(data?.general || {}) },
    profile: { ...defaultSettings().profile, ...(data?.profile || {}) },
    security: { ...defaultSettings().security, ...(data?.security || {}) },
    notifications: { ...defaultSettings().notifications, ...(data?.notifications || {}) },
    appearance: { ...defaultSettings().appearance, ...(data?.appearance || {}) },
  };
  applySettingsToForm();
}

/**
 * Pulls the saved business info from api/settings.php (backed by the
 * business_settings table) and fills in the General panel with it.
 */


async function fetchSettingsFromAPI() {
  const userId = getCurrentUserId();

  if (!userId) {
    showToast("Login session not found", "error");
    return;
  }

  try {
    const res = await fetch(
      `${WORKER_API}/api/settings.php?action=get&user_id=${encodeURIComponent(userId)}`
    );

    const result = await res.json();

    if (!result.success) {
      showToast(result.error || "Could not load settings", "error");
      return;
    }

    const data = result.data || {};

    // ---------------- PROFILE ----------------
    settings.profile = {
      ...settings.profile,
      name: String(
  data.full_name ||
  JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || '{}').name ||
  ''
).trim(),
      email: data.email || "",
      phone: data.phone || "",
      role: data.role || "Admin",
      language: data.language || "en",
      bio: data.bio || "",
      image: data.profile_image || ""
    };

    // ---------------- SECURITY ----------------
    settings.security = {
      ...settings.security,
      twoFactor: Number(data.two_factor || 0) === 1,
      loginAlerts: Number(data.login_alerts ?? 1) === 1
    };

    // ---------------- NOTIFICATIONS ----------------
    settings.notifications = {
      ...settings.notifications,
      email: Number(data.email_notifications ?? 1) === 1,
      sms: Number(data.sms_notifications ?? 0) === 1,
      push: Number(data.push_notifications ?? 1) === 1,
      lowStock: Number(data.low_stock_alerts ?? 1) === 1,
      newOrder: Number(data.new_order_alerts ?? 1) === 1,
      newCustomer: Number(data.new_customer_alerts ?? 0) === 1,
      weeklyReport: Number(data.weekly_report ?? 1) === 1
    };

    // ---------------- APPEARANCE ----------------
    settings.appearance = {
      ...settings.appearance,
      theme: data.theme || "light",
      density: data.density || "comfortable"
    };

    // ---------------- GENERAL ----------------
    if (data.business) {
      settings.general = {
        ...settings.general,
        bizName: data.business.business_name || "",
        bizEmail: data.business.business_email || "",
        bizPhone: data.business.business_phone || "",
        bizGST: data.business.gst_number || "",
        bizAddress: data.business.business_address || "",
        bizCurrency: data.business.currency || "INR",
        bizTimezone: data.business.timezone || "Asia/Kolkata",
        bizDateFormat: data.business.date_format || "dd-mm-yyyy",
        lowStockThreshold:
          Number(data.business.low_stock_threshold) || 10
      };
    }

    applySettingsToForm();


  } catch (err) {
    console.error("Settings API error:", err);
    showToast("Could not reach the settings server", "error");
  }
}
// ================= TAB SWITCHING =================

const settingsTabs = document.querySelectorAll(
  '.settings-nav-item, .settings-tab'
);

settingsTabs.forEach(tab => {

  tab.addEventListener('click', () => {

    const tabName = tab.dataset.tab;

    if (!tabName) {
      return;
    }

    // Remove active from all navigation buttons
    settingsTabs.forEach(t => {
      t.classList.remove('active');
    });

    // Remove active/hidden from all panels
    document.querySelectorAll('.settings-panel').forEach(panel => {
      panel.classList.remove('active');
      panel.hidden = true;
    });

    // Activate clicked button
    tab.classList.add('active');

    // Find corresponding panel
    const panel = document.getElementById(
      `panel-${tabName}`
    );

    if (panel) {
      panel.classList.add('active');
      panel.hidden = false;
    } else {
      console.warn(
        `Settings panel not found: panel-${tabName}`
      );
    }

  });

});

// ================= APPLY SETTINGS -> FORM FIELDS =================

function applySettingsToForm() {

  // ================= GENERAL =================

  const g = settings.general;

  const bizName = document.getElementById('bizName');
  const bizEmail = document.getElementById('bizEmail');
  const bizPhone = document.getElementById('bizPhone');
  const bizGST = document.getElementById('bizGST');
  const bizAddress = document.getElementById('bizAddress');
  const bizCurrency = document.getElementById('bizCurrency');
  const bizTimezone = document.getElementById('bizTimezone');
  const bizDateFormat = document.getElementById('bizDateFormat');
  const lowStockThreshold =
    document.getElementById('lowStockThreshold');

  if (bizName) bizName.value = g.bizName || '';
  if (bizEmail) bizEmail.value = g.bizEmail || '';
  if (bizPhone) bizPhone.value = g.bizPhone || '';
  if (bizGST) bizGST.value = g.bizGST || '';
  if (bizAddress) bizAddress.value = g.bizAddress || '';
  if (bizCurrency) bizCurrency.value = g.bizCurrency || 'INR';

  if (bizTimezone) {
    bizTimezone.value = g.bizTimezone || 'Asia/Kolkata';
  }

  if (bizDateFormat) {
    bizDateFormat.value = g.bizDateFormat || 'dd-mm-yyyy';
  }

  if (lowStockThreshold) {
    lowStockThreshold.value = g.lowStockThreshold || 10;
  }

// ================= GENERAL SETTINGS =================

document.getElementById('generalForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const userId = getCurrentUserId();

    const payload = {
        action: 'save_general',
        user_id: userId,
        business_name: document.getElementById('bizName')?.value.trim() || '',
        business_email: document.getElementById('bizEmail')?.value.trim() || '',
        business_phone: document.getElementById('bizPhone')?.value.trim() || '',
        gst_number: document.getElementById('bizGST')?.value.trim() || '',
        business_address: document.getElementById('bizAddress')?.value.trim() || '',
        currency: document.getElementById('bizCurrency')?.value || 'INR',
        timezone: document.getElementById('bizTimezone')?.value || 'Asia/Kolkata',
        date_format: document.getElementById('bizDateFormat')?.value || 'dd-mm-yyyy',
        low_stock_threshold: Number(
            document.getElementById('lowStockThreshold')?.value || 10
        )
    };

    try {
        const response = await fetch(`${WORKER_API}/settings.php`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (!result.success) {
            throw new Error(result.error || 'Failed to save general settings');
        }

        settings.general = {
            ...settings.general,
            ...payload
        };

        

        showToast('General settings saved successfully', 'success');

    } catch (error) {
        console.error('General settings save error:', error);
        showToast(error.message || 'Could not save general settings', 'error');
    }
});

document.getElementById('generalResetBtn')?.addEventListener('click', () => {
    applySettingsToForm();
    showToast('Changes discarded', 'info');
});
    
    
  // ================= PROFILE =================

  const p = settings.profile;

  const profileName =
    document.getElementById('profileName') ||
    document.getElementById('fullName');

  const profileEmail =
    document.getElementById('profileEmail') ||
    document.getElementById('emailAddress');

  const profilePhone =
    document.getElementById('profilePhone') ||
    document.getElementById('phoneNumber');

  const profileRole =
    document.getElementById('profileRole') ||
    document.getElementById('roleTitle');

  const profileBio =
    document.getElementById('profileBio') ||
    document.getElementById('bio');

  const profileLanguage =
    document.getElementById('profileLanguage');

  if (profileName) {
  profileName.value =
    p.name ||
    JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || '{}').name ||
    '';
}

  if (profileEmail) {
    profileEmail.value = p.email || '';
  }

  if (profilePhone) {
    profilePhone.value = p.phone || '';
  }

  if (profileRole) {
    profileRole.value = p.role || 'Admin';
  }

  if (profileBio) {
    profileBio.value = p.bio || '';
  }

  if (profileLanguage) {
  profileLanguage.value = p.language || 'en';
}


// ================= PROFILE IMAGE =================

const savedProfileImage = p.image || '';

if (savedProfileImage) {

  if (profileImagePreview) {
    profileImagePreview.src = savedProfileImage;
    profileImagePreview.hidden = false;
  }

  if (profileImagePlaceholder) {
    profileImagePlaceholder.hidden = true;
  }

  currentProfileImage = savedProfileImage;

} else {

  if (profileImagePreview) {
    profileImagePreview.src = '';
    profileImagePreview.hidden = true;
  }

  if (profileImagePlaceholder) {
    profileImagePlaceholder.hidden = false;
  }

  currentProfileImage = '';

}

  // ================= SECURITY =================

  const sec = settings.security;

  const twoFactorToggle =
    document.getElementById('twoFactorToggle');

  const loginAlertsToggle =
    document.getElementById('loginAlertsToggle');

  if (twoFactorToggle) {
    twoFactorToggle.checked = !!sec.twoFactor;
  }

  if (loginAlertsToggle) {
    loginAlertsToggle.checked = !!sec.loginAlerts;
  }


  // ================= NOTIFICATIONS =================

  const n = settings.notifications;

  const notifEmailToggle =
    document.getElementById('notifEmailToggle');

  const notifSmsToggle =
    document.getElementById('notifSmsToggle');

  const notifPushToggle =
    document.getElementById('notifPushToggle');

  const alertLowStockToggle =
    document.getElementById('alertLowStockToggle');

  const alertNewOrderToggle =
    document.getElementById('alertNewOrderToggle');

  const alertNewCustomerToggle =
    document.getElementById('alertNewCustomerToggle');

  const alertWeeklyReportToggle =
    document.getElementById('alertWeeklyReportToggle');

  if (notifEmailToggle) {
    notifEmailToggle.checked = !!n.email;
  }

  if (notifSmsToggle) {
    notifSmsToggle.checked = !!n.sms;
  }

  if (notifPushToggle) {
    notifPushToggle.checked = !!n.push;
  }

  if (alertLowStockToggle) {
    alertLowStockToggle.checked = !!n.lowStock;
  }

  if (alertNewOrderToggle) {
    alertNewOrderToggle.checked = !!n.newOrder;
  }

  if (alertNewCustomerToggle) {
    alertNewCustomerToggle.checked = !!n.newCustomer;
  }

  if (alertWeeklyReportToggle) {
    alertWeeklyReportToggle.checked = !!n.weeklyReport;
  }


  // ================= APPEARANCE =================

  const a = settings.appearance;

  const themeInput =
    document.querySelector(
      `input[name="theme"][value="${a.theme}"]`
    );

  const densityInput =
    document.querySelector(
      `input[name="density"][value="${a.density}"]`
    );

  if (themeInput) {
    themeInput.checked = true;
  }

  if (densityInput) {
    densityInput.checked = true;
  }

}



// ================= PROFILE PANEL =================

const profileImagePreview =
  document.getElementById('profileImagePreview');

const profileImagePlaceholder =
  document.getElementById('profileImagePlaceholder');

let currentProfileImage = '';


// ================= PROFILE IMAGE =================

document.getElementById('profileImageInput')?.addEventListener(
  'change',
  (e) => {

    const file = e.target.files[0];

    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast(
        'Image size must be less than 2MB',
        'error'
      );

      e.target.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = (ev) => {

      currentProfileImage = ev.target.result;

      if (profileImagePreview) {
        profileImagePreview.src = currentProfileImage;
        profileImagePreview.hidden = false;
      }

      if (profileImagePlaceholder) {
        profileImagePlaceholder.hidden = true;
      }

    };

    reader.readAsDataURL(file);

  }
);


// ================= SAVE PROFILE =================

document.getElementById('profileSaveBtn')?.addEventListener(
  'click',
  async (e) => {

    e.preventDefault();

    const userId = getCurrentUserId();

    if (!userId) {
      showToast(
        'Login session not found',
        'error'
      );
      return;
    }

    const nameInput =
  Array.from(
    document.querySelectorAll('#profileName')
  ).find(el => el.offsetParent !== null);

const emailInput =
  Array.from(
    document.querySelectorAll('#profileEmail')
  ).find(el => el.offsetParent !== null);

const name =
  (
    document.getElementById('profileName')?.value ||
    document.getElementById('fullName')?.value ||
    settings.profile.name ||
    ''
  ).trim();

const email =
  (
    document.getElementById('profileEmail')?.value ||
    document.getElementById('emailAddress')?.value ||
    settings.profile.email ||
    ''
  ).trim();
      
    const phone =
  (
    document.getElementById('profilePhone')?.value ||
    document.getElementById('phoneNumber')?.value ||
    ''
  ).trim();

const language =
  document.getElementById('profileLanguage')?.value ||
  'en';

    const bio =
  (
    document.getElementById('profileBio')?.value ||
    document.getElementById('bio')?.value ||
    ''
  ).trim();


    if (!name || !email) {

  console.error("PROFILE DEBUG:", {
    name: name,
    email: email,
    nameElement: document.getElementById('profileName'),
    emailElement: document.getElementById('profileEmail')
  });

  showToast(
    `Profile data missing. Name: "${name}" Email: "${email}"`,
    'error'
  );

  return;
}


    try {

      const res = await fetch(
        `${WORKER_API}/api/settings.php`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json'
          },

          body: JSON.stringify({

            action: 'update_profile',

            user_id: userId,

            full_name: name,

            email: email,

            phone: phone,

            language: language,

            bio: bio,

            profile_image:
              currentProfileImage || ''

          })

        }
      );


      const result = await res.json();


      if (!result.success) {

        showToast(
          result.error ||
          'Could not update profile',
          'error'
        );

        return;
      }


      settings.profile = {

        ...settings.profile,

        name: name,

        email: email,

        phone: phone,

        language: language,

        bio: bio,

        image:
          currentProfileImage ||
          settings.profile.image ||
          ''

      };


      

        // Keep login session updated
try {

  const session = JSON.parse(
    localStorage.getItem(AUTH_SESSION_KEY) || '{}'
  );

  session.name = name;
  session.email = email;

  localStorage.setItem(
    AUTH_SESSION_KEY,
    JSON.stringify(session)
  );

} catch (sessionError) {

  console.warn(
    'Could not update login session',
    sessionError
  );

}

      showToast(
        'Profile updated successfully',
        'success'
      );


    } catch (err) {

      console.error(
        'Profile update error:',
        err
      );

      showToast(
        'Could not reach the server: ' +
        err.message,
        'error'
      );

    }

  }
);


// ================= RESET PROFILE =================

document.getElementById('profileResetBtn')?.addEventListener(
  'click',
  (e) => {

    e.preventDefault();

    applySettingsToForm();

    currentProfileImage =
      settings.profile.image || '';

    showToast(
      'Changes discarded',
      'success'
    );

  }
);

// ================= SECURITY PANEL =================

document.getElementById('passwordSaveBtn')?.addEventListener('click', async () => {

  const userId = getCurrentUserId();

  if (!userId) {
    showToast('Login session not found', 'error');
    return;
  }

  const current = document.getElementById('currentPassword').value;
  const next = document.getElementById('newPassword').value;
  const confirm = document.getElementById('confirmPassword').value;

  if (!current || !next || !confirm) {
    showToast(
      'Please fill in all password fields',
      'error'
    );
    return;
  }

  if (next.length < 8) {
    showToast(
      'New password must be at least 8 characters',
      'error'
    );
    return;
  }

  if (next !== confirm) {
    showToast(
      'New password and confirmation do not match',
      'error'
    );
    return;
  }

  try {

    const res = await fetch(`${WORKER_API}/api/settings.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action: 'change_password',
        user_id: userId,
        current_password: current,
        new_password: next
      })
    });

    const result = await res.json();

    if (!result.success) {
      showToast(
        result.error || 'Could not change password',
        'error'
      );
      return;
    }

    document.getElementById('securityForm')?.reset();

    showToast(
      'Password updated successfully',
      'success'
    );

  } catch (err) {

    console.error('Password change error:', err);

    showToast(
      'Could not reach the server',
      'error'
    );
  }
});
  

document.getElementById('twoFactorToggle').addEventListener('change', async (e) => {

  const userId = getCurrentUserId();
  const enabled = e.target.checked ? 1 : 0;

  try {

    const res = await fetch(`${WORKER_API}/api/settings.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action: 'update_security',
        user_id: userId,
        two_factor: enabled
      })
    });

    const result = await res.json();

    if (!result.success) {

      e.target.checked = !e.target.checked;

      showToast(
        result.error || 'Could not update two-factor setting',
        'error'
      );

      return;
    }

    settings.security.twoFactor = e.target.checked;
    persistSettings();

    showToast(
      e.target.checked
        ? 'Two-factor authentication enabled'
        : 'Two-factor authentication disabled',
      'success'
    );

  } catch (err) {

    e.target.checked = !e.target.checked;

    showToast(
      'Could not reach the server',
      'error'
    );
  }
});
document.getElementById('loginAlertsToggle').addEventListener('change', async (e) => {

  const userId = getCurrentUserId();
  const enabled = e.target.checked ? 1 : 0;

  try {

    const res = await fetch(`${WORKER_API}/api/settings.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action: 'update_notification_security',
        user_id: userId,
        login_alerts: enabled
      })
    });

    const result = await res.json();

    if (!result.success) {

      e.target.checked = !e.target.checked;

      showToast(
        result.error || 'Could not update login alerts',
        'error'
      );

      return;
    }

    settings.security.loginAlerts = e.target.checked;
    persistSettings();

    showToast(
      e.target.checked
        ? 'Login alerts enabled'
        : 'Login alerts disabled',
      'success'
    );

  } catch (err) {

    e.target.checked = !e.target.checked;

    showToast(
      'Could not reach the server',
      'error'
    );
  }
});

// ================= NOTIFICATIONS PANEL =================

document.getElementById('notificationsSaveBtn')?.addEventListener('click', async () => {

  const userId = getCurrentUserId();

  if (!userId) {
    showToast('Login session not found', 'error');
    return;
  }

  const notificationData = {
    action: 'update_notifications',
    user_id: userId,

    email_notif:
      document.getElementById('notifEmailToggle').checked ? 1 : 0,

    sms_notif:
      document.getElementById('notifSmsToggle').checked ? 1 : 0,

    push_notif:
      document.getElementById('notifPushToggle').checked ? 1 : 0,

    low_stock_alert:
      document.getElementById('alertLowStockToggle').checked ? 1 : 0,

    new_order_alert:
      document.getElementById('alertNewOrderToggle').checked ? 1 : 0,

    new_customer_alert:
      document.getElementById('alertNewCustomerToggle').checked ? 1 : 0,

    weekly_report:
      document.getElementById('alertWeeklyReportToggle').checked ? 1 : 0
  };

  try {

    const res = await fetch(`${WORKER_API}/api/settings.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(notificationData)
    });

    const result = await res.json();

    if (!result.success) {
      showToast(
        result.error || 'Could not save notification preferences',
        'error'
      );
      return;
    }

    settings.notifications = {
      email: !!notificationData.email_notif,
      sms: !!notificationData.sms_notif,
      push: !!notificationData.push_notif,
      lowStock: !!notificationData.low_stock_alert,
      newOrder: !!notificationData.new_order_alert,
      newCustomer: !!notificationData.new_customer_alert,
      weeklyReport: !!notificationData.weekly_report
    };

    persistSettings();

    showToast(
      'Notification preferences saved',
      'success'
    );

  } catch (err) {

    console.error(
      'Notification update error:',
      err
    );

    showToast(
      'Could not reach the server',
      'error'
    );
  }
});


// ================= APPLY APPEARANCE =================

function applyAppearance() {

  const theme =
    settings.appearance.theme || 'light';

  const density =
    settings.appearance.density || 'comfortable';

  document.documentElement.setAttribute(
    'data-theme',
    theme
  );

  document.documentElement.setAttribute(
    'data-density',
    density
  );
}

// ================= TOAST =================

function showToast(message, type = 'success'){
  const toast = document.getElementById('toast');
  const icon = type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation';
  toast.innerHTML = `<i class="fa-solid ${icon}"></i> ${message}`;
  toast.className = `toast show ${type === 'error' ? 'error' : ''}`;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.classList.remove('show'); }, 2800);
}

// ================= INIT =================
try {
  const savedSettings =
    JSON.parse(
      localStorage.getItem(STORAGE_KEY) || 'null'
    );

  if (savedSettings) {
    loadSettings(savedSettings);
  }
} catch (err) {
  console.warn(
    'Could not restore saved settings:',
    err
  );
}
document.addEventListener('DOMContentLoaded', () => {
  fetchSettingsFromAPI();
  applyAppearance();
});