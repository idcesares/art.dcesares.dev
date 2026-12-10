export type MediaGuardResult =
  | { allowed: true; objectKey: string; contentType: string }
  | { allowed: false; status: 400 | 403 | 405 };

const OPAQUE_KEY_RE = /^([a-f0-9]{16})\.(avif|webp)$/;
const OG_KEY_RE = /^([a-f0-9]{16})\.webp$/;

export function evaluateMediaRequest(
  request: Request,
  allowedOrigin: string,
): MediaGuardResult {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return { allowed: false, status: 405 };
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  // Modest Open Graph social preview card (/media/og/<hash>.webp)
  if (pathname.startsWith("/media/og/")) {
    const filename = pathname.slice("/media/og/".length);
    if (!OG_KEY_RE.test(filename)) {
      return { allowed: false, status: 400 };
    }
    return {
      allowed: true,
      objectKey: `og-${filename}`,
      contentType: "image/webp",
    };
  }

  if (!pathname.startsWith("/media/")) {
    return { allowed: false, status: 400 };
  }

  const filename = pathname.slice("/media/".length);
  const match = OPAQUE_KEY_RE.exec(filename);
  if (!match) {
    return { allowed: false, status: 400 };
  }

  const fetchSite = request.headers.get("Sec-Fetch-Site")?.toLowerCase();
  const fetchDest = request.headers.get("Sec-Fetch-Dest")?.toLowerCase();
  const referer = request.headers.get("Referer");

  // Block direct tab opens (Sec-Fetch-Dest: document) and cross-site hotlinking
  const isSameOriginFetch = fetchSite === "same-origin";
  const isImageDest = fetchDest === "image";

  // Fallback for legacy browsers lacking Sec-Fetch-* headers
  const hasNoFetchMetadata = !fetchSite && !fetchDest;
  const normalizedOrigin = allowedOrigin.replace(/\/+$/, "");
  const hasValidReferer =
    typeof referer === "string" &&
    (referer === normalizedOrigin || referer.startsWith(`${normalizedOrigin}/`));

  const allowed =
    (isSameOriginFetch && isImageDest) || (hasNoFetchMetadata && hasValidReferer);

  if (!allowed) {
    return { allowed: false, status: 403 };
  }

  const ext = match[2];
  return {
    allowed: true,
    objectKey: filename,
    contentType: ext === "avif" ? "image/avif" : "image/webp",
  };
}
