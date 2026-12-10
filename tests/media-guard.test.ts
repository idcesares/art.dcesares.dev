import { describe, expect, it } from "vitest";
import { evaluateMediaRequest } from "../worker/media-guard";

const ORIGIN = "https://art.dcesares.dev";

function makeReq(
  pathname: string,
  headers: Record<string, string> = {},
  method = "GET",
): Request {
  return new Request(`${ORIGIN}${pathname}`, { method, headers });
}

describe("evaluateMediaRequest", () => {
  it("allows same-origin browser image requests for valid opaque keys", () => {
    const res = evaluateMediaRequest(
      makeReq("/media/a9f3e2c18b407d12.avif", {
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-Dest": "image",
      }),
      ORIGIN,
    );
    expect(res).toEqual({
      allowed: true,
      objectKey: "a9f3e2c18b407d12.avif",
      contentType: "image/avif",
    });
  });

  it("blocks direct navigation (opening copied URL in a new browser tab)", () => {
    const res = evaluateMediaRequest(
      makeReq("/media/a9f3e2c18b407d12.avif", {
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-Dest": "document",
      }),
      ORIGIN,
    );
    expect(res).toEqual({ allowed: false, status: 403 });
  });

  it("blocks cross-site hotlinking from external domains", () => {
    const res = evaluateMediaRequest(
      makeReq("/media/a9f3e2c18b407d12.webp", {
        "Sec-Fetch-Site": "cross-site",
        "Sec-Fetch-Dest": "image",
        Referer: "https://evil.example.com/",
      }),
      ORIGIN,
    );
    expect(res).toEqual({ allowed: false, status: 403 });
  });

  it("blocks bare curl/wget requests with no browser fetch headers", () => {
    const res = evaluateMediaRequest(
      makeReq("/media/a9f3e2c18b407d12.avif"),
      ORIGIN,
    );
    expect(res).toEqual({ allowed: false, status: 403 });
  });

  it("rejects non-opaque or path-traversal keys with 400", () => {
    const res = evaluateMediaRequest(
      makeReq("/media/../secret.jpg", {
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-Dest": "image",
      }),
      ORIGIN,
    );
    expect(res).toEqual({ allowed: false, status: 400 });
  });

  it("allows /media/og/ social preview cards without Sec-Fetch headers", () => {
    const res = evaluateMediaRequest(
      makeReq("/media/og/a9f3e2c18b407d12.webp"),
      ORIGIN,
    );
    expect(res).toEqual({
      allowed: true,
      objectKey: "og-a9f3e2c18b407d12.webp",
      contentType: "image/webp",
    });
  });
});
