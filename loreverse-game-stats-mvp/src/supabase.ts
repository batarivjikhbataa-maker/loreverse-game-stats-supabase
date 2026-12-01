import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type express from "express";

export const SUPABASE_PROJECT_REF = "nfacspfctvunwbxtvvyi";
export const DEFAULT_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;

export interface AuthenticatedUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseEnvDiagnostics {
  projectRef: string;
  supabaseUrl: string;
  urlValid: boolean;
  configured: boolean;
  publicKeySource: "SUPABASE_ANON_KEY" | "SUPABASE_PUBLISHABLE_KEY" | null;
  adminConfigured: boolean;
  missingEnvVars: string[];
  invalidEnvVars: string[];
  configIssue: string | null;
}

export interface SupabaseProvider {
  isConfigured(): boolean;
  isAdminConfigured(): boolean;
  getDiagnostics?(): SupabaseEnvDiagnostics;
  getPublicConfig(): {
    projectRef: string;
    supabaseUrl: string;
    supabaseAnonKey: string;
    supabaseConfigured: boolean;
    publicKeySource?: "SUPABASE_ANON_KEY" | "SUPABASE_PUBLISHABLE_KEY" | null;
    missingEnvVars?: string[];
    invalidEnvVars?: string[];
    configIssue?: string | null;
  };
  verifyAccessToken(token: string): Promise<AuthenticatedUser | null>;
  createAnonClient(): SupabaseClient;
  createUserClient(accessToken: string): SupabaseClient;
  createAdminClient(): SupabaseClient | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
      accessToken?: string;
      userDb?: SupabaseClient;
    }
  }
}

export function isSecretSupabaseKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("sb_secret_")) return true;
  const parts = trimmed.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: string };
      if (payload?.role === "service_role") return true;
    } catch {
      // Non-JSON JWT segment; treat as non-JWT
    }
  }
  return false;
}

function isValidSupabaseUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:") return Boolean(parsed.hostname);
    if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

interface ResolvedSupabaseEnv {
  diagnostics: SupabaseEnvDiagnostics;
  supabaseUrl: string;
  supabaseAnonKey: string;
  serviceRoleKey: string;
}

export function resolveSupabaseEnv(env: NodeJS.ProcessEnv = process.env): ResolvedSupabaseEnv {
  const explicitUrl = (env.SUPABASE_URL || "").trim();
  const supabaseUrl = explicitUrl || DEFAULT_SUPABASE_URL;
  const urlValid = isValidSupabaseUrl(supabaseUrl);

  const anonCandidate = (env.SUPABASE_ANON_KEY || "").trim();
  const publishableCandidate = (env.SUPABASE_PUBLISHABLE_KEY || "").trim();

  const missingEnvVars: string[] = [];
  const invalidEnvVars: string[] = [];

  if (!urlValid) {
    invalidEnvVars.push("SUPABASE_URL");
  }

  let publicKeySource: "SUPABASE_ANON_KEY" | "SUPABASE_PUBLISHABLE_KEY" | null = null;
  let supabaseAnonKey = "";
  let secretKeyBlocked = false;

  if (anonCandidate) {
    if (isSecretSupabaseKey(anonCandidate)) {
      invalidEnvVars.push("SUPABASE_ANON_KEY");
      secretKeyBlocked = true;
    } else {
      publicKeySource = "SUPABASE_ANON_KEY";
      supabaseAnonKey = anonCandidate;
    }
  } else if (publishableCandidate) {
    if (isSecretSupabaseKey(publishableCandidate)) {
      invalidEnvVars.push("SUPABASE_PUBLISHABLE_KEY");
      secretKeyBlocked = true;
    } else {
      publicKeySource = "SUPABASE_PUBLISHABLE_KEY";
      supabaseAnonKey = publishableCandidate;
    }
  } else {
    missingEnvVars.push("SUPABASE_ANON_KEY");
  }

  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const adminConfigured = Boolean(urlValid && serviceRoleKey);
  const configured = Boolean(urlValid && supabaseAnonKey);

  let configIssue: string | null = null;
  if (!urlValid) {
    configIssue = "Серверийн SUPABASE_URL хувьсагч хүчингүй HTTPS URL байна.";
  } else if (secretKeyBlocked) {
    const varName = invalidEnvVars.includes("SUPABASE_ANON_KEY") ? "SUPABASE_ANON_KEY" : "SUPABASE_PUBLISHABLE_KEY";
    configIssue = `Серверийн ${varName} хувьсагчид нууц (secret / service_role) түлхүүр орсон тул хаагдлаа. Public/Anon (sb_publishable_...) түлхүүр оруулна уу.`;
  } else if (!supabaseAnonKey) {
    configIssue = `Supabase Auth (${SUPABASE_PROJECT_REF}) холбохын тулд серверийн SUPABASE_ANON_KEY (эсвэл SUPABASE_PUBLISHABLE_KEY) тохируулна уу.`;
  }

  return {
    diagnostics: {
      projectRef: SUPABASE_PROJECT_REF,
      supabaseUrl: urlValid ? supabaseUrl : DEFAULT_SUPABASE_URL,
      urlValid,
      configured,
      publicKeySource,
      adminConfigured,
      missingEnvVars,
      invalidEnvVars,
      configIssue
    },
    supabaseUrl: urlValid ? supabaseUrl : "",
    supabaseAnonKey,
    serviceRoleKey
  };
}

export function diagnoseSupabaseEnv(env: NodeJS.ProcessEnv = process.env): SupabaseEnvDiagnostics {
  return resolveSupabaseEnv(env).diagnostics;
}

export function logSupabaseStartupDiagnostics(env: NodeJS.ProcessEnv = process.env): SupabaseEnvDiagnostics {
  const diag = diagnoseSupabaseEnv(env);
  const serverMissing: string[] = [];
  if (!(env.SUPABASE_SERVICE_ROLE_KEY || "").trim()) serverMissing.push("SUPABASE_SERVICE_ROLE_KEY");
  const adminUidRaw = (env.MARKETPLACE_ADMIN_USER_ID || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminUidRaw)) {
    serverMissing.push("MARKETPLACE_ADMIN_USER_ID");
  }
  if ((env.STEAM_LINK_STATE_SECRET || "").trim().length < 32) serverMissing.push("STEAM_LINK_STATE_SECRET");

  if (diag.invalidEnvVars.includes("SUPABASE_ANON_KEY") || diag.invalidEnvVars.includes("SUPABASE_PUBLISHABLE_KEY")) {
    console.error(
      `SECURITY GUARD: ${diag.invalidEnvVars.join(", ")} holds a secret/service_role key and was blocked from public exposure.`
    );
  }

  console.info(
    `[startup] Supabase project=${diag.projectRef} urlValid=${diag.urlValid} authConfigured=${diag.configured} keySource=${
      diag.publicKeySource ?? "none"
    } adminConfigured=${diag.adminConfigured} missingClientVars=${
      diag.missingEnvVars.length ? diag.missingEnvVars.join(",") : "none"
    } invalidVars=${diag.invalidEnvVars.length ? diag.invalidEnvVars.join(",") : "none"} serverOptionalMissing=${
      serverMissing.length ? serverMissing.join(",") : "none"
    }`
  );
  return diag;
}

export function createEnvSupabaseProvider(): SupabaseProvider {
  let warnedSecretBlock = false;
  const getEnv = () => {
    const resolved = resolveSupabaseEnv(process.env);
    if (
      !warnedSecretBlock &&
      (resolved.diagnostics.invalidEnvVars.includes("SUPABASE_ANON_KEY") ||
        resolved.diagnostics.invalidEnvVars.includes("SUPABASE_PUBLISHABLE_KEY"))
    ) {
      warnedSecretBlock = true;
      console.error(
        `SECURITY GUARD: ${resolved.diagnostics.invalidEnvVars.join(
          ", "
        )} holds a secret/service_role key and was blocked from public exposure.`
      );
    }
    return resolved;
  };

  const createAnonClient = () => {
    const { supabaseUrl, supabaseAnonKey, diagnostics } = getEnv();
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error(diagnostics.configIssue || "Supabase тохиргоо дутуу байна (SUPABASE_ANON_KEY)");
    }
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  };

  const createUserClient = (accessToken: string) => {
    const { supabaseUrl, supabaseAnonKey, diagnostics } = getEnv();
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error(diagnostics.configIssue || "Supabase тохиргоо дутуу байна (SUPABASE_ANON_KEY)");
    }
    return createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      },
      auth: { persistSession: false, autoRefreshToken: false }
    });
  };

  const createAdminClient = () => {
    const { supabaseUrl, serviceRoleKey } = getEnv();
    if (!supabaseUrl || !serviceRoleKey) return null;
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  };

  const verifyAccessToken = async (token: string): Promise<AuthenticatedUser | null> => {
    const { supabaseAnonKey } = getEnv();
    if (!token || !supabaseAnonKey) return null;
    const client = createAnonClient();
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return null;
    const u: User = data.user;
    return {
      id: u.id,
      email: u.email,
      user_metadata: u.user_metadata
    };
  };

  return {
    isConfigured: () => getEnv().diagnostics.configured,
    isAdminConfigured: () => getEnv().diagnostics.adminConfigured,
    getDiagnostics: () => getEnv().diagnostics,
    getPublicConfig: () => {
      const { diagnostics, supabaseAnonKey } = getEnv();
      return {
        projectRef: diagnostics.projectRef,
        supabaseUrl: diagnostics.supabaseUrl,
        supabaseAnonKey,
        supabaseConfigured: diagnostics.configured,
        publicKeySource: diagnostics.publicKeySource,
        missingEnvVars: diagnostics.missingEnvVars,
        invalidEnvVars: diagnostics.invalidEnvVars,
        configIssue: diagnostics.configIssue
      };
    },
    verifyAccessToken,
    createAnonClient,
    createUserClient,
    createAdminClient
  };
}

export function extractBearerToken(req: express.Request): string | null {
  const header = req.get("authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function makeRequireSupabaseAuth(provider: SupabaseProvider): express.RequestHandler {
  return async (req, res, next) => {
    if (!provider.isConfigured()) {
      const diag = provider.getDiagnostics?.();
      return res.status(503).json({
        error: diag?.configIssue || "Supabase Auth тохируулагдаагүй байна. Серверийн SUPABASE_ANON_KEY тохируулна уу.",
        missingEnvVars: diag?.missingEnvVars ?? ["SUPABASE_ANON_KEY"],
        invalidEnvVars: diag?.invalidEnvVars ?? []
      });
    }
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: "LOREVERSE бүртгэлээрээ нэвтэрнэ үү" });
    }
    try {
      const user = await provider.verifyAccessToken(token);
      if (!user) {
        return res.status(401).json({ error: "Нэвтрэлтийн хугацаа дууссан эсвэл хүчингүй токен байна" });
      }
      req.authUser = user;
      req.accessToken = token;
      req.userDb = provider.createUserClient(token);
      next();
    } catch {
      return res.status(401).json({ error: "Хэрэглэгчийг баталгаажуулж чадсангүй" });
    }
  };
}
