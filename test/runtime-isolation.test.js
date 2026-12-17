import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditDir } from "../src/audit.js";
import { clientsPath } from "../src/clients.js";
import { policyPath } from "../src/policy.js";
import { tokensDir } from "../src/token-directory.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("test runtime isolation", () => {
  it("redirects all operator paths and bypasses the machine's encryption key", () => {
    const base = path.dirname(process.env.QBO_ENV_FILE);
    expect(base.startsWith(path.join(tmpdir(), "qbo-test-runtime-"))).toBe(true);
    expect(path.resolve(base)).not.toBe(path.resolve(ROOT));
    expect(homedir()).toBe(path.join(base, "home"));
    expect(process.env.USERPROFILE).toBe(homedir());
    expect(process.env.APPDATA).toBe(path.join(homedir(), "AppData", "Roaming"));
    expect(process.env.XDG_CONFIG_HOME).toBe(path.join(homedir(), ".config"));
    expect(policyPath()).toBe(path.join(base, "policy", "qbo-policy.json"));
    expect(clientsPath()).toBe(path.join(base, "clients.json"));
    expect(tokensDir()).toBe(path.join(base, "tokens"));
    expect(auditDir()).toBe(path.join(base, "audit-log"));
    expect(process.env.QBO_FILES_DIR).toBeUndefined();
    expect(process.env.QBO_TOKEN_KEY).toBe("a".repeat(64));
  });

  it("keeps child diagnostics isolated from operator-shaped files in cwd", async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), "qbo-dummy-operator-"));
    try {
      for (const dir of ["policy", "audit-log"]) await mkdir(path.join(cwd, dir));
      for (const name of [".env", "clients.json", "tokens.dummy.json", ".qbo-key", "qbo-policy.json", "policy/qbo-policy.json", "audit-log/audit-2000-01.jsonl"]) {
        await writeFile(path.join(cwd, name), name === ".env" ? "QBO_FILES_DIR=/operator-files\nQBO_DISABLE_WRITES=true\n" : "invalid dummy operator state");
      }
      const child = spawnSync(process.execPath, [path.join(ROOT, "src", "doctor.js"), "--json"], {
        cwd, env: { ...process.env }, encoding: "utf8", timeout: 5_000,
      });
      expect(child.error).toBeUndefined();
      const { results } = JSON.parse(child.stdout);
      expect(results.find((r) => r.check === "QBO_FILES_DIR").detail).toMatch(/No local-files fence is configured/);
      expect(results.find((r) => r.check === "Company authorizations").detail).toBe("No token files were found.");
      expect(results.find((r) => r.check === "QBO_TOKENS_DIR").detail).toBe(`Using ${tokensDir()}.`);
      expect(results.find((r) => r.check === "QBO_CLIENTS_FILE").detail).toBe(`Using ${clientsPath()}.`);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
});
