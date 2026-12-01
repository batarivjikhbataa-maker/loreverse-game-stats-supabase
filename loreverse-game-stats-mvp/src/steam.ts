import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Optional Steam Web API & OpenID 2.0 ownership verification helper.
// Steam is NEVER used for login; Supabase Auth is the sole identity provider.
// OpenID 2.0 is used strictly to prove ownership when a logged-in Supabase user links a Steam ID.

const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";

const linkStateSecret =
  process.env.STEAM_LINK_STATE_SECRET && process.env.STEAM_LINK_STATE_SECRET.length >= 32
    ? process.env.STEAM_LINK_STATE_SECRET
    : randomBytes(32).toString("hex");

const consumedNonces = new Map<string, number>();

export interface SteamLinkState {
  userId: string;
  origin: string;
  nonce: string;
  exp: number;
}

export interface SteamClient {
  isConfigured(): boolean;
  get<T = unknown>(method: string, params?: Record<string, string>): Promise<T>;
  createLinkRedirectUrl(userId: string, origin: string): string;
  verifyLinkCallback(
    query: Record<string, unknown>,
    expectedOrigin: string
  ): Promise<{ userId: string; steamId: string }>;
}

function signPayload(encoded: string): string {
  return createHmac("sha256", linkStateSecret).update(encoded).digest("base64url");
}

export function createSteamLinkState(userId: string, origin: string): string {
  const payload: SteamLinkState = {
    userId,
    origin,
    nonce: randomBytes(16).toString("hex"),
    exp: Date.now() + 10 * 60 * 1000
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${signPayload(encoded)}`;
}

export function verifyAndConsumeSteamLinkState(token: string): SteamLinkState {
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("Steam холболтын state буруу байна");
  const [encoded, sig] = parts;
  const expectedSig = signPayload(encoded);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new Error("Steam холболтын гарын үсэг хүчингүй байна");
  }
  const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SteamLinkState;
  if (!parsed.userId || !parsed.origin || !parsed.nonce || !parsed.exp) {
    throw new Error("Steam холболтын мэдээлэл дутуу байна");
  }
  const now = Date.now();
  if (parsed.exp <= now) {
    throw new Error("Steam баталгаажуулалтын хугацаа дууссан байна");
  }
  for (const [n, exp] of consumedNonces) {
    if (exp <= now) consumedNonces.delete(n);
  }
  if (consumedNonces.has(parsed.nonce)) {
    throw new Error("Steam баталгаажуулалтын state дахин ашиглагдсан байна");
  }
  consumedNonces.set(parsed.nonce, parsed.exp);
  return parsed;
}

export function buildSteamOpenIdLinkUrl(origin: string, stateToken: string): string {
  const returnTo = new URL("/api/links/steam/callback", origin);
  returnTo.searchParams.set("state", stateToken);
  const url = new URL(STEAM_OPENID_ENDPOINT);
  url.searchParams.set("openid.ns", "http://specs.openid.net/auth/2.0");
  url.searchParams.set("openid.mode", "checkid_setup");
  url.searchParams.set("openid.return_to", returnTo.toString());
  url.searchParams.set("openid.realm", `${origin}/`);
  url.searchParams.set("openid.identity", "http://specs.openid.net/auth/2.0/identifier_select");
  url.searchParams.set("openid.claimed_id", "http://specs.openid.net/auth/2.0/identifier_select");
  return url.toString();
}

export async function verifySteamOpenIdAssertion(
  query: Record<string, unknown>,
  expectedOrigin: string
): Promise<{ userId: string; steamId: string }> {
  const stateToken = typeof query.state === "string" ? query.state : "";
  if (!stateToken) throw new Error("State параметр дутуу байна");
  const state = verifyAndConsumeSteamLinkState(stateToken);
  if (state.origin !== expectedOrigin) {
    throw new Error("Origin тохирохгүй байна");
  }

  const mode = typeof query["openid.mode"] === "string" ? query["openid.mode"] : "";
  if (mode !== "id_res") {
    throw new Error("Steam баталгаажуулалт цуцлагдсан эсвэл амжилтгүй");
  }
  const ns = typeof query["openid.ns"] === "string" ? query["openid.ns"] : "";
  const opEndpoint = typeof query["openid.op_endpoint"] === "string" ? query["openid.op_endpoint"] : "";
  const claimedId = typeof query["openid.claimed_id"] === "string" ? query["openid.claimed_id"] : "";
  const identity = typeof query["openid.identity"] === "string" ? query["openid.identity"] : "";
  const returnTo = typeof query["openid.return_to"] === "string" ? query["openid.return_to"] : "";

  if (ns !== "http://specs.openid.net/auth/2.0" || opEndpoint !== STEAM_OPENID_ENDPOINT) {
    throw new Error("Steam OpenID provider хүчингүй байна");
  }
  if (!claimedId || claimedId !== identity) {
    throw new Error("Steam claimed_id таарахгүй байна");
  }
  const match = claimedId.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);
  if (!match) {
    throw new Error("Steam ID64 формат буруу байна");
  }

  let parsedReturnTo: URL;
  try {
    parsedReturnTo = new URL(returnTo);
  } catch {
    throw new Error("openid.return_to хүчингүй байна");
  }
  if (
    parsedReturnTo.origin !== expectedOrigin ||
    parsedReturnTo.pathname !== "/api/links/steam/callback" ||
    parsedReturnTo.searchParams.get("state") !== stateToken
  ) {
    throw new Error("openid.return_to баталгаажуулалт амжилтгүй");
  }

  // Server-to-server OpenID 2.0 check_authentication verification against Steam
  const form = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (key.startsWith("openid.") && typeof val === "string") {
      form.set(key, val);
    }
  }
  form.set("openid.mode", "check_authentication");

  const verifyResp = await fetch(STEAM_OPENID_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(12000)
  });
  if (!verifyResp.ok) {
    throw new Error("Steam OpenID шалгалтын сервер хариу өгсөнгүй");
  }
  const text = await verifyResp.text();
  if (!/^is_valid:true$/m.test(text)) {
    throw new Error("Steam OpenID гарын үсэг баталгаажсангүй");
  }

  return { userId: state.userId, steamId: match[1] };
}

export function createEnvSteamClient(): SteamClient {
  return {
    isConfigured: () => Boolean(process.env.STEAM_API_KEY),
    async get<T = unknown>(method: string, params: Record<string, string> = {}): Promise<T> {
      const key = process.env.STEAM_API_KEY;
      if (!key) throw new Error("STEAM_API_KEY тохируулагдаагүй байна");
      const version = method === "ISteamUser/GetPlayerSummaries" ? "v2" : "v1";
      const url = new URL(`https://api.steampowered.com/${method}/${version}/`);
      url.searchParams.set("key", key);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(`Steam API HTTP ${response.status} алдаа буцаалаа`);
      return response.json() as Promise<T>;
    },
    createLinkRedirectUrl: (userId: string, origin: string) =>
      buildSteamOpenIdLinkUrl(origin, createSteamLinkState(userId, origin)),
    verifyLinkCallback: (query: Record<string, unknown>, expectedOrigin: string) =>
      verifySteamOpenIdAssertion(query, expectedOrigin)
  };
}
