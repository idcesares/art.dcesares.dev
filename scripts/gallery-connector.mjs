// Runs in the trusted agent host, never in a PR job. See docs/gallery.md.
// Only this invocation's verified return value can authorize staging the YAML.
export default async function galleryConnector(tools, root, bucket, approval) {
  const hash = /^[0-9a-f]{64}$/;
  const production = bucket === "art-dcesares-masters";
  if (!production && bucket !== "art-dcesares-gallery-test")
    throw Error("Unexpected bucket");
  const limit = 3000000;

  async function finish(result) {
    let output = result.output;
    while (result.session_id) {
      result = await tools.write_stdin({
        session_id: result.session_id,
        chars: "",
        yield_time_ms: 30000,
        max_output_tokens: 1000000,
      });
      output += result.output;
    }
    if (result.exit_code !== 0) throw Error("Private gallery command failed");
    return output;
  }

  async function local(cmd) {
    const result = await tools.exec_command({
      cmd,
      workdir: root,
      max_output_tokens: 1000000,
      yield_time_ms: 30000,
    });
    return finish(result);
  }

  // This function runs inside the connector. Never echo inputs or response bodies.
  async function transfer(bucket, id, size, encoded) {
    const key = id + ".png";
    const base =
      "/accounts/" + accountId + "/r2/buckets/" + bucket + "/objects";
    const path = base + "/" + key;
    async function verify(bytes) {
      if (!(bytes instanceof Uint8Array) || bytes.length !== size)
        throw Error("Invalid master length");
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const actual = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (actual !== id) throw Error("Invalid master digest");
      return actual;
    }
    const listing = await cloudflare.request({
      method: "GET",
      path: base,
      query: { prefix: key },
    });
    const exists = listing.result.some((item) => item.key === key);
    if (!exists) {
      const body = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      await verify(body);
      await cloudflare.request({
        method: "PUT",
        path,
        body,
        headers: { "Content-Type": "image/png" },
      });
    }
    const actual = await verify(
      await cloudflare.request({ method: "GET", path }),
    );
    return { bucket, key, actual, size, created: !exists };
  }

  // Hydrate a fresh checkout without copying bytes into command arguments.
  // hydrate.ts validates membership and rehashes the decoded bytes before caching.
  if (approval === "pull") {
    const ids = JSON.parse(await local("node scripts/hydrate.ts --ids"));
    for (const id of ids) {
      if (typeof id !== "string" || !hash.test(id))
        throw Error("Invalid catalog digest");
      const code = `async()=> {
        const path="/accounts/"+accountId+"/r2/buckets/${bucket}/objects/${id}.png";
        const bytes=await cloudflare.request({method:"GET",path});
        return bytes.length <= ${limit} ? bytes : null;
      }`;
      let file;
      try {
        const result = await tools.mcp__codex_apps__cloudflare_execute({
          code,
          truncate: false,
        });
        if (!result.isError) file = JSON.parse(result.content[0].text);
      } catch {
        // Never echo binary data or transport errors.
      }
      if (
        !file ||
        !Number.isSafeInteger(file.byteLength) ||
        file.byteLength < 1 ||
        file.byteLength > limit ||
        file.base64?.length !== Math.ceil(file.byteLength / 3) * 4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)
      )
        throw Error("Cannot retrieve master. Use read-only S3 hydration.");
      const session = await tools.exec_command({
        cmd:
          "set -o pipefail; stty raw -echo && printf READY && timeout 60 head -c " +
          file.base64.length +
          " | base64 -d | node scripts/hydrate.ts --cache " +
          id,
        workdir: root,
        tty: true,
        yield_time_ms: 500,
      });
      if (session.output !== "READY" || !session.session_id)
        throw Error("Private input session unavailable");
      const saved = await tools.write_stdin({
        session_id: session.session_id,
        chars: file.base64,
        yield_time_ms: 10000,
      });
      await finish(saved);
    }
    return { cached: ids.length };
  }

  if (typeof approval !== "string" || !hash.test(approval))
    throw Error("Invalid approval");
  const stage = JSON.parse(
    await local("node scripts/gallery.ts stage --approve " + approval),
  );
  if (stage.digest !== approval) throw Error("Stale batch");
  for (const { id, bytes } of stage.masters) {
    if (
      typeof id !== "string" ||
      !hash.test(id) ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      bytes > limit
    )
      throw Error("Invalid or oversized master. Use scoped S3 instead.");
  }
  const verified = [];
  for (const { id, bytes } of stage.masters) {
    // Read only digest-checked PNG bytes. Keep each local response below 1 MiB.
    let data = "";
    for (let i = 0; i < bytes; i += 600000) {
      data += await local(
        'node --input-type=module -e \'import {readMaster} from "./src/lib/masters.ts";' +
          'process.stdout.write((await readMaster("' +
          id +
          '")).subarray(' +
          i +
          "," +
          (i + 600000) +
          ').toString("base64"))\'',
      );
    }
    if (
      data.length !== Math.ceil(bytes / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
    )
      throw Error("Truncated master");
    const code =
      "async()=>(" +
      transfer.toString() +
      ")(..." +
      JSON.stringify([bucket, id, bytes, data]) +
      ")";
    let proof;
    try {
      const response = await tools.mcp__codex_apps__cloudflare_execute({
        code,
        truncate: false,
      });
      if (!response.isError) proof = JSON.parse(response.content[0].text);
    } catch {
      // Underlying errors may include request data.
    }
    if (
      proof?.actual !== id ||
      proof.bucket !== bucket ||
      proof.key !== id + ".png" ||
      proof.size !== bytes
    )
      throw Error(
        "Connector verification failed. Check private R2 access and retry.",
      );
    verified.push(proof);
  }
  const result = JSON.parse(
    await local("node scripts/gallery.ts apply --approve " + approval),
  );
  if (
    result.digest !== approval ||
    result.status !== "applied" ||
    result.storage !== "local"
  )
    throw Error("Unexpected local application. Review the checkout.");
  return {
    storage: "connector",
    bucket,
    digest: approval,
    verified,
    files: result.files,
    publishable: production,
  };
}
