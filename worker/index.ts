import { evaluateMediaRequest } from "./media-guard";

interface R2ObjectBodyLike {
  body: ReadableStream;
  httpEtag?: string;
}

interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
}

interface AssetsBindingLike {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBindingLike;
  PHOTOS_BUCKET: R2BucketLike;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

interface CacheStorageLike {
  default: Cache;
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContextLike,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/media/")) {
      return env.ASSETS.fetch(request);
    }

    const decision = evaluateMediaRequest(request, url.origin);
    if (!decision.allowed) {
      return new Response("Forbidden", {
        status: decision.status,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // Check Cloudflare Edge Cache keyed strictly by the R2 object path
    const cache = (caches as unknown as CacheStorageLike).default;
    const cacheKey = new Request(`${url.origin}/__r2_cache/${decision.objectKey}`, {
      method: "GET",
    });

    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }

    const object = await env.PHOTOS_BUCKET.get(decision.objectKey);
    if (!object) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const headers = new Headers();
    headers.set("Content-Type", decision.contentType);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("Content-Disposition", "inline");
    headers.set("X-Robots-Tag", "noimageindex, noarchive");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Vary", "Sec-Fetch-Site, Sec-Fetch-Dest");
    if (object.httpEtag) {
      headers.set("ETag", object.httpEtag);
    }

    const response = new Response(
      request.method === "HEAD" ? null : object.body,
      { status: 200, headers },
    );

    if (request.method === "GET") {
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
    }

    return response;
  },
};
