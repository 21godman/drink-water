// Only the app itself may call these functions from a browser. Update this list
// when the site moves to another address.
const ALLOWED_ORIGINS = new Set([
  "https://21godman.github.io",
  "http://localhost:5173", // npm run dev
  "http://localhost:4173", // npm run preview
]);

export function withCors(
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const response = request.method === "OPTIONS"
      ? new Response("ok")
      : await handler(request);
    response.headers.set("Vary", "Origin");
    const origin = request.headers.get("Origin");
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set(
        "Access-Control-Allow-Headers",
        "authorization, x-client-info, apikey, content-type",
      );
      response.headers.set(
        "Access-Control-Allow-Methods",
        "GET, POST, DELETE, OPTIONS",
      );
    }
    return response;
  };
}
