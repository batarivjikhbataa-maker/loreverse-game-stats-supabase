import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const AUTH_BASE = "https://auth.riotgames.com";
const USERINFO_URL = "https://auth.riotgames.com/userinfo";
const PLATFORM_IDS = new Set(["br1","eun1","euw1","jp1","kr","la1","la2","na1","oc1","tr1","ru","sg2","tw2","vn2"]);
const REGIONAL_BY_PLATFORM: Record<string, string> = {
  br1: "americas", la1: "americas", la2: "americas", na1: "americas",
  eun1: "europe", euw1: "europe", tr1: "europe", ru: "europe",
  jp1: "asia", kr: "asia", oc1: "sea", sg2: "sea", tw2: "sea", vn2: "sea"
};

export interface RiotState { userId: string; nonce: string; exp: number; }
export interface RiotTokens { access_token: string; refresh_token?: string; expires_in: number; token_type: string; scope?: string; }

function requiredEnv(name: string): string {
  const value = (process.env[name] || "").trim();
  if (!value) throw new Error(`${name} тохируулаагүй байна.`);
  return value;
}
function encryptionKey(): Buffer {
  const raw = requiredEnv("RIOT_TOKEN_ENCRYPTION_KEY");
  const key = /^[a-f0-9]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("RIOT_TOKEN_ENCRYPTION_KEY нь 32-byte key (hex/base64) байх ёстой.");
  return key;
}
function stateSecret(): string {
  const value = requiredEnv("RIOT_OAUTH_STATE_SECRET");
  if (value.length < 32) throw new Error("RIOT_OAUTH_STATE_SECRET дор хаяж 32 тэмдэгт байна.");
  return value;
}
export function riotIsConfigured(): boolean {
  return ["RIOT_CLIENT_ID","RIOT_CLIENT_SECRET","RIOT_REDIRECT_URI","RIOT_OAUTH_STATE_SECRET","RIOT_TOKEN_ENCRYPTION_KEY"].every(k => Boolean(process.env[k]?.trim()));
}
export function riotApiIsConfigured(): boolean { return Boolean(process.env.RIOT_API_KEY?.trim()); }
function signature(payload: string): string { return createHmac("sha256", stateSecret()).update(payload).digest("base64url"); }

export function createRiotState(userId: string) {
  const nonce = randomBytes(24).toString("hex");
  const exp = Date.now() + 10 * 60_000;
  const encoded = Buffer.from(JSON.stringify({ userId, nonce, exp } satisfies RiotState)).toString("base64url");
  return { state: `${encoded}.${signature(encoded)}`, nonce, expiresAt: new Date(exp).toISOString() };
}
export function verifyRiotState(token: string): RiotState {
  const [encoded, sig, extra] = token.split(".");
  if (!encoded || !sig || extra) throw new Error("OAuth state буруу байна.");
  const expected = Buffer.from(signature(encoded));
  const actual = Buffer.from(sig);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error("OAuth state гарын үсэг буруу байна.");
  const state = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as RiotState;
  if (!state.userId || !state.nonce || state.exp <= Date.now()) throw new Error("OAuth state хүчингүй эсвэл хугацаа дууссан байна.");
  return state;
}
export function buildRiotAuthorizeUrl(state: string): string {
  const url = new URL("/authorize", AUTH_BASE);
  url.searchParams.set("client_id", requiredEnv("RIOT_CLIENT_ID"));
  url.searchParams.set("redirect_uri", requiredEnv("RIOT_REDIRECT_URI"));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid offline_access cpid");
  url.searchParams.set("state", state);
  return url.toString();
}
export function encryptRiotToken(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
export function decryptRiotToken(value: string): string {
  const [iv, tag, data] = value.split(".");
  if (!iv || !tag || !data) throw new Error("Хадгалсан Riot token-ийн формат буруу байна.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
export async function exchangeRiotCode(code: string): Promise<RiotTokens> {
  const clientId = requiredEnv("RIOT_CLIENT_ID");
  const secret = requiredEnv("RIOT_CLIENT_SECRET");
  const response = await fetch(`${AUTH_BASE}/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: requiredEnv("RIOT_REDIRECT_URI") })
  });
  if (!response.ok) throw new Error(`Riot token exchange failed: HTTP ${response.status}`);
  return await response.json() as RiotTokens;
}
async function riotJson<T>(url: string, token?: string): Promise<T> {
  const headers: Record<string,string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  else headers["X-Riot-Token"] = requiredEnv("RIOT_API_KEY");
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`Riot API returned HTTP ${response.status}`);
  return await response.json() as T;
}
export async function getRiotIdentity(accessToken: string) {
  const [userInfo, account] = await Promise.all([
    riotJson<{ sub?: string; cpid?: string }>(USERINFO_URL, accessToken),
    riotJson<{ puuid: string; gameName?: string; tagLine?: string }>("https://asia.api.riotgames.com/riot/account/v1/accounts/me", accessToken)
  ]);
  const platformId = String(userInfo.cpid || "").toLowerCase();
  if (!userInfo.sub || !account.puuid || !PLATFORM_IDS.has(platformId)) throw new Error("Riot RSO userinfo-аас баталгаатай PUUID эсвэл cpid авч чадсангүй.");
  return { puuid: account.puuid, gameName: account.gameName || "", tagLine: account.tagLine || "", platformId, regionalRoute: REGIONAL_BY_PLATFORM[platformId] };
}
export async function getRiotSummoner(platformId: string, accessToken: string) {
  return riotJson<{ id: string; accountId?: string; puuid: string; profileIconId: number; summonerLevel: number }>(`https://${platformId}.api.riotgames.com/lol/summoner/v4/summoners/me`, accessToken);
}
export async function riotApiGet<T>(host: string, endpoint: string): Promise<T> {
  if (!/^(americas|europe|asia|sea|br1|eun1|euw1|jp1|kr|la1|la2|na1|oc1|tr1|ru|sg2|tw2|vn2)$/.test(host)) throw new Error("Riot routing host буруу байна.");
  return riotJson<T>(`https://${host}.api.riotgames.com${endpoint}`);
}
