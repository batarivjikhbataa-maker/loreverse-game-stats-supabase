import dotenv from "dotenv";
import path from "node:path";
import { createServer } from "node:http";
import { attachTengerCommunity } from "./community-tenger/server.js";
import { createApp } from "./app.js";
import { logSupabaseStartupDiagnostics } from "./supabase.js";

// Load package .env and repo-root .env as fallbacks without overwriting injected runtime Secrets
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT is invalid");
}

logSupabaseStartupDiagnostics();

const app = createApp();
const server = createServer(app);
await attachTengerCommunity(app, server);
server.listen(port, "0.0.0.0", () => {
  console.log(`LOREVERSE GAME listening at http://0.0.0.0:${port}`);
});
