import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const appRoot = process.cwd();
const sourceDir = path.resolve(appRoot, "../.render-mongol-discord-source");
const outputDir = path.resolve(appRoot, "public/community-app");

console.log("Cloning MONGOL DISCORD web source...");
await rm(sourceDir, { recursive: true, force: true });
execFileSync(
  "git",
  ["clone", "--depth", "1", "https://github.com/batarivjikhbataa-maker/mongol-discord.git", sourceDir],
  { stdio: "inherit" },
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
