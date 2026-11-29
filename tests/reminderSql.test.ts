// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const sql = (name: string) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");
const userId = "00000000-0000-0000-0000-000000000001";
const otherId = "00000000-0000-0000-0000-000000000002";
const subscriptionId = "10000000-0000-0000-0000-000000000001";
let db: PGlite;
let migratedStatuses: Array<{ status: string; error_message: string }>;

async function seed() {
  await db.exec(`
    insert into auth.users(id) values ('${userId}'), ('${otherId}');
    insert into public.members(user_id, role) values ('${userId}', 'member'), ('${otherId}', 'member');
    insert into public.reminder_preferences(user_id, enabled, start_time, end_time, interval_minutes, time_zone, next_reminder_at)
      values ('${userId}', true, '00:00', '23:30', 30, 'UTC', now());
    insert into public.push_subscriptions(id, user_id, endpoint, p256dh, auth, language)
      values ('${subscriptionId}', '${userId}', 'https://push.example.test/device', 'key', 'auth', 'th');
  `);
}
async function claim(time?: string) {
  const result = time
    ? await db.query<{ delivery_id: number; language: string }>("select * from public.claim_due_deliveries($1::timestamptz, 100)", [time])
    : await db.query<{ delivery_id: number; language: string }>("select * from public.claim_due_deliveries(now(), 100)");
  return result.rows;
}
async function begin(id: number) {
  return (await db.query<{ allowed: boolean }>("select public.begin_notification_delivery($1) as allowed", [id])).rows[0].allowed;
}
async function finish(id: number, success = false, permanent = false) {
  await db.query("select public.finish_notification_delivery($1, $2, $3, $4, $5)",
    [id, success, permanent, success ? 201 : permanent ? 410 : 503, success ? null : "test_send_failed"]);
}
async function disable() {
  await db.query("select public.upsert_reminder_preferences($1, false, '00:00', '23:30', 30, 'UTC')", [userId]);
}

beforeAll(async () => {
  db = new PGlite();
  // Only Supabase platform scaffolding is stubbed. Tables, policies and all
  // reminder functions below are loaded from the actual migration files.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
  `);
  const base = sql("202607260001_invite_push_reminders.sql");
  await db.exec(base.slice(base.indexOf("create schema if not exists private"), base.indexOf("create or replace function private.new_plain_invite_code")));
  await db.exec(base.slice(base.indexOf("create or replace function public.next_reminder_after"), base.indexOf("create or replace function private.configure_reminder_cron")));
  await db.exec(sql("20260901144050_localize_push_notifications.sql"));
  await seed();
  await db.exec(`
    insert into public.notification_deliveries(user_id, subscription_id, scheduled_for, status, attempt_count)
    values ('${userId}', '${subscriptionId}', now() - interval '30 minutes', 'pending', 1),
           ('${userId}', '${subscriptionId}', now() - interval '60 minutes', 'processing', 2);
  `);
  await db.exec(sql("20260906113552_stop_reminder_retries.sql"));
  migratedStatuses = (await db.query<{ status: string; error_message: string }>("select status, error_message from public.notification_deliveries")).rows;
  await db.exec("truncate auth.users cascade");
}, 30_000);
beforeEach(async () => { await db.exec("begin"); await seed(); });
afterEach(async () => { await db.exec("rollback"); });
afterAll(async () => { await db?.close(); });

describe("reminder SQL migrations", () => {
  it("更新時結束舊的待重試工作", () => {
    expect(migratedStatuses).toEqual([
      { status: "failed", error_message: "retry_policy_removed" },
      { status: "failed", error_message: "retry_policy_removed" },
    ]);
  });

  it("同時段只領取一次，開始發送也只能成功一次，保留通知語言", async () => {
    const deliveries = await claim();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].language).toBe("th");
    expect(await claim()).toEqual([]);
    expect(await begin(deliveries[0].delivery_id)).toBe(true);
    expect(await begin(deliveries[0].delivery_id)).toBe(false);
    await finish(deliveries[0].delivery_id, true);
    expect((await db.query("select status, attempt_count from public.notification_deliveries")).rows)
      .toEqual([{ status: "sent", attempt_count: 1 }]);
  });

  it("失敗不重試，下一個正常時段仍能領取", async () => {
    const [delivery] = await claim();
    expect(await begin(delivery.delivery_id)).toBe(true);
    await finish(delivery.delivery_id);
    expect(await claim()).toEqual([]);
    const [{ next_time }] = (await db.query<{ next_time: string }>("select next_reminder_at::text as next_time from public.reminder_preferences")).rows;
    const next = await claim(next_time);
    expect(next).toHaveLength(1);
    expect(next[0].delivery_id).not.toBe(delivery.delivery_id);
    expect((await db.query("select status, error_message from public.notification_deliveries where id = $1", [delivery.delivery_id])).rows)
      .toEqual([{ status: "failed", error_message: "test_send_failed" }]);
  });

  it("領取後關閉提醒，取消工作；重開也不補送", async () => {
    const [delivery] = await claim();
    await disable();
    expect(await begin(delivery.delivery_id)).toBe(false);
    await db.exec("update public.reminder_preferences set enabled = true");
    expect(await begin(delivery.delivery_id)).toBe(false);
    expect(await claim()).toEqual([]);
  });

  it("關閉前尚未領取的工作也會取消", async () => {
    await db.exec(`insert into public.notification_deliveries(user_id, subscription_id, scheduled_for)
      values ('${userId}', '${subscriptionId}', now())`);
    await disable();
    expect(await claim()).toEqual([]);
    expect((await db.query("select status from public.notification_deliveries")).rows).toEqual([{ status: "failed" }]);
  });

  it.each(["member", "subscription", "ownership"])("送出前再次驗證 %s", async kind => {
    const [delivery] = await claim();
    if (kind === "member") await db.exec("update public.members set revoked_at = now()");
    if (kind === "subscription") await db.exec("update public.push_subscriptions set disabled_at = now()");
    if (kind === "ownership") await db.query("update public.push_subscriptions set user_id = $1", [otherId]);
    expect(await begin(delivery.delivery_id)).toBe(false);
    expect(await claim()).toEqual([]);
  });

  it("領取前已撤銷成員或停用訂閱，不會產生通知", async () => {
    await db.exec("update public.members set revoked_at = now()");
    expect(await claim()).toEqual([]);
    await db.exec("update public.members set revoked_at = null; update public.push_subscriptions set disabled_at = now()");
    expect(await claim()).toEqual([]);
  });

  it("超過兩分鐘的時段略過；已領取但過期的工作也不能送", async () => {
    await db.exec("update public.reminder_preferences set next_reminder_at = now() - interval '3 minutes'");
    expect(await claim()).toEqual([]);
    await db.exec("update public.reminder_preferences set next_reminder_at = now()");
    const [delivery] = await claim();
    await db.exec("update public.notification_deliveries set scheduled_for = now() - interval '3 minutes'");
    expect(await begin(delivery.delivery_id)).toBe(false);
  });

  it("執行中斷後不再領取，留下失敗原因", async () => {
    const [delivery] = await claim();
    await begin(delivery.delivery_id);
    await db.exec("update public.notification_deliveries set locked_at = now() - interval '6 minutes'");
    expect(await claim()).toEqual([]);
    expect((await db.query("select status, error_message, attempt_count from public.notification_deliveries")).rows)
      .toEqual([{ status: "failed", error_message: "attempt_not_retried", attempt_count: 1 }]);
  });

  it("解除裝置同時取消尚未送出的工作", async () => {
    const [delivery] = await claim();
    await db.query("select public.disable_push_subscriptions($1)", [userId]);
    expect(await begin(delivery.delivery_id)).toBe(false);
    expect((await db.query("select enabled from public.reminder_preferences")).rows).toEqual([{ enabled: false }]);
  });

  it("404／410 永久停用訂閱，之後不再排給該訂閱", async () => {
    const [delivery] = await claim();
    await begin(delivery.delivery_id);
    await finish(delivery.delivery_id, false, true);
    expect((await db.query("select disabled_at is not null as disabled from public.push_subscriptions")).rows)
      .toEqual([{ disabled: true }]);
    await db.exec("update public.reminder_preferences set next_reminder_at = now() + interval '30 minutes'");
    expect(await claim(new Date(Date.now() + 30 * 60_000).toISOString())).toEqual([]);
  });

  it("成功後重複的失敗回報不能推翻已送出結果", async () => {
    const [delivery] = await claim();
    await begin(delivery.delivery_id);
    await finish(delivery.delivery_id, true);
    await finish(delivery.delivery_id, false, true);
    expect((await db.query("select status from public.notification_deliveries")).rows).toEqual([{ status: "sent" }]);
    expect((await db.query("select disabled_at from public.push_subscriptions")).rows).toEqual([{ disabled_at: null }]);
  });

  it("已開始送出的通知可記錄結果，但關閉後不再新增通知", async () => {
    const [delivery] = await claim();
    await begin(delivery.delivery_id);
    await disable();
    await finish(delivery.delivery_id, true);
    expect((await db.query("select status from public.notification_deliveries")).rows).toEqual([{ status: "sent" }]);
    expect(await claim()).toEqual([]);
  });

  it.each([30, 60, 90])("保留 %s 分鐘的正常提醒時段", async minutes => {
    const [{ next_time }] = (await db.query<{ next_time: string }>(
      "select public.next_reminder_after('07:00', '23:00', $1, 'Asia/Taipei', '2026-09-06 07:00:00+08')::text as next_time", [minutes],
    )).rows;
    expect(new Date(next_time).getTime() - new Date("2026-09-06T07:00:00+08:00").getTime()).toBe(minutes * 60_000);
  });

  it("排程函式只讓後端呼叫，成員只能讀自己的資料", async () => {
    expect((await db.query("select has_function_privilege('authenticated', 'public.begin_notification_delivery(bigint)', 'EXECUTE') as allowed")).rows)
      .toEqual([{ allowed: false }]);
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [otherId]);
    expect((await db.query("select * from public.reminder_preferences")).rows).toEqual([]);
    expect((await db.query("select user_id from public.members")).rows).toEqual([{ user_id: otherId }]);
  });
});
