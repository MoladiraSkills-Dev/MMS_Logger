/**
 * ============================================================================
 * MOLĀDIRA SKILLS (MMS) - SHARED API CLIENT & UTILITIES (shared/js/api.js)
 * Decoupled Google Apps Script Web App Client (v2.0 Seamless Overhaul)
 * ============================================================================
 */

// Central Google Apps Script Web App exec URL
const APPS_SCRIPT_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbzZoMqcaFaap1EnJYxh2uhSb-qCuRe39E0CDijI6Yv1TYOxm0JajRZv-6UDidTP_B1R/exec";

const SESSION_STORAGE_KEY = "mms_logger_session";

/**
 * Core Asynchronous Fetch Client
 * High-resiliency multi-tier transport for Google Apps Script Web Apps:
 * 1. Sets credentials: "omit" so Google Account cookies don't trigger 302 account-routing redirects.
 * 2. Uses standardized string body with explicit CORS mode.
 * 3. Detects if Google Apps Script downgraded POST to doGet ({ status: "Operational" })
 *    and seamlessly executes fallback transport mechanisms.
 */
async function callApi(method, args = {}, baseUrl = APPS_SCRIPT_WEB_APP_URL) {
  if (!baseUrl || baseUrl.includes("CHANGE_ME")) {
    console.warn("MMS Logger: APPS_SCRIPT_WEB_APP_URL is not configured yet in shared/js/api.js");
  }

  const payload = JSON.stringify({ method, args });
  const params = new URLSearchParams();
  params.append("payload", payload);
  const formBody = params.toString();

  const fetchJson = async (url, fetchOptions) => {
    const res = await fetch(url, fetchOptions);
    if (!res.ok) {
      throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
    }
    return await res.json();
  };

  let json = null;
  let lastError = null;

  try {
    // Tier 1: Standard CORS form-urlencoded POST with credentials omitted
    try {
      json = await fetchJson(baseUrl, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        redirect: "follow",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: formBody
      });
    } catch (tier1Err) {
      lastError = tier1Err;
      console.warn(`[MMS API] Tier 1 POST error for "${method}", attempting fallback transports...`, tier1Err);
    }

    // Check if Google Apps Script returned operational handshake from doGet instead of doPost or Tier 1 failed
    const isOperationalHandshake = json && json.status === "Operational" && !json.logs && !json.summaries && !json.todayShift;
    
    if (!json || isOperationalHandshake) {
      // Tier 2: text/plain raw JSON POST (CORS simple request, bypasses form parser)
      try {
        json = await fetchJson(baseUrl, {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          redirect: "follow",
          headers: {
            "Content-Type": "text/plain;charset=utf-8"
          },
          body: payload
        });
      } catch (fb1Err) {
        lastError = fb1Err;
        console.warn("[MMS API] Tier 2 text/plain fallback error:", fb1Err);
      }

      // Tier 3: GET query parameter (if payload length permits)
      const isStillHandshake = json && json.status === "Operational" && !json.logs && !json.summaries && !json.todayShift;
      if (!json || isStillHandshake) {
        try {
          const sep = APPS_SCRIPT_WEB_APP_URL.includes("?") ? "&" : "?";
          const getUrl = `${baseUrl}${sep}payload=${encodeURIComponent(payload)}`;
          json = await fetchJson(getUrl, {
            method: "GET",
            mode: "cors",
            credentials: "omit",
            redirect: "follow"
          });
        } catch (fb2Err) {
          lastError = fb2Err;
          console.warn("[MMS API] Tier 3 GET query fallback error:", fb2Err);
        }
      }
    }

    if (!json && lastError) {
      throw lastError;
    }

    return json;
  } catch (error) {
    console.error(`MMS API Call [${method}] Error:`, error);
    throw error;
  }
}

/**
 * google.script.run emulation shim
 * Allows chaining .withSuccessHandler(fn).withFailureHandler(fn).methodName(...args)
 */
const google = {
  script: {
    run: (function () {
      let successFn = () => { };
      let failureFn = (err) => console.error("Unhandled API error:", err);

      const proxyTarget = {
        withSuccessHandler: function (fn) {
          successFn = fn;
          return proxy;
        },
        withFailureHandler: function (fn) {
          failureFn = fn;
          return proxy;
        }
      };

      const proxy = new Proxy(proxyTarget, {
        get(target, prop) {
          if (prop in target) return target[prop];

          return function (...args) {
            let apiArgs = {};

            // Map method argument signatures
            switch (prop) {
              case "registerUser":
                apiArgs = { email: args[0], firstName: args[1], lastName: args[2], password: args[3] };
                break;
              case "loginUser":
                apiArgs = { email: args[0], password: args[1] };
                break;
              case "processActivityLog":
                apiArgs = { email: args[0], firstName: args[1], lastName: args[2], action: args[3], lat: args[4], lon: args[5] };
                break;
              case "getEmployeePortalData":
                apiArgs = { email: args[0] };
                break;
              case "getTodayShiftStatus":
                apiArgs = { email: args[0] };
                break;
              case "getAdminDashboardData":
                apiArgs = {};
                break;
              case "adminUpdateDailySummary":
                apiArgs = { summaryId: args[0], clockIn: args[1], clockOut: args[2], adminEmail: args[3] };
                break;
              case "adminDeleteDailySummary":
                apiArgs = { summaryId: args[0], dateStr: args[1], email: args[2], adminEmail: args[3] };
                break;
              case "adminUpdateUser":
                apiArgs = { targetEmail: args[0], firstName: args[1], lastName: args[2], status: args[3], newPassword: args[4] };
                break;
              case "submitLeaveRequest":
                apiArgs = { email: args[0], firstName: args[1], lastName: args[2], leaveType: args[3], startDate: args[4], endDate: args[5] };
                break;
              case "adminUpdateLeaveStatus":
                apiArgs = { reqId: args[0], newStatus: args[1], adminEmail: args[2] };
                break;
              case "submitDeviceRequest":
                apiArgs = { email: args[0], firstName: args[1], lastName: args[2], deviceDetails: args[3], startDate: args[4], endDate: args[5], reason: args[6] };
                break;
              case "adminUpdateDeviceStatus":
                apiArgs = { reqId: args[0], newStatus: args[1], adminEmail: args[2] };
                break;
              case "exportTimesheetData":
                apiArgs = { email: args[0], startDate: args[1], endDate: args[2], format: args[3] };
                break;
              case "exportClockInReport":
                apiArgs = { email: args[0], startDate: args[1], endDate: args[2], sortBy: args[3], format: args[4] };
                break;
              case "generateTimesheetsZip":
                apiArgs = { email: args[0], startDate: args[1], endDate: args[2] };
                break;
              case "resetMorningFloorClockInTimes":
                apiArgs = {};
                break;
              case "reverseGeocode":
                apiArgs = { lat: args[0], lon: args[1] };
                break;
              default:
                apiArgs = typeof args[0] === "object" ? args[0] : { args };
                break;
            }

            const currentSuccess = successFn;
            const currentFailure = failureFn;
            // Reset handlers for next invocation
            successFn = () => { };
            failureFn = (err) => console.error(err);

            callApi(prop, apiArgs)
              .then((result) => currentSuccess(result))
              .catch((err) => currentFailure(err));
          };
        }
      });

      return proxy;
    })()
  }
};

const backendMethods = [
  "registerUser",
  "loginUser",
  "processActivityLog",
  "getEmployeePortalData",
  "getTodayShiftStatus",
  "getAdminDashboardData",
  "submitLeaveRequest",
  "adminUpdateLeaveStatus",
  "submitDeviceRequest",
  "adminUpdateDeviceStatus",
  "adminUpdateDailySummary",
  "adminDeleteDailySummary",
  "adminUpdateUser",
  "exportTimesheetData",
  "exportClockInReport",
  "generateTimesheetsZip",
  "resetClockOutFloorTimes",
  "resetMorningFloorClockInTimes",
  "extractExistingLogsToDailySummaries",
  "setupDatabase",
  "reResolveUnresolvedLocations",
  "reverseGeocode",
  "batchUpdateLogLocations",
  "updateLogLocation"
];

/* ==========================================================================
   SESSION & AUTH STORAGE HELPERS
   ========================================================================== */

function saveSession(user, accountType, extraData = {}) {
  const sessionData = {
    user: user,
    accountType: accountType,
    latestLeave: extraData && extraData.latestLeave !== undefined ? extraData.latestLeave : null,
    loginTimestamp: new Date().toISOString()
  };
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
}

function updateSessionLatestLeave(latestLeave) {
  const session = getSession();
  if (!session) return;
  session.latestLeave = latestLeave || null;
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

function getSession() {
  const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function clearSession() {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
}

function requireSession(requiredRole = null, loginUrl = "../index.html") {
  const session = getSession();
  if (!session || !session.user) {
    window.location.href = loginUrl;
    return null;
  }

  const sessionRole = String(session.accountType || "").trim();
  if (requiredRole && sessionRole.toLowerCase() !== requiredRole.toLowerCase()) {
    if (sessionRole.toLowerCase() === "admin") {
      window.location.href = "../admin/index.html";
    } else {
      window.location.href = "../employee/index.html";
    }
    return null;
  }

  return session;
}

function logout(redirectUrl = "../index.html") {
  clearSession();
  window.location.href = redirectUrl;
}

/* ==========================================================================
   GLOBAL UI LOADERS, INLINE BUTTON SPINNERS & ALERTS
   ========================================================================== */

function showLoader(show, message = "Processing MMS telemetry...") {
  let spinner = document.getElementById("globalSpinner");
  if (!spinner) {
    spinner = document.createElement("div");
    spinner.id = "globalSpinner";
    spinner.className = "spinner-backdrop hidden";
    spinner.innerHTML = `
      <div class="spinner-disc"></div>
      <div class="spinner-message" id="spinnerMsg">Processing MMS request...</div>
    `;
    document.body.appendChild(spinner);
  }

  const msgEl = document.getElementById("spinnerMsg");
  if (msgEl) msgEl.innerText = message;

  if (show) {
    spinner.classList.remove("hidden");
  } else {
    spinner.classList.add("hidden");
  }
}

/**
 * Seamless button loading state controller
 */
function setButtonLoading(button, isLoading, loadingText = "Processing...") {
  if (!button) return;
  if (isLoading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.innerHTML = `<span class="btn-spinner"></span> <span>${loadingText}</span>`;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
    }
  }
}

function showAlert(containerId, message, type = "info") {
  const container = document.getElementById(containerId);
  if (!container) return;

  const alertClass = type === "success" ? "alert-success" : (type === "danger" ? "alert-danger" : (type === "warning" ? "alert-warning" : "alert-info"));
  let icon = "ℹ️";
  if (type === "success") icon = "✓";
  if (type === "danger") icon = "⚠️";
  if (type === "warning") icon = "⚡";

  container.className = `alert ${alertClass}`;
  container.innerHTML = `<span><strong>${icon}</strong> ${message}</span>`;
  container.classList.remove("hidden");
}

function hideAlert(containerId) {
  const container = document.getElementById(containerId);
  if (container) {
    container.classList.add("hidden");
    container.innerHTML = "";
  }
}

/* ==========================================================================
   MODERN FLOATING TOAST SYSTEM (Non-blocking, elegant notifications)
   ========================================================================== */

function getOrCreateToastContainer() {
  let container = document.getElementById("mmsToastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "mmsToastContainer";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
  }
  return container;
}

function showToast(message, type = "info", title = "", duration = 4200) {
  const container = getOrCreateToastContainer();
  const toast = document.createElement("div");
  toast.className = `toast-item toast-${type}`;

  let defaultTitle = "MMS Notification";
  let icon = "ℹ️";
  if (type === "success") {
    defaultTitle = "Success";
    icon = "✓";
  } else if (type === "danger") {
    defaultTitle = "Action Required";
    icon = "⚠️";
  } else if (type === "warning") {
    defaultTitle = "Notice";
    icon = "⚡";
  }

  const finalTitle = title || defaultTitle;

  toast.innerHTML = `
    <span class="toast-icon">${icon}</span>
    <div class="toast-body">
      <div class="toast-title">${escapeHtmlShared(finalTitle)}</div>
      <div class="toast-message">${escapeHtmlShared(message)}</div>
    </div>
    <button type="button" class="toast-close" aria-label="Dismiss">&times;</button>
    <div class="toast-progress" style="animation-duration: ${duration}ms;"></div>
  `;

  const closeBtn = toast.querySelector(".toast-close");
  const dismiss = () => {
    toast.classList.add("toast-leaving");
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 280);
  };

  closeBtn.addEventListener("click", dismiss);
  container.appendChild(toast);

  const timeoutId = setTimeout(dismiss, duration);
  toast.addEventListener("mouseenter", () => clearTimeout(timeoutId));
}

/* ==========================================================================
   SEAMLESS CUSTOM CONFIRM MODAL (Replaces intrusive window.confirm)
   ========================================================================== */

function showConfirmModal({
  title = "Confirm Action",
  message = "Are you sure you wish to proceed?",
  confirmText = "Proceed",
  cancelText = "Cancel",
  confirmType = "primary", // primary, danger, success
  icon = "❓"
} = {}) {
  return new Promise((resolve) => {
    // Remove existing if any
    const existing = document.getElementById("mmsConfirmModal");
    if (existing) existing.remove();

    const backdrop = document.createElement("div");
    backdrop.id = "mmsConfirmModal";
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");

    let confirmBtnClass = "btn-primary";
    let iconBg = "background: var(--grad-mms-subtle); color: var(--mms-pink); border: 1px solid var(--border-glow);";

    if (confirmType === "danger") {
      confirmBtnClass = "btn-danger";
      iconBg = "background: var(--color-danger-bg); color: var(--color-danger); border: 1px solid var(--color-danger-border);";
    } else if (confirmType === "success") {
      confirmBtnClass = "btn-success";
      iconBg = "background: var(--color-success-bg); color: var(--color-success); border: 1px solid var(--color-success-border);";
    }

    backdrop.innerHTML = `
      <div class="modal-dialog confirm-dialog">
        <div class="modal-body" style="padding: 2rem 1.75rem;">
          <div class="confirm-icon-badge" style="${iconBg}">
            ${icon}
          </div>
          <h3 class="modal-title justify-center text-center mb-2" style="font-size: 1.35rem;">
            ${escapeHtmlShared(title)}
          </h3>
          <p class="text-sm text-center mb-6" style="color: var(--text-muted); line-height: 1.55;">
            ${escapeHtmlShared(message)}
          </p>
          <div class="flex items-center justify-center gap-3">
            <button type="button" class="btn btn-secondary flex-1" id="btnConfirmCancel">
              ${escapeHtmlShared(cancelText)}
            </button>
            <button type="button" class="btn ${confirmBtnClass} flex-1" id="btnConfirmOk">
              ${escapeHtmlShared(confirmText)}
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const cleanup = (result) => {
      backdrop.classList.add("hidden");
      setTimeout(() => backdrop.remove(), 200);
      resolve(result);
    };

    document.getElementById("btnConfirmOk").addEventListener("click", () => cleanup(true));
    document.getElementById("btnConfirmCancel").addEventListener("click", () => cleanup(false));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) cleanup(false);
    });
  });
}

/* ==========================================================================
   GEOLOCATION CAPTURE & RESILIENT TELEMETRY ENGINE
   ========================================================================== */

/**
 * Checks permission status for Geolocation if supported by browser.
 * Returns: "granted" | "prompt" | "denied" | "unsupported"
 */
async function checkGeolocationPermission() {
  if (!navigator || !navigator.geolocation) {
    return "unsupported";
  }
  if (!navigator.permissions || !navigator.permissions.query) {
    return "prompt";
  }
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state; // "granted", "prompt", or "denied"
  } catch (e) {
    return "prompt";
  }
}

/**
 * IP-based fallback geolocation query.
 * Fast, reliable fallback for desktops, laptops without GPS, or when GPS times out.
 */
async function fetchIpGeolocation() {
  // Primary IP fallback: ipwho.is
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch("https://ipwho.is/", { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.latitude && data.longitude) {
        const ip = String(data.ip || "");
        const isp = String((data.connection && data.connection.isp) || "").toLowerCase();
        const org = String((data.connection && data.connection.org) || "").toLowerCase();

        // Molādira Skills Office Network Recognition (WIRUlink office Wi-Fi / WAN)
        // Eliminates generic CBD coordinates for office laptops/desktops without GPS antennas
        const isOfficeNetwork = ip.startsWith("165.49.20.") || isp.includes("wirulink") || org.includes("wirulink");
        if (isOfficeNetwork) {
          return {
            lat: "-26.129230",
            lon: "27.910030",
            accuracy: 25,
            source: "Molādira Office Wi-Fi Network",
            isFallback: true,
            locationHint: "932, Kudu Street, Johannesburg, Gauteng"
          };
        }

        const city = data.city || "";
        const region = data.region || "";
        const country = data.country || "";
        const placeDesc = [city, region, country].filter(Boolean).join(", ");
        return {
          lat: Number(data.latitude).toFixed(6),
          lon: Number(data.longitude).toFixed(6),
          accuracy: 5000,
          source: "IP Network Geolocation",
          isFallback: true,
          locationHint: placeDesc
        };
      }
    }
  } catch (e) {
    console.warn("[MMS Geolocation] ipwho.is fallback unreachable, trying secondary fallback:", e.message || e);
  }

  // Secondary IP fallback: freeipapi.com
  try {
    const controller2 = new AbortController();
    const timer2 = setTimeout(() => controller2.abort(), 6000);
    const res2 = await fetch("https://freeipapi.com/api/json", { signal: controller2.signal });
    clearTimeout(timer2);

    if (res2.ok) {
      const data2 = await res2.json();
      if (data2 && data2.latitude && data2.longitude) {
        const ip2 = String(data2.ipAddress || "");
        if (ip2.startsWith("165.49.20.")) {
          return {
            lat: "-26.129230",
            lon: "27.910030",
            accuracy: 25,
            source: "Molādira Office Wi-Fi Network",
            isFallback: true,
            locationHint: "932, Kudu Street, Johannesburg, Gauteng"
          };
        }

        const city = data2.cityName || "";
        const region = data2.regionName || "";
        const country = data2.countryName || "";
        const placeDesc = [city, region, country].filter(Boolean).join(", ");
        return {
          lat: Number(data2.latitude).toFixed(6),
          lon: Number(data2.longitude).toFixed(6),
          accuracy: 5000,
          source: "IP Network Geolocation",
          isFallback: true,
          locationHint: placeDesc
        };
      }
    }
  } catch (e2) {
    console.warn("[MMS Geolocation] Secondary IP fallback unreachable:", e2.message || e2);
  }

  return null;
}

/**
 * Resilient multi-tier coordinate acquisition:
 * Tier 1: High Accuracy GPS (7000ms timeout)
 * Tier 2: Low Accuracy / Network OS Geolocation (6000ms timeout, 5-minute cache)
 * Tier 3: IP Geolocation Fallback (for desktops, office LANs, or disabled GPS)
 */
async function getBrowserCoordinates(options = {}) {
  const allowIpFallback = options.allowIpFallback !== false;

  const queryGeo = (geoOptions) => {
    return new Promise((resolve, reject) => {
      if (!navigator || !navigator.geolocation) {
        reject(new Error("Geolocation is not supported by your browser. Please enable GPS permissions."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude.toFixed(6),
            lon: position.coords.longitude.toFixed(6),
            accuracy: position.coords.accuracy ? Math.round(position.coords.accuracy) : null,
            source: geoOptions.enableHighAccuracy ? "High-Accuracy GPS" : "Network / Wi-Fi Fix",
            isFallback: false,
            locationHint: ""
          });
        },
        (error) => reject(error),
        geoOptions
      );
    });
  };

  // Tier 1: Try High-Accuracy Hardware GPS
  try {
    const coords = await queryGeo({
      enableHighAccuracy: true,
      timeout: 7000,
      maximumAge: 30000
    });
    return coords;
  } catch (errTier1) {
    console.warn("[MMS Geolocation] Tier 1 (High Accuracy GPS) failed:", errTier1.message || errTier1.code);

    // Tier 2: Try Low-Accuracy Network/Wi-Fi Fix (if not explicitly PERMISSION_DENIED)
    if (navigator && navigator.geolocation && errTier1.code !== 1) {
      try {
        const coords = await queryGeo({
          enableHighAccuracy: false,
          timeout: 6000,
          maximumAge: 300000
        });
        return coords;
      } catch (errTier2) {
        console.warn("[MMS Geolocation] Tier 2 (Standard Network Fix) failed:", errTier2.message || errTier2.code);
      }
    }

    // Tier 3: IP-Based Geolocation Fallback
    if (allowIpFallback) {
      console.info("[MMS Geolocation] Initiating Tier 3 IP Geolocation fallback...");
      const ipCoords = await fetchIpGeolocation();
      if (ipCoords) {
        return ipCoords;
      }
    }

    // Build specific user-facing error message
    let msg = "Could not acquire location coordinates.";
    if (errTier1.code === 1) {
      msg = "Location permission denied. Please allow location access in your browser / device settings.";
    } else if (errTier1.code === 2) {
      msg = "GPS signal is currently unavailable on this device. Please check location settings.";
    } else if (errTier1.code === 3) {
      msg = "GPS location request timed out. Please verify device sensor has an unobstructed signal and retry.";
    }
    throw new Error(msg);
  }
}

/* ==========================================================================
   DATE & TIME DISPLAY & STANDARDIZED FLOOR CLOCK-IN HELPERS
   ========================================================================== */

function parseTimeToMinutesClient(timeStr) {
  if (!timeStr || timeStr === "--" || timeStr === "N/A") return null;
  const cleanStr = String(timeStr).trim();
  const upper = cleanStr.toUpperCase();
  const isPM = upper.includes("PM");
  const isAM = upper.includes("AM");
  const matches = cleanStr.match(/\d+/g);
  if (!matches || matches.length < 2) return null;
  let hours = parseInt(matches[0], 10);
  const minutes = parseInt(matches[1], 10);
  const seconds = matches.length >= 3 ? parseInt(matches[2], 10) : 0;
  if (isNaN(hours) || isNaN(minutes)) return null;
  if (isPM && hours < 12) hours += 12;
  if (isAM && hours === 12) hours = 0;
  return (hours * 60) + minutes + (seconds / 60);
}

function formatTimeWithoutSecondsClient(timeStr) {
  if (!timeStr || timeStr === "--" || timeStr === "N/A") return "--";
  const cleanStr = String(timeStr).trim();
  const upper = cleanStr.toUpperCase();
  const isPM = upper.includes("PM");
  const isAM = upper.includes("AM");
  const matches = cleanStr.match(/\d+/g);
  if (matches && matches.length >= 2) {
    let hours = parseInt(matches[0], 10);
    const minutes = parseInt(matches[1], 10);
    if (!isNaN(hours) && !isNaN(minutes)) {
      if (isPM && hours < 12) hours += 12;
      if (isAM && hours === 12) hours = 0;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }
  return cleanStr;
}

/**
 * Standardized 08:00 AM Floor Clock-In Time Helper (Client-side mirror of Code.gs):
 * - Early clock-ins (at or before 08:00 AM) -> "08:00"
 * - Late clock-ins (past 08:00 AM) -> actual time in "HH:mm" (seconds removed)
 */
function calculateFloorClockInTime(timeStr) {
  if (!timeStr || timeStr === "--" || timeStr === "N/A") return "--";
  const mins = parseTimeToMinutesClient(timeStr);
  if (mins === null) return formatTimeWithoutSecondsClient(timeStr);
  if (Math.floor(mins) <= 480) {
    return "08:00";
  }
  return formatTimeWithoutSecondsClient(timeStr);
}

function updateLiveClock(timeElementId, dateElementId) {
  const timeEl = document.getElementById(timeElementId);
  const dateEl = document.getElementById(dateElementId);

  function tick() {
    const now = new Date();
    if (timeEl) {
      timeEl.innerText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    }
    if (dateEl) {
      timeEl.setAttribute("datetime", now.toISOString());
      dateEl.innerText = now.toLocaleDateString('en-ZA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }
  }

  tick();
  return setInterval(tick, 1000);
}

function escapeHtmlShared(text) {
  if (!text) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* Online / Offline status monitoring */
window.addEventListener("online", () => {
  showToast("Your internet connection has been restored.", "success", "Back Online");
});

window.addEventListener("offline", () => {
  showToast("You are currently offline. Cloud sync will pause until connection returns.", "warning", "Connection Lost");
});

/* ==========================================================================
   SERVER-DELEGATED REVERSE GEOCODING CLIENT
   Routes reverse geocoding through the Code.gs backend so third-party
   location API keys never exist in client-side code or browser requests.
   ========================================================================== */

const CLIENT_GEO_CACHE = {};
const INFLIGHT_GEO_REQUESTS = {};

/**
 * Resolves a physical street address for latitude and longitude coordinates
 * via the secure Code.gs backend (`reverseGeocode`), with memory and
 * sessionStorage caching plus in-flight request deduplication.
 */
async function reverseGeocodeCoordinates(lat, lon) {
  if (lat === undefined || lat === null || lon === undefined || lon === null) return "";
  const numLat = parseFloat(lat);
  const numLon = parseFloat(lon);
  if (isNaN(numLat) || isNaN(numLon) || (numLat === 0 && numLon === 0)) {
    return "";
  }

  const cacheKey = `${numLat.toFixed(5)},${numLon.toFixed(5)}`;
  if (CLIENT_GEO_CACHE[cacheKey]) {
    return CLIENT_GEO_CACHE[cacheKey];
  }

  try {
    const stored = sessionStorage.getItem(`mms_geo_${cacheKey}`);
    if (stored) {
      CLIENT_GEO_CACHE[cacheKey] = stored;
      return stored;
    }
  } catch (e) {}

  if (INFLIGHT_GEO_REQUESTS[cacheKey]) {
    return INFLIGHT_GEO_REQUESTS[cacheKey];
  }

  const setCached = (addr) => {
    if (addr && !addr.includes("Unreachable") && !addr.startsWith("GPS Coordinates (")) {
      CLIENT_GEO_CACHE[cacheKey] = addr;
      try {
        sessionStorage.setItem(`mms_geo_${cacheKey}`, addr);
      } catch (e) {}
    }
    return addr;
  };

  const requestPromise = (async () => {
    try {
      const res = await callApi("reverseGeocode", { lat: numLat, lon: numLon });
      if (res && res.status === "success" && res.location) {
        return setCached(res.location);
      }
    } catch (e) {
      console.warn("[MMS Geolocation] Backend reverse geocode request failed:", e.message || e);
    } finally {
      delete INFLIGHT_GEO_REQUESTS[cacheKey];
    }
    return "";
  })();

  INFLIGHT_GEO_REQUESTS[cacheKey] = requestPromise;
  return requestPromise;
}
