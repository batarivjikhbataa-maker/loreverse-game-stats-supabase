(function (root) {
  const SUPABASE_AUTH_STORAGE_KEY = "sb-nfacspfctvunwbxtvvyi-auth-token";

  function createMemoryAdapter() {
    const map = new Map();
    return {
      getItem(key) {
        return map.has(key) ? map.get(key) : null;
      },
      setItem(key, value) {
        map.set(key, String(value));
      },
      removeItem(key) {
        map.delete(key);
      }
    };
  }

  function isStorageUsable(storageObj) {
    if (!storageObj || typeof storageObj.getItem !== "function" || typeof storageObj.setItem !== "function") {
      return false;
    }
    const probe = "__lv_storage_probe__" + Math.random().toString(36).slice(2);
    try {
      storageObj.setItem(probe, "1");
      const v = storageObj.getItem(probe);
      storageObj.removeItem(probe);
      return v === "1";
    } catch {
      return false;
    }
  }

  function createResilientStorage(env = root) {
    const memory = createMemoryAdapter();
    let mode = "memory";
    let primary = null;
    let secondary = null;
    const diagnostics = { mode: "memory", primaryAvailable: false, secondaryAvailable: false, lastWrite: "not_attempted", lastRead: "not_attempted", lastReadStore: "none" };

    try {
      if (isStorageUsable(env?.localStorage)) {
        primary = env.localStorage;
        mode = "localStorage";
        diagnostics.primaryAvailable = true;
      }
    } catch {
      primary = null;
    }

    try {
      if (isStorageUsable(env?.sessionStorage)) {
        secondary = env.sessionStorage;
        diagnostics.secondaryAvailable = true;
        if (!primary) mode = "sessionStorage";
      }
    } catch {
      secondary = null;
    }

    const adapter = {
      getItem(key) {
        for (const store of [primary, secondary, memory]) {
          if (!store) continue;
          try {
            const val = store.getItem(key);
            if (val !== null && val !== undefined) { diagnostics.lastRead = "found"; diagnostics.lastReadStore = store === primary ? "primary" : store === secondary ? "secondary" : "memory"; return val; }
          } catch {
            // Fall through to next storage layer
          }
        }
        diagnostics.lastRead = "missing"; diagnostics.lastReadStore = "none";
        return null;
      },
      setItem(key, value) {
        const strVal = String(value);
        let stored = false;
        if (primary) {
          try {
            primary.setItem(key, strVal);
            stored = true;
            diagnostics.lastWrite = "primary";
          } catch {
            // QuotaExceededError or SecurityError on mobile browsers
          }
        }
        if (!stored && secondary) {
          try {
            secondary.setItem(key, strVal);
            stored = true;
            diagnostics.lastWrite = "secondary";
          } catch {
            // Ignore and keep in memory
          }
        }
        memory.setItem(key, strVal);
        if (!stored) diagnostics.lastWrite = "memory_only";
      },
      removeItem(key) {
        for (const store of [primary, secondary, memory]) {
          if (!store) continue;
          try {
            store.removeItem(key);
          } catch {
            // Ignore storage removal errors
          }
        }
      }
    };

    diagnostics.mode = mode;
    return { mode, adapter, getDiagnostics: () => ({ ...diagnostics }) };
  }

  function createSupabaseAuthClient(supabaseLib, supabaseUrl, supabaseAnonKey, env = root) {
    if (!supabaseLib || typeof supabaseLib.createClient !== "function") {
      throw new Error("Supabase Auth клиент сан (/vendor/supabase.js) ачаалагдсангүй.");
    }
    const { mode, adapter, getDiagnostics } = createResilientStorage(env);
    // PKCE works reliably when persistent localStorage is available and avoids colliding with #section hashes;
    // implicit mode avoids losing PKCE code_verifier in strict incognito/memory-only contexts.
    const flowType = mode === "localStorage" ? "pkce" : "implicit";
    const client = supabaseLib.createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storageKey: SUPABASE_AUTH_STORAGE_KEY,
        storage: adapter,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType
      }
    });
    return { client, storageMode: mode, flowType, getStorageDiagnostics: getDiagnostics };
  }

  function validateAuthInputs({ mode = "signin", email = "", password = "" } = {}) {
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: "Зөв имэйл хаяг оруулна уу (жишээ: name@example.com)." };
    }
    if (mode === "magic") {
      return { ok: true, email: cleanEmail, password: "" };
    }
    const rawPassword = String(password || "");
    if (!rawPassword) {
      return { ok: false, error: "Нууц үгээ оруулна уу." };
    }
    if (mode === "signup" && rawPassword.length < 6) {
      return { ok: false, error: "Бүртгүүлэхийн тулд дор хаяж 6 тэмдэгттэй нууц үг оруулна уу." };
    }
    return { ok: true, email: cleanEmail, password: rawPassword };
  }

  function translateAuthError(err) {
    const raw = typeof err === "string" ? err : err?.message || err?.error_description || "";
    const msg = String(raw || "").trim();
    const lower = msg.toLowerCase();

    if (!msg) return "Нэвтрэх үед тодорхойгүй алдаа гарлаа. Дахин оролдоно уу.";
    if (lower.includes("invalid login credentials")) {
      return "Имэйл эсвэл нууц үг буруу байна. Хэрэв та Google бүртгэлээр анх нэвтэрсэн бол Google товчоор нэвтэрнэ үү.";
    }
    if (lower.includes("email not confirmed")) {
      return "Таны имэйл хаяг хараахан баталгаажаагүй байна. Имэйл хайрцгаа шалгаад баталгаажуулах холбоос дээр дарна уу.";
    }
    if (lower.includes("user already registered")) {
      return "Энэ имэйл хаяг аль хэдийн бүртгэлтэй байна. “Нэвтрэх” эсвэл “Google бүртгэлээр нэвтрэх” сонголтыг ашиглана уу.";
    }
    if (lower.includes("rate limit") || lower.includes("too many requests")) {
      return "Хэт олон удаа оролдлоо. Хэдэн хором хүлээгээд дахин оролдоно уу.";
    }
    if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("load failed")) {
      return "Сүлжээний холболт тасалдлаа эсвэл Supabase серверт хүрч чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.";
    }
    if (lower.includes("timeout") || lower.includes("хугацаа хэтэрлээ")) {
      return "Хүсэлтийн хугацаа хэтэрлээ. Интернэт холболтоо шалгаад дахин оролдоно уу.";
    }
    if (lower.includes("provider is not enabled")) {
      return "Энэ нэвтрэх үйлчилгээ одоогоор идэвхгүй байна.";
    }
    return msg;
  }

  function readAuthCallbackUrlParams(href) {
    try {
      const u = new URL(String(href || ""));
      const queryError = u.searchParams.get("error_description") || u.searchParams.get("error") || "";
      const hasCode = u.searchParams.has("code");
      const hashRaw = u.hash && u.hash.startsWith("#") ? u.hash.slice(1) : "";
      const hashParams = new URLSearchParams(hashRaw.includes("=") ? hashRaw : "");
      const hashError = hashParams.get("error_description") || hashParams.get("error") || "";
      const hasAccessToken = hashParams.has("access_token");
      return {
        hasAuthCallback: hasCode || hasAccessToken || Boolean(queryError) || Boolean(hashError),
        hasCode,
        hasAccessToken,
        errorMessage: queryError || hashError || ""
      };
    } catch {
      return { hasAuthCallback: false, hasCode: false, hasAccessToken: false, errorMessage: "" };
    }
  }

  function cleanAuthCallbackUrl(win = root) {
    if (!win?.location || !win?.history?.replaceState) return;
    try {
      const u = new URL(win.location.href);
      let changed = false;
      for (const k of ["code", "error", "error_code", "error_description", "state"]) {
        if (u.searchParams.has(k)) {
          u.searchParams.delete(k);
          changed = true;
        }
      }
      if (u.hash && (u.hash.includes("access_token=") || u.hash.includes("error=") || u.hash.includes("refresh_token="))) {
        u.hash = "#dashboard";
        changed = true;
      }
      if (changed) {
        const cleanUrl = u.pathname + (u.searchParams.toString() ? "?" + u.searchParams.toString() : "") + u.hash;
        win.history.replaceState(null, "", cleanUrl);
      }
    } catch {
      // Ignore URL cleanup errors
    }
  }

  function withTimeout(promise, ms = 15000, timeoutMessage = "Серверийн хариу удааширлаа (timeout). Дахин оролдоно уу.") {
    let timer = null;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  const api = {
    SUPABASE_AUTH_STORAGE_KEY,
    createResilientStorage,
    createSupabaseAuthClient,
    validateAuthInputs,
    translateAuthError,
    readAuthCallbackUrlParams,
    cleanAuthCallbackUrl,
    withTimeout
  };

  root.LoreverseAuth = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
