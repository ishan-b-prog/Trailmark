/**
 * Trailmark — Pre-persistence Privacy Shield
 * Runs BEFORE any URL, title, highlight, or navigation edge is saved.
 * Note: No automated blocklist catches every sensitive page. Pair with
 * explicit user permissions, manual exclusions, and easy Forget controls.
 */

export const EXCLUDED_DOMAINS = [
  "bank.in",
  "bank.sbi",
  "sbi.bank.in",
  "onlinesbi.com",
  "hdfc.com",
  "upi.com",
  "payments.google.com",
  "meet.google.com",
  "zoom.us",
  "whatsapp.com",
  "telegram.org",
  "gmail.com",
  "proton.me",
  "outlook.com",
  "office.com",
  "sharepoint.com",
  "notion.so",
  "chat.deepseek.com",
  "grok.com",
  "chat.mistral.ai",
  "poe.com",
  "healthcare.gov",
  "privaterelay.appleid.com",
  // Banking & Financial (India + Global)
  "sbi.co.in",
  "onlinesbi.sbi",
  "hdfcbank.com",
  "icicibank.com",
  "axisbank.com",
  "kotak.com",
  "pnbindia.in",
  "bankofbaroda.in",
  "chase.com",
  "bankofamerica.com",
  "wellsfargo.com",
  "citi.com",
  "hsbc.com",
  "barclays.co.uk",
  "revolut.com",
  // Payments
  "paytm.com",
  "phonepe.com",
  "razorpay.com",
  "paypal.com",
  "stripe.com",
  "billdesk.com",
  "ccavenue.com",
  "cashfree.com",
  "payu.in",
  // Investments
  "zerodha.com",
  "kite.zerodha.com",
  "groww.in",
  "upstox.com",
  "angelone.in",
  "coinbase.com",
  "robinhood.com",
  "fidelity.com",
  "vanguard.com",
  // Personal Email
  "mail.google.com",
  "outlook.live.com",
  "outlook.office.com",
  "mail.yahoo.com",
  "mail.proton.me",
  "protonmail.com",
  "icloud.com",
  "fastmail.com",
  // Messaging
  "web.whatsapp.com",
  "web.telegram.org",
  "discord.com",
  "slack.com",
  "messenger.com",
  "teams.microsoft.com",
  "signal.org",
  // Healthcare & Portals
  "mychart.com",
  "practo.com",
  "1mg.com",
  "pharmeasy.in",
  "apollopharmacy.in",
  // Government ID & Tax
  "uidai.gov.in",
  "myaadhaar.uidai.gov.in",
  "digilocker.gov.in",
  "incometax.gov.in",
  "passportindia.gov.in",
  "parivahan.gov.in",
  "epfindia.gov.in",
  "gov.in",
  "irs.gov",
  // Password Managers
  "bitwarden.com",
  "vault.bitwarden.com",
  "1password.com",
  "lastpass.com",
  "dashlane.com",
  "keepass.info",
  // Personal Cloud Storage
  "drive.google.com",
  "docs.google.com",
  "onedrive.live.com",
  "dropbox.com",
  // AI Conversations
  "chatgpt.com",
  "chat.openai.com",
  "claude.ai",
  "gemini.google.com",
  "perplexity.ai",
  "copilot.microsoft.com",
  // Social Private/Account
  "instagram.com",
  "facebook.com",
  "fb.com",
  // Auth
  "accounts.google.com",
  "login.microsoftonline.com",
  "appleid.apple.com",
  "auth0.com",
  "okta.com",
];

export const SENSITIVE_PATH_PATTERNS = [
  /\/(login|signin|sign-in|signup|sign-up|logout|auth|oauth|sso|otp|2fa|mfa)\b/i,
  /\/(reset[-_]?password|forgot[-_]?password|change[-_]?password|verify)\b/i,
  /\/(cart|gp\/cart|checkout|payment|pay|billing|invoice|orders?|your-orders)\b/i,
  /\/(account|my-account|profile|settings\/security|address(es)?|wallet)\b/i,
  /\/(portal|marks|attendance|results|fees?|salary|payroll|payslip)\b/i,
  /\/(messages?|direct|inbox|dm|conversations?)\b/i,
];

export const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "fbclid",
  "gclid",
  "gclsrc",
  "dclid",
  "msclkid",
  "yclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_",
  "source",
  "_ga",
  "_gl",
  "igshid",
]);

export const SENSITIVE_PARAM_PATTERNS = [
  /token/i,
  /secret/i,
  /pass(word|wd)?/i,
  /otp/i,
  /auth/i,
  /session/i,
  /sid$/i,
  /key$/i,
  /api_?key/i,
  /code$/i,
  /email/i,
  /card/i,
  /cvv/i,
  /account/i,
  /ssn/i,
  /aadhaar/i,
  /pan$/i,
  /invite/i,
  /reset/i,
  /signature/i,
  /sig$/i,
];

export const RESTRICTED_PROTOCOLS = new Set([
  "chrome:",
  "chrome-extension:",
  "edge:",
  "about:",
  "brave:",
  "view-source:",
  "devtools:",
  "data:",
  "blob:",
  "javascript:",
  "file:",
]);

export function isLocalOrPrivateHost(hostname) {
  if (!hostname) return true;
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]")
    return true;
  if (h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

export function isDomainExcluded(hostname, userExclusions = []) {
  if (!hostname) return { excluded: true, reason: "Missing host" };
  const h = hostname.toLowerCase();
  if (isLocalOrPrivateHost(h)) {
    return { excluded: true, reason: "Local or private network address" };
  }
  for (const custom of userExclusions) {
    const clean = String(custom)
      .trim()
      .toLowerCase()
      .replace(/^www\./, "");
    if (!clean) continue;
    if (h === clean || h.endsWith("." + clean)) {
      return { excluded: true, reason: "Manually excluded site" };
    }
  }
  for (const dom of EXCLUDED_DOMAINS) {
    if (h === dom || h.endsWith("." + dom)) {
      return {
        excluded: true,
        reason: "Sensitive category excluded by default",
      };
    }
  }
  return { excluded: false, reason: null };
}

/**
 * Evaluate a URL before saving anything.
 * Returns { allowed, status, reason, cleanUrl, hostname, restricted }
 */
export function evaluateUrlPrivacy(rawUrl, options = {}) {
  const { userExclusions = [], allowLocalhost = false } = options;

  if (!rawUrl || typeof rawUrl !== "string") {
    return {
      allowed: false,
      status: "link_only",
      reason: "Empty or invalid URL",
      cleanUrl: "",
      hostname: "",
      restricted: true,
    };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      allowed: false,
      status: "link_only",
      reason: "Unparseable URL",
      cleanUrl: "",
      hostname: "",
      restricted: true,
    };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return {
      allowed: false,
      status: "link_only",
      reason: "Browser-restricted page (cannot capture content)",
      cleanUrl: "",
      hostname: parsed.protocol.replace(":", ""),
      restricted: true,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      status: "protected",
      reason: "Credential-bearing URL blocked",
      cleanUrl: "",
      hostname: parsed.hostname,
      restricted: true,
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  const blocked = {
    allowed: false,
    status: "protected",
    reason: "Private or unsupported address",
    hostname: "",
    cleanUrl: "",
    restricted: true,
  };
  if (
    /^(?:localhost|127\.|0\.)/.test(host) ||
    /(^|\.)(?:live|outlook|protonmail|messenger|onedrive|gdrive|myaccount\.google|calendar\.google|photos\.google|keep\.google)\.com$/.test(
      host,
    ) ||
    /(?:^|\.)(?:bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)
  )
    return blocked;
  if (
    !host.includes(".") ||
    /^(?:\d+\.){3}\d+$/.test(host) ||
    host.includes(":") ||
    /(^|\.)(localhost|lan|home|corp|bank|banking|netbanking|webmail|mail|payments?|patient|login|auth|accounts?|sso|vault|intranet|hospital|medical|health|secure)(\.|$)/.test(
      host,
    ) ||
    /bank\.(?:com|in|co\.in)$/.test(host)
  )
    return blocked;
  // Permit only known public routes and discard referral metadata.
  const shop = /^(?:www\.)?amazon\.(in|com|co\.uk|de|ca|com\.au)$/.test(host);
  const product =
    shop &&
    parsed.pathname.match(
      /^\/(?:[\w-]+\/)?(?:dp|gp\/product)\/([A-Za-z0-9]{10})(?:\/ref=[^/]*)?\/?$/,
    );
  const article =
    /^(?:www\.)?geeksforgeeks\.org$/.test(host) &&
    /^\/(?:[a-z0-9-]+\/){0,3}[a-z0-9]+(?:-[a-z0-9]+)+\/?$/.test(
      parsed.pathname,
    );
  if (product || article) {
    for (const k of [...parsed.searchParams.keys()]) {
      if (
        product
          ? /^(?:ref_?|tag|linkCode|linkId|th|psc|qid|sr|keywords|crid|sprefix|dib|dib_tag|dchild|s|pf_rd_\w+|pd_rd_\w+|content-id|ie|smid|sp_csd|social_share|camp|creative|ascsubtag|language)$/i.test(
              k,
            )
          : /^(?:ref|referrer|source|campaign|category|itm_\w+)$/i.test(k)
      )
        parsed.searchParams.delete(k);
    }
    if (product) parsed.pathname = "/dp/" + product[1];
  }
  let path;
  try {
    path = decodeURIComponent(parsed.pathname + parsed.hash.replace(/^#/, "/"));
  } catch {
    return blocked;
  }
  if (
    /[@?=]|%[0-9a-f]{2}|\/(?:invite|token|private|reset|password|admin|dashboard|oauth2|search|find|shoppingcart|transactions|wallet|secure|patient|health-records|banking|chat|student|paytm|paynow|authcallback|ap\/signin|gp\/buy|gp\/your-account)\b/i.test(
      path,
    ) ||
    (!article && /\/[a-z0-9_-]{36,}(?:\/|$)/i.test(path)) ||
    detectSensitiveText(path).length
  )
    return blocked;
  for (const [key, value] of parsed.searchParams) {
    if (TRACKING_PARAMS.has(key.toLowerCase()) || /^utm_/i.test(key)) continue;
    if (
      key === "v" &&
      /(^|\.)youtube\.com$/.test(host) &&
      /^[\w-]{1,15}$/.test(value)
    )
      continue;
    if (/^(page|p|start)$/.test(key) && /^\d{1,6}$/.test(value)) continue;
    return {
      ...blocked,
      reason: "Unrecognised URL parameters · try a direct public link",
    };
  }
  if (!allowLocalhost && isLocalOrPrivateHost(host)) {
    return {
      allowed: false,
      status: "protected",
      reason: "Local/private address excluded by default",
      cleanUrl: "",
      hostname: host,
      restricted: true,
    };
  }

  const domainCheck = isDomainExcluded(host, userExclusions);
  if (domainCheck.excluded) {
    return {
      allowed: false,
      status: "protected",
      reason: domainCheck.reason,
      cleanUrl: "",
      hostname: host,
      restricted: true,
    };
  }

  // Check page-level sensitive paths inside otherwise public domains (e.g., Amazon cart/checkout)
  const fullPath = path;
  for (const re of SENSITIVE_PATH_PATTERNS) {
    if (re.test(fullPath)) {
      return {
        allowed: false,
        status: "protected",
        reason: "Sensitive page section (auth/checkout/account)",
        cleanUrl: "",
        hostname: host,
        restricted: true,
      };
    }
  }

  // Check for Chrome Web Store or built-in PDF viewer
  if (
    host === "chromewebstore.google.com" ||
    host === "chrome.google.com" ||
    parsed.pathname.toLowerCase().endsWith(".pdf")
  ) {
    return {
      allowed: true,
      status: "link_only",
      reason: "Link only (browser viewer / store page)",
      cleanUrl: sanitizeUrl(parsed),
      hostname: host,
      restricted: true,
    };
  }

  // Check for sensitive query parameters — strip tracking, reject secret/auth params
  const hasSensitiveParam = [];
  for (const [k, v] of parsed.searchParams.entries()) {
    if (SENSITIVE_PARAM_PATTERNS.some((re) => re.test(k))) {
      hasSensitiveParam.push(k);
    } else if (/@/.test(v) && /\.[a-z]{2,}$/i.test(v)) {
      hasSensitiveParam.push(k);
    }
  }
  if (hasSensitiveParam.length > 0) {
    return {
      allowed: false,
      status: "protected",
      reason: "Sensitive URL parameter detected",
      cleanUrl: "",
      hostname: host,
      restricted: true,
    };
  }

  // Dynamic / SPA sites that often have partial reading state
  const isDynamicHost =
    /(youtube\.com|youtu\.be|reddit\.com|x\.com|twitter\.com|linkedin\.com|notion\.so|figma\.com)/i.test(
      host,
    );

  return {
    allowed: true,
    status: isDynamicHost ? "partial" : "captured",
    reason: isDynamicHost
      ? "Dynamic site — reading state may be partial"
      : "Eligible for full reading capture",
    cleanUrl: sanitizeUrl(parsed),
    hostname: host,
    restricted: false,
  };
}

export function sanitizeUrl(urlOrObj) {
  try {
    const parsed =
      urlOrObj instanceof URL
        ? new URL(urlOrObj.toString())
        : new URL(urlOrObj);
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (TRACKING_PARAMS.has(lower) || lower.startsWith("utm_")) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

export function normalizeUrlForDuplicate(rawUrl) {
  const clean = sanitizeUrl(rawUrl);
  if (!clean) return "";
  try {
    const u = new URL(clean);
    u.hash = "";
    let path = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.origin.toLowerCase()}${path}${u.search}`;
  } catch {
    return clean;
  }
}

/**
 * Inspect text a user wants to explicitly save as a Highlight or Smart Clip.
 * Returns warnings if text resembles sensitive personal info.
 */
export function detectSensitiveText(text) {
  const warnings = [];
  if (!text) return warnings;
  const s = String(text);
  // Possible credit/debit card (13-19 digits with optional spaces/dashes)
  if (/(?:\d[ -]*?){13,19}/.test(s.replace(/[^0-9 -]/g, " "))) {
    const digitsOnly = s.match(/(?:\d[ -]*?){13,19}/g)?.find((m) => {
      const d = m.replace(/\D/g, "");
      return d.length >= 13 && d.length <= 19;
    });
    if (digitsOnly) warnings.push("card-like number");
  }
  // OTP pattern
  if (
    /\b(otp|one[- ]time password|verification code)\b/i.test(s) &&
    /\b\d{4,8}\b/.test(s)
  ) {
    warnings.push("OTP / verification code");
  }
  // Password / secret pattern
  if (
    /\b(password|passwd|api[_ -]?key|secret[_ -]?key|private key)\s*[:=]/i.test(
      s,
    )
  ) {
    warnings.push("password or API secret");
  }
  // Aadhaar-like 12-digit formatted number
  if (/\b\d{4}\s\d{4}\s\d{4}\b/.test(s)) {
    warnings.push("12-digit ID-like number");
  }
  if (
    /\b\d{10,12}\b|[\w.+-]+@[\w.-]+\.\w+|^\s*\d{4,8}\s*$|(?:bearer\s+|access_token=|sk-)[\w-]{10,}/i.test(
      s,
    )
  )
    warnings.push("possible personal data");
  return warnings;
}

export function getStatusMeta(status) {
  switch (status) {
    case "captured":
      return { emoji: "🟢", label: "Captured", desc: "Reading state recorded" };
    case "partial":
      return {
        emoji: "🟡",
        label: "Partial",
        desc: "Some dynamic state may be unavailable",
      };
    case "link_only":
      return {
        emoji: "⚪",
        label: "Link only",
        desc: "Only URL and title saved",
      };
    case "protected":
    default:
      return {
        emoji: "🔴",
        label: "Protected",
        desc: "Excluded for privacy or unsaved work",
      };
  }
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
