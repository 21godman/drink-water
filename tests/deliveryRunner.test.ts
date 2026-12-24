import { afterEach, describe, expect, it, vi } from "vitest";
import {
  processDeliveries,
  PUSH_TIMEOUT_MS,
  withDeadline,
  type Delivery,
} from "../supabase/functions/_shared/delivery-runner";

const delivery: Delivery = {
  delivery_id: 1, endpoint: "https://fcm.googleapis.com/fcm/send/device", p256dh: "key",
  auth: "auth", attempt_count: 1, language: "zh-TW",
};
function operations() {
  return {
    begin: vi.fn().mockResolvedValue(true),
    send: vi.fn().mockResolvedValue({ statusCode: 201 }),
    finish: vi.fn().mockResolvedValue(undefined),
    reportError: vi.fn(),
  };
}

describe("one-attempt notification delivery", () => {
  it("關閉、過期或已開始的工作不會送出", async () => {
    const ops = operations();
    ops.begin.mockResolvedValue(false);
    const result = await processDeliveries([delivery], ops);
    expect(result.skipped).toBe(1);
    expect(ops.send).not.toHaveBeenCalled();
    expect(ops.finish).not.toHaveBeenCalled();
  });

  it.each([new Error("timeout"), Object.assign(new Error("unavailable"), { statusCode: 503 })])(
    "失敗只記錄一次，並繼續處理下一個工作：%s", async error => {
      const ops = operations();
      ops.send.mockRejectedValueOnce(error);
      const result = await processDeliveries([delivery, { ...delivery, delivery_id: 2 }], ops);
      expect(result).toMatchObject({ sent: 1, failed: 1 });
      expect(ops.send).toHaveBeenCalledTimes(2);
      expect(ops.finish.mock.calls[0]).toEqual([1, expect.objectContaining({ success: false, permanent: false })]);
    },
  );

  it("送出成功但保存失敗，不會改記成推播失敗或重送", async () => {
    const ops = operations();
    ops.finish.mockRejectedValue(new Error("database unavailable"));
    const result = await processDeliveries([delivery], ops);
    expect(result).toMatchObject({ sent: 1, failed: 0, finishErrors: 1 });
    expect(ops.send).toHaveBeenCalledTimes(1);
    expect(ops.finish).toHaveBeenCalledTimes(1);
    expect(ops.finish).toHaveBeenCalledWith(1, expect.objectContaining({ success: true, statusCode: 201 }));
    expect(ops.reportError).toHaveBeenCalledTimes(1);
  });

  it.each([404, 410])("失效訂閱 %s 標為永久失敗", async statusCode => {
    const ops = operations();
    ops.send.mockRejectedValue({ statusCode, message: "expired" });
    await processDeliveries([delivery], ops);
    expect(ops.finish).toHaveBeenCalledWith(1, expect.objectContaining({ permanent: true, statusCode }));
  });

  it("送出前查核失敗時不送，保存查核錯誤", async () => {
    const ops = operations();
    ops.begin.mockRejectedValue(new Error("check unavailable"));
    await processDeliveries([delivery], ops);
    expect(ops.send).not.toHaveBeenCalled();
    expect(ops.finish).toHaveBeenCalledWith(1, expect.objectContaining({ success: false, message: "check unavailable" }));
  });

  it("舊資料裡不是推播服務的網址不會連線，只記錄失敗", async () => {
    const ops = operations();
    const result = await processDeliveries(
      [{ ...delivery, endpoint: "https://attacker.example/x" }, { ...delivery, delivery_id: 2 }], ops,
    );
    expect(result).toMatchObject({ sent: 1, failed: 1 });
    expect(ops.send).toHaveBeenCalledTimes(1);
    expect(ops.finish).toHaveBeenCalledWith(1, expect.objectContaining({
      success: false, permanent: false, message: "push_endpoint_not_allowed",
    }));
  });
});

describe("slow push endpoints", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("沒有回應的網址到時限就算失敗", async () => {
    vi.useFakeTimers();
    const ops = operations();
    ops.send.mockReturnValue(new Promise(() => undefined));
    const running = processDeliveries([delivery], ops);
    await vi.advanceTimersByTimeAsync(PUSH_TIMEOUT_MS);
    expect(await running).toMatchObject({ sent: 0, failed: 1 });
    expect(ops.finish).toHaveBeenCalledWith(1, expect.objectContaining({ message: "push_deadline_exceeded" }));
  });

  it("99 個卡住的網址不會讓最後一個人超過兩分鐘期限", async () => {
    vi.useFakeTimers();
    const startedAt = Date.now();
    const ops = operations();
    ops.begin.mockImplementation(async () => Date.now() - startedAt <= 120_000);
    ops.send.mockImplementation((item: Delivery) => item.delivery_id === 100
      ? Promise.resolve({ statusCode: 201 })
      : new Promise(() => undefined));
    const batch = Array.from({ length: 100 }, (_, index) => ({ ...delivery, delivery_id: index + 1 }));
    const running = processDeliveries(batch, ops);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await running).toMatchObject({ claimed: 100, sent: 1, failed: 99, skipped: 0 });
  });

  it("準時完成時回傳結果並清掉計時器", async () => {
    vi.useFakeTimers();
    await expect(withDeadline(Promise.resolve("ok"))).resolves.toBe("ok");
    expect(vi.getTimerCount()).toBe(0);
  });
});
