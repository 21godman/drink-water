// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "../contentSecurityPolicy";

describe("Content Security Policy", () => {
  it("只允許連到自己和設定的 Supabase", () => {
    expect(contentSecurityPolicy(" https://ref.supabase.co/ ")).toContain(
      "connect-src 'self' https://ref.supabase.co;",
    );
    expect(contentSecurityPolicy("")).toContain("connect-src 'self';");
    expect(() => contentSecurityPolicy("not a url")).toThrow();
  });

  it("不放寬成允許行內程式或任意來源", () => {
    const policy = contentSecurityPolicy("https://ref.supabase.co");
    expect(policy).not.toMatch(/unsafe-|\*|https:(?!\/\/)/);
    expect(policy).toContain("default-src 'none'");
  });

  it("index.html 沒有會被擋下的行內程式、樣式或外部資源", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).not.toMatch(/\son\w+=|\sstyle=|<style|https?:\/\//);
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/);
  });
});
