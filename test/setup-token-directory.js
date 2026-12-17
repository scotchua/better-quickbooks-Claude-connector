import { afterAll } from "vitest";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Runs before each test file's imports. Children inherit this environment too.
// Clear operator configuration before supplying isolated paths; individual tests
// may still explicitly exercise other settings or the pure default resolvers.
const original = { ...process.env };
for (const name of Object.keys(process.env)) {
  if (name.startsWith("QBO_")) delete process.env[name];
}
const directory = await mkdtemp(path.join(tmpdir(), "qbo-test-runtime-"));
const home = path.join(directory, "home");
const tokens = path.join(directory, "tokens");
await mkdir(home);
await mkdir(tokens);
Object.assign(process.env, {
  HOME: home,
  USERPROFILE: home,
  APPDATA: path.join(home, "AppData", "Roaming"),
  XDG_CONFIG_HOME: path.join(home, ".config"),
  QBO_ENV_FILE: path.join(directory, ".env"), // deliberately absent
  QBO_POLICY_FILE: path.join(directory, "policy", "qbo-policy.json"),
  QBO_CLIENTS_FILE: path.join(directory, "clients.json"),
  QBO_TOKENS_DIR: tokens,
  QBO_AUDIT_DIR: path.join(directory, "audit-log"),
  // No fence is the clean-checkout default. Tests needing one set a temp path.
  QBO_TOKEN_KEY: "a".repeat(64), // bypass Keychain, DPAPI and repo .qbo-key
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
  for (const name of Object.keys(process.env)) {
    if (!(name in original)) delete process.env[name];
  }
  Object.assign(process.env, original);
});
