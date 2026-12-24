import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const code = readFileSync("public/push-handler.js", "utf8");
const scope = "https://app.example/drink-water/";

type Handler = (event: Record<string, unknown>) => void;

function loadWorker(windows: Array<Record<string, unknown>> = []) {
  const handlers: Record<string, Handler> = {};
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const self = {
    addEventListener: (name: string, handler: Handler) => { handlers[name] = handler; },
    registration: { scope, showNotification },
    clients: { matchAll: vi.fn().mockResolvedValue(windows), openWindow },
  };
  new Function("self", code)(self);

  const run = async (name: string, event: Record<string, unknown>) => {
    let task: unknown;
    handlers[name]({ ...event, waitUntil: (value: unknown) => { task = value; } });
    await task;
  };
  return {
    showNotification,
    openWindow,
    push: (payload: unknown) => run("push", { data: { json: () => payload } }),
    click: (url: unknown) => run("notificationclick", {
      notification: { close: vi.fn(), data: { url } },
    }),
  };
}

describe("push-handler", () => {
  it.each([
    ["./", scope],
    [undefined, scope],
    ["./?from=push", `${scope}?from=push`],
    ["https://evil.example/", scope],
    ["//evil.example/drink-water/", scope],
    ["javascript:alert(1)", scope],
    ["../holdem/", scope],
    ["https://app.example/drink-water-evil/", scope],
    ["https://[", scope],
    [42, scope + "42"],
  ])("通知網址 %s 只會留在自己的 App", async (url, expected) => {
    const worker = loadWorker();
    await worker.push({ title: "t", body: "b", url });
    expect(worker.showNotification.mock.calls[0][1].data).toEqual({ url: expected });
    await worker.click(url);
    expect(worker.openWindow).toHaveBeenCalledWith(expected);
  });

  it("只切換到自己的視窗，不動同網域的其他網站", async () => {
    const other = { url: "https://app.example/holdem/", navigate: vi.fn(), focus: vi.fn() };
    const own = { url: scope, navigate: vi.fn().mockResolvedValue(null), focus: vi.fn() };
    const worker = loadWorker([other, own]);
    await worker.click("./");
    expect(other.navigate).not.toHaveBeenCalled();
    expect(other.focus).not.toHaveBeenCalled();
    expect(own.focus).toHaveBeenCalledTimes(1);
    expect(worker.openWindow).not.toHaveBeenCalled();
  });

  it("視窗拒絕導向時仍會切換過去", async () => {
    const own = { url: scope, navigate: vi.fn().mockRejectedValue(new TypeError("not controlled")), focus: vi.fn() };
    await loadWorker([own]).click("./");
    expect(own.focus).toHaveBeenCalledTimes(1);
  });
});
