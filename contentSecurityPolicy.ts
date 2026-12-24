import type { Plugin } from "vite";

const CHARSET = '<meta charset="UTF-8" />';
const TURNSTILE = "https://challenges.cloudflare.com";

export function contentSecurityPolicy(supabaseUrl = ""): string {
  const url = supabaseUrl.trim();
  const connect = ["'self'", ...(url ? [new URL(url).origin] : [])];
  return [
    "default-src 'none'",
    `script-src 'self' ${TURNSTILE}`,
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connect.join(" ")}`,
    `frame-src ${TURNSTILE}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * GitHub Pages cannot send headers, so the policy ships as a <meta> tag. Build
 * only: the dev server needs inline scripts and styles for hot reload.
 */
export function contentSecurityPolicyPlugin(): Plugin {
  let policy = "";
  return {
    name: "content-security-policy",
    apply: "build",
    configResolved(config) {
      policy = contentSecurityPolicy(config.env.VITE_SUPABASE_URL);
    },
    transformIndexHtml(html) {
      // It only covers what comes after it, so it goes right behind the charset.
      if (!html.includes(CHARSET)) {
        throw new Error("index.html: charset meta not found, cannot add the CSP");
      }
      return html.replace(
        CHARSET,
        `${CHARSET}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
      );
    },
  };
}
