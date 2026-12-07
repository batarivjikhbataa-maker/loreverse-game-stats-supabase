import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const appRoot = process.cwd();
const sourceDir = path.resolve(appRoot, "../.render-mongol-discord-source");
const outputDir = path.resolve(appRoot, "public/community-app");
const token = process.env.MONGOL_DISCORD_GITHUB_TOKEN;

if (!token) {
  if (process.env.GITHUB_ACTIONS === "true") {
    console.warn("Skipping private MONGOL DISCORD export in GitHub Actions; Render requires MONGOL_DISCORD_GITHUB_TOKEN.");
    process.exit(0);
  }
  throw new Error("MONGOL_DISCORD_GITHUB_TOKEN is required to clone the private MONGOL DISCORD repository. Add a read-only GitHub token to the Render service environment.");
}

console.log("Cloning private MONGOL DISCORD web source...");
await rm(sourceDir, { recursive: true, force: true });
const gitEnv = {
  ...process.env,
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
  GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`,
};
execFileSync(
  "git",
  ["clone", "--depth", "1", "https://github.com/batarivjikhbataa-maker/mongol-discord.git", sourceDir],
  { env: gitEnv, stdio: "inherit" },
);

const appConfigPath = path.join(sourceDir, "app.json");
const appConfig = JSON.parse(await readFile(appConfigPath, "utf8"));
appConfig.expo ??= {};
appConfig.expo.experiments = {
  ...(appConfig.expo.experiments ?? {}),
  baseUrl: "/community-app",
};
await writeFile(appConfigPath, JSON.stringify(appConfig, null, 2) + "\n");

console.log("Installing MONGOL DISCORD web dependencies...");
execFileSync(
  "npm",
  ["install", "--legacy-peer-deps", "--no-audit", "--no-fund"],
  { cwd: sourceDir, stdio: "inherit" },
);

console.log("Exporting MONGOL DISCORD for web at /community-app/...");
execFileSync("npm", ["run", "build:web"], {
  cwd: sourceDir,
  stdio: "inherit",
});

console.log("Publishing MONGOL DISCORD static files...");
await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
await cp(path.join(sourceDir, "dist"), outputDir, { recursive: true });

console.log("MONGOL DISCORD web demo copied to public/community-app.");
