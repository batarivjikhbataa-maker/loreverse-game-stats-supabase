// Optional Steam Web API helper — strictly for verified game stats lookup on Steam games.
// Steam OpenID authentication has been removed; LOREVERSE uses Supabase Auth.

export interface SteamClient {
  isConfigured(): boolean;
  get<T = unknown>(method: string, params?: Record<string, string>): Promise<T>;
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
    }
  };
}
