import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { resolve } from "node:path";

export function loadLocalEnvironment() {
  if (process.env.NODE_ENV === "production") return;

  const envFile = [resolve(process.cwd(), ".env.local"), resolve(process.cwd(), "../.env.local")]
    .find((path) => existsSync(path));
  if (envFile) loadEnvFile(envFile);
}
