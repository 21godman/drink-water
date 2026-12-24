// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { withCors } from "../supabase/functions/_shared/cors";
import { errorResponse, jsonResponse } from "../supabase/functions/_shared/http";

const call = (method: string, origin?: string, handler = vi.fn(async () => jsonResponse({ ok: true }))) =>
  withCors(handler)(new Request("https://project.example/functions/v1/x", {
    method, headers: origin ? { Origin: origin } : {},
  }));

describe("Edge Function CORS", () => {
  it.each(["https://21godman.github.io", "http://localhost:5173", "http://localhost:4173"])(
    "允許自己的網站 %s，包含預檢與錯誤回應", async (origin) => {
      const handler = vi.fn(async () => errorResponse("invalid", "x", 400));
      const preflight = await call("OPTIONS", origin, handler);
      expect(handler).not.toHaveBeenCalled();
      expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(origin);
      expect(preflight.headers.get("Access-Control-Allow-Methods")).toContain("DELETE");
      expect(preflight.headers.get("Access-Control-Allow-Headers")).not.toContain("x-cron-secret");
      const failed = await call("POST", origin, handler);
      expect(failed.status).toBe(400);
      expect(failed.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    },
  );

  it.each(["https://evil.example", "https://21godman.github.io.evil.example", "http://21godman.github.io", "null", undefined])(
    "不允許其他來源 %s", async (origin) => {
      for (const method of ["OPTIONS", "POST"]) {
        const response = await call(method, origin);
        expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
        expect(response.headers.get("Vary")).toBe("Origin");
      }
    },
  );
});
