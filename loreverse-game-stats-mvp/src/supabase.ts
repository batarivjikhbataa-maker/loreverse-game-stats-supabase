import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type express from "express";

export const SUPABASE_PROJECT_REF = "nfacspfctvunwbxtvvyi";
export const DEFAULT_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;

export interface AuthenticatedUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseProvider {
  isConfigured(): boolean;
  isAdminConfigured(): boolean;
  getPublicConfig(): {
    projectRef: string;
    supabaseUrl: string;
    supabaseAnonKey: string;
    supabaseConfigured: boolean;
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

export function createEnvSupabaseProvider(): SupabaseProvider {
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
  const rawAnonKey = (process.env.SUPABASE_ANON_KEY || "").trim();
  const anonKeyIsSecret = isSecretSupabaseKey(rawAnonKey);
  if (anonKeyIsSecret) {
    console.error("SECURITY GUARD: SUPABASE_ANON_KEY holds a secret/service_role key and was blocked from public exposure.");
  }
  const supabaseAnonKey = anonKeyIsSecret ? "" : rawAnonKey;
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  const createAnonClient = () => {
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error("Supabase тохиргоо дутуу байна (SUPABASE_ANON_KEY)");
    }
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  };

  const createUserClient = (accessToken: string) => {
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error("Supabase тохиргоо дутуу байна (SUPABASE_ANON_KEY)");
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
    if (!supabaseUrl || !serviceRoleKey) return null;
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  };

  const verifyAccessToken = async (token: string): Promise<AuthenticatedUser | null> => {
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
    isConfigured: () => Boolean(supabaseUrl && supabaseAnonKey),
    isAdminConfigured: () => Boolean(supabaseUrl && serviceRoleKey),
    getPublicConfig: () => ({
      projectRef: SUPABASE_PROJECT_REF,
      supabaseUrl,
      supabaseAnonKey,
      supabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey)
    }),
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
      return res.status(503).json({
        error: "Supabase Auth тохируулагдаагүй байна. Серверийн SUPABASE_ANON_KEY тохируулна уу."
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
