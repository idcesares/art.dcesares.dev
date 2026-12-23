import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { digest } from "../src/lib/masters.ts";

const source = readFileSync("scripts/gallery-connector.mjs", "utf8");
const connector = Function(source.replace("export default ", "return "))();
const approved = "1".repeat(64);
const data = Buffer.from("normalized private bytes");
const id = digest(data);
const bucket = "art-dcesares-gallery-test";

function fixture(options = { corrupt: "", size: data.length }) {
  const actions: string[] = [];
  let object: Uint8Array | undefined;
  let pending = "";
  const tools = {
    async write_stdin({
      session_id,
      chars,
    }: {
      session_id: number;
      chars: string;
    }) {
      expect(session_id).toBe(179);
      expect(chars).toBe("");
      return { exit_code: 0, output: pending };
    },
    async exec_command({ cmd }: { cmd: string }) {
      let result;
      if (cmd.includes("stage --approve " + approved)) {
        actions.push("stage");
        result = { digest: approved, masters: [{ id, bytes: options.size }] };
      } else if (cmd.includes("apply --approve " + approved)) {
        actions.push("apply");
        result = {
          status: "applied",
          storage: "local",
          digest: approved,
          files: ["example.yaml"],
        };
      } else if (cmd.includes(id)) {
        return { exit_code: 0, output: data.toString("base64") };
      } else throw Error("Unexpected command");
      const json = JSON.stringify(result);
      pending = json.slice(3);
      return { session_id: 179, output: json.slice(0, 3) };
    },
    async mcp__codex_apps__cloudflare_execute({ code }: { code: string }) {
      const request = async ({
        method,
        path,
        body,
        query,
      }: {
        method: string;
        path: string;
        body?: Uint8Array;
        query?: { prefix: string };
      }) => {
        const base = "/accounts/mock/r2/buckets/" + bucket + "/objects";
        if (query) {
          expect(query.prefix).toBe(id + ".png");
          expect(path).toBe(base);
          return { result: object ? [{ key: query.prefix }] : [] };
        }
        expect(path).toBe(base + "/" + id + ".png");
        actions.push(method);
        if (method === "PUT") {
          object = body;
          return { success: true };
        }
        if (options.corrupt === "get") return new Uint8Array([1]);
        return object;
      };
      const run = Function(
        "accountId",
        "cloudflare",
        "return " + code,
      )("mock", { request });
      const value = await run();
      return { content: [{ text: JSON.stringify(value) }] };
    },
  };
  return {
    actions,
    run: () => connector(tools, "/tmp/trial", bucket, approved),
  };
}

it("verifies live bytes before applying and reuses identical objects", async () => {
  const f = fixture();
  const receipt = await f.run();
  expect(receipt).toMatchObject({
    publishable: false,
    bucket,
    digest: approved,
  });
  expect(JSON.stringify(receipt)).not.toContain(data.toString("base64"));
  expect(f.actions).toEqual(["stage", "PUT", "GET", "apply"]);
  await f.run();
  expect(f.actions.slice(4)).toEqual(["stage", "GET", "apply"]);
});

it("blocks YAML on a corrupted fresh GET", async () => {
  const f = fixture({ corrupt: "get", size: data.length });
  await expect(f.run()).rejects.toThrow();
  await expect(f.run()).rejects.toThrow();
  expect(f.actions).toEqual(["stage", "PUT", "GET", "stage", "GET"]);
});

it("stops oversized batches before contacting R2", async () => {
  const f = fixture({ corrupt: "", size: 3_145_728 });
  await expect(f.run()).rejects.toThrow(/S3/);
  expect(f.actions).toEqual(["stage"]);
});

it("retrieves private catalog bytes through a non-echoing session", async () => {
  let sent = "";
  const tools = {
    async exec_command({ cmd }: { cmd: string }) {
      if (cmd.includes("--ids"))
        return { exit_code: 0, output: JSON.stringify([id]) };
      expect(cmd).toContain("stty raw -echo");
      expect(cmd).toContain("--cache " + id);
      expect(cmd).not.toContain(data.toString("base64"));
      return { output: "READY", session_id: 42 };
    },
    async mcp__codex_apps__cloudflare_execute({ code }: { code: string }) {
      expect(code).toContain(id);
      expect(code).toContain(bucket);
      expect(code).not.toMatch(/PUT|DELETE/);
      return {
        content: [
          {
            text: JSON.stringify({
              byteLength: data.length,
              base64: data.toString("base64"),
            }),
          },
        ],
      };
    },
    async write_stdin({ chars }: { chars: string }) {
      sent = chars;
      return { exit_code: 0 };
    },
  };
  expect(await connector(tools, "/tmp/trial", bucket, "pull")).toEqual({
    cached: 1,
  });
  expect(sent).toBe(data.toString("base64"));
});
