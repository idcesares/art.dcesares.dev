// Runs in the trusted agent host, never in a PR job. See docs/gallery.md.
// Only this invocation's verified return value can authorize staging the YAML.
export default async function galleryConnector(tools, root, bucket, approval) {
  const hash = /^[0-9a-f]{64}$/;
  const production = bucket === "art-dcesares-masters";
  if (!production && bucket !== "art-dcesares-gallery-test")
    throw Error("Unexpected bucket");
  const limit = 3000000;
  const partSize = 750000;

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
  async function transfer(bucket, key, id, size, encoded) {
    const base =
      "/accounts/" + accountId + "/r2/buckets/" + bucket + "/objects";
    const path = base + "/" + key;
    async function verify(bytes) {
      // Cloudflare sometimes returns ASCII manifests as text even for octet-stream.
      if (typeof bytes === "string") bytes = new TextEncoder().encode(bytes);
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
      query: { prefix: key.endsWith(".png") ? id + "." : key },
    });
    const exists = listing.result.some((item) => item.key === key);
    if (
      key.endsWith(".png") &&
      (exists || encoded !== null) &&
      listing.result.some((item) => item.key === id + ".v1.manifest")
    )
      throw Error("Conflicting private master representations");
    if (!exists && encoded === null) return { missing: true };
    if (!exists) {
      const body = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      await verify(body);
      await cloudflare.request({
        method: "PUT",
        path,
        body,
        headers: {
          "Content-Type": key.endsWith(".png")
            ? "image/png"
            : "application/octet-stream",
        },
      });
    }
    const actual = await verify(
      await cloudflare.request({ method: "GET", path }),
    );
    return { bucket, key, actual, size, created: !exists };
  }

  async function cloud(code) {
    try {
      const result = await tools.mcp__codex_apps__cloudflare_execute({
        code,
        truncate: false,
      });
      if (!result.isError) return JSON.parse(result.content[0].text);
    } catch {
      // Requests may contain private image bytes.
    }
    throw Error("Connector request failed");
  }

  // The same bounded reader as protected CI requests one exact key at a time.
  // Only raw, non-echoing stdin carries binary payloads back to the checkout.
  if (approval === "pull") {
    const ids = JSON.parse(await local("node scripts/hydrate.ts --ids"));
    for (const id of ids) {
      if (typeof id !== "string" || !hash.test(id))
        throw Error("Invalid catalog digest");
      let session = await tools.exec_command({
        cmd:
          "stty raw -echo && timeout 7200 node scripts/hydrate.ts --bridge " +
          id,
        workdir: root,
        tty: true,
        yield_time_ms: 750,
      });
      let pending = "";
      while (session.session_id) {
        pending += session.output;
        let chars = "";
        if (pending.endsWith("\n")) {
          const key = pending.trim();
          pending = "";
          if (
            key !== id + ".png" &&
            key !== id + ".v1.manifest" &&
            !/^[a-f0-9]{64}\.part$/.test(key)
          )
            throw Error("Invalid object key");
          const maximum = key.endsWith(".part")
            ? partSize
            : key.endsWith(".manifest")
              ? 49152
              : limit;
          const file = await cloud(`async()=>{
            const key="${key}";
            const base="/accounts/"+accountId+"/r2/buckets/${bucket}/objects";
            if(key.endsWith(".manifest")){
              const list=await cloudflare.request({method:"GET",path:base,query:{prefix:key}});
              if(!list.result.some(item=>item.key===key))return {missing:true};
            }
            const raw=await cloudflare.request({method:"GET",path:base+"/"+key});
            const bytes=typeof raw==="string"?new TextEncoder().encode(raw):raw;
            if(!(bytes instanceof Uint8Array)||bytes.length>${maximum})return {invalid:true};
            return bytes;
          }`);
          if (file?.missing === true && key === id + ".v1.manifest")
            chars = "-\n";
          else {
            if (
              !Number.isSafeInteger(file?.byteLength) ||
              file.byteLength < 1 ||
              file.byteLength > maximum ||
              file.base64?.length !== Math.ceil(file.byteLength / 3) * 4 ||
              !/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)
            )
              throw Error(
                "Invalid private object. Use S3 for oversized legacy PNGs.",
              );
            chars = file.base64 + "\n";
          }
        }
        session = await tools.write_stdin({
          session_id: session.session_id,
          chars,
          yield_time_ms: 300,
        });
      }
      if (session.exit_code !== 0 || pending || session.output)
        throw Error("Master hydration failed");
    }
    return { cached: ids.length };
  }
  if (typeof approval !== "string" || !hash.test(approval))
    throw Error("Invalid approval");
  const stage = JSON.parse(
    await local("node scripts/gallery.ts stage --approve " + approval),
  );
  if (stage.digest !== approval) throw Error("Stale batch");
  for (const { id, bytes, layout } of stage.masters) {
    if (
      typeof id !== "string" ||
      !hash.test(id) ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      bytes > partSize * 640
    )
      throw Error("Invalid or oversized master. Maximum 480000000 bytes.");
    if (bytes > limit) {
      if (
        !Array.isArray(layout?.parts) ||
        layout.parts.length !== Math.ceil(bytes / partSize) ||
        layout.parts.some((h) => typeof h !== "string" || !hash.test(h)) ||
        !hash.test(layout.hash) ||
        !Number.isSafeInteger(layout.length) ||
        layout.length < 1 ||
        layout.length > 49152
      )
        throw Error("Invalid staged layout");
    } else if (layout) throw Error("Unexpected layout");
  }
  const verified = [];
  async function send(key, id, size, data) {
    if (
      data !== null &&
      (data.length !== Math.ceil(size / 3) * 4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(data))
    )
      throw Error("Truncated master");
    const code =
      "async()=>(" +
      transfer.toString() +
      ")(..." +
      JSON.stringify([bucket, key, id, size, data]) +
      ")";
    const proof = await cloud(code);
    if (data === null && proof?.missing === true) return false;
    if (
      proof?.actual !== id ||
      proof.bucket !== bucket ||
      proof.key !== key ||
      proof.size !== size
    )
      throw Error("Connector verification failed");
    verified.push(proof);
    return true;
  }
  for (const { id, bytes, layout } of stage.masters) {
    if (layout) {
      // An older S3 writer may already have stored these same bytes.
      if (await send(id + ".png", id, bytes, null)) continue;
      for (const [index, part] of layout.parts.entries()) {
        const encoded = await local(
          `node --input-type=module -e 'import {readPart} from "./scripts/master-layout.ts";process.stdout.write((await readPart("${id}",${index},"${part}")).toString("base64"))'`,
        );
        await send(
          part + ".part",
          part,
          Math.min(partSize, bytes - index * partSize),
          encoded,
        );
      }
      await send(
        id + ".v1.manifest",
        layout.hash,
        layout.length,
        layout.encoded,
      );
      continue;
    }
    let data = "";
    for (let i = 0; i < bytes; i += partSize) {
      data += await local(
        `node --input-type=module -e 'import {readMaster} from "./src/lib/masters.ts";process.stdout.write((await readMaster("${id}")).subarray(${i},${i + partSize}).toString("base64"))'`,
      );
    }
    await send(id + ".png", id, bytes, data);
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
