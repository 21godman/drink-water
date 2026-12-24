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
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    create schema cron;
    create table cron.job (jobname text primary key, schedule text, command text);
    create function cron.schedule(text, text, text) returns bigint language sql as
      $$ insert into cron.job values ($1, $2, $3); select 1::bigint $$;
    create schema extensions;
    create function extensions.gen_random_bytes(length integer) returns bytea language sql volatile as
      $$ select substring(decode(replace(gen_random_uuid()::text, '-', ''), 'hex') from 1 for length) $$;
    create function extensions.digest(data text, type text) returns bytea language sql immutable as
      $$ select sha256(convert_to(data, 'UTF8')) $$;
  `);
  const base = sql("202607260001_invite_push_reminders.sql");
  await db.exec(base.slice(base.indexOf("create schema if not exists private"), base.indexOf("create or replace function private.configure_reminder_cron")));
  await db.exec(sql("20260901144050_localize_push_notifications.sql"));
  await seed();
  await db.exec(`
    insert into public.notification_deliveries(user_id, subscription_id, scheduled_for, status, attempt_count)
    values ('${userId}', '${subscriptionId}', now() - interval '30 minutes', 'pending', 1),
           ('${userId}', '${subscriptionId}', now() - interval '60 minutes', 'processing', 2);
  `);
  await db.exec(sql("20260906113552_stop_reminder_retries.sql"));
  await db.exec(sql("20261221150411_reset_all_auth_on_owner_recovery.sql"));
  await db.exec(sql("20261224175135_limit_push_subscriptions_per_member.sql"));
  await db.exec(sql("20261224175845_delete_member_cloud_data.sql"));
  await db.exec(sql("20261224180450_prevent_push_subscription_takeover.sql"));
  await db.exec(sql("20261224180604_restrict_client_table_privileges.sql"));
  await db.exec(sql("20261224181434_owner_manage_members.sql"));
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

  it("清除資料會刪掉這位成員的雲端資料，不影響別人，也不能重設邀請碼次數限制", async () => {
    await db.query("select public.register_push_subscription($1, 'https://push.example.test/other', 'key', 'auth', null, 'en')", [otherId]);
    await db.query("insert into public.invite_redemption_limits(user_id, failure_count) values ($1, 5)", [userId]);
    const [delivery] = await claim();
    await db.query("select public.delete_member_cloud_data($1)", [userId]);

    const count = async (table: string, user: string) =>
      (await db.query<{ count: number }>(`select count(*)::int as count from public.${table} where user_id = $1`, [user])).rows[0].count;
    for (const table of ["members", "reminder_preferences", "push_subscriptions", "notification_deliveries"]) {
      expect(await count(table, userId)).toBe(0);
    }
    expect(await count("members", otherId)).toBe(1);
    expect(await count("push_subscriptions", otherId)).toBe(1);
    expect(await count("invite_redemption_limits", userId)).toBe(1);

    // A delivery claimed before the deletion is neither sent nor an error.
    expect(await begin(delivery.delivery_id)).toBe(false);
    await finish(delivery.delivery_id, true);
    // Retrying after a lost response is safe.
    await db.query("select public.delete_member_cloud_data($1)", [userId]);
  });

  it("owner 清除資料後可重新建立 owner，其他成員保留", async () => {
    await db.query("update public.members set role = 'owner' where user_id = $1", [userId]);
    await db.query("select public.create_member_invite($1)", [userId]);
    await db.query("select public.delete_member_cloud_data($1)", [userId]);
    expect((await db.query("select * from private.bootstrap_owner_invite()")).rows).toHaveLength(1);
    expect((await db.query("select user_id from public.members where revoked_at is null")).rows).toEqual([{ user_id: otherId }]);
  });

  it("只有 owner 能看裝置清單和移除一台，其他裝置與 owner 不受影響", async () => {
    const list = (user: string) => db.query<Record<string, unknown>>("select * from public.list_member_devices($1)", [user]);
    const remove = (user: string, target: string) => db.query("select public.remove_member_device($1, $2)", [user, target]);
    const rejects = async (action: Promise<unknown>, message: string) => {
      await expect(action).rejects.toThrow(message);
      await db.exec("rollback to savepoint attempt");
    };
    await db.exec("savepoint attempt");
    await rejects(list(otherId), "owner_required");
    await rejects(remove(otherId, userId), "owner_required");

    await db.query("update public.members set role = 'owner' where user_id = $1", [otherId]);
    await db.exec("savepoint attempt");
    const rows = (await list(otherId)).rows;
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.member_id === userId)).toMatchObject({ role: "member", reminders_enabled: true, push_host: "push.example.test" });
    expect(rows.find((row) => row.member_id === otherId)).toMatchObject({ role: "owner", reminders_enabled: false, push_host: null });
    expect(Object.keys(rows[0]).sort()).toEqual(["joined_at", "member_id", "push_host", "reminders_enabled", "role"]);
    await rejects(remove(otherId, otherId), "member_not_found");

    await remove(otherId, userId);
    expect((await db.query("select user_id, role from public.members")).rows).toEqual([{ user_id: otherId, role: "owner" }]);
    expect((await db.query("select id from public.push_subscriptions")).rows).toEqual([]);
    expect(await claim()).toEqual([]);
    await db.exec("savepoint attempt");
    await rejects(remove(otherId, userId), "member_not_found");
    // The removed device keeps its session but can no longer register.
    await rejects(db.query("select public.register_push_subscription($1, 'https://push.example.test/device', 'key', 'auth', null, 'en')", [userId]), "active_member_required");

    for (const role of ["anon", "authenticated"]) {
      expect((await db.query(`select has_function_privilege($1, 'public.list_member_devices(uuid)', 'EXECUTE') as list,
        has_function_privilege($1, 'public.remove_member_device(uuid, uuid)', 'EXECUTE') as remove`, [role])).rows).toEqual([{ list: false, remove: false }]);
    }
  });

  it("每天清掉超過 30 天的發送紀錄，只有後端能刪除", async () => {
    await db.exec(`insert into public.notification_deliveries(user_id, subscription_id, scheduled_for, status, created_at)
      values ('${userId}', '${subscriptionId}', now() - interval '31 days', 'sent', now() - interval '31 days'),
             ('${userId}', '${subscriptionId}', now() - interval '29 days', 'sent', now() - interval '29 days')`);
    const [job] = (await db.query<{ command: string }>("select command from cron.job where jobname = 'drink-water-prune-deliveries'")).rows;
    await db.exec(job.command);
    expect((await db.query("select created_at > now() - interval '30 days' as recent from public.notification_deliveries")).rows)
      .toEqual([{ recent: true }]);
    expect((await db.query(`select has_function_privilege('authenticated', 'public.delete_member_cloud_data(uuid)', 'EXECUTE') as clear,
      has_function_privilege('service_role', 'private.prune_notification_deliveries()', 'EXECUTE') as prune`)).rows)
      .toEqual([{ clear: false, prune: false }]);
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

  it("每位成員最多 3 個有效訂閱，新的會停用最久沒更新的，且不影響別人", async () => {
    const register = (user: string, name: string) => db.query(
      "select public.register_push_subscription($1, $2, 'key', 'auth', null, 'en')", [user, `https://push.example.test/${name}`],
    );
    const active = async (user: string) => (await db.query<{ endpoint: string }>(
      "select endpoint from public.push_subscriptions where user_id = $1 and disabled_at is null order by endpoint", [user],
    )).rows.map(row => row.endpoint.split("/").pop());
    // now() is fixed inside the test transaction, so age the earlier rows by hand.
    const age = () => db.exec("update public.push_subscriptions set updated_at = updated_at - interval '1 minute'");

    await register(otherId, "other");
    for (const name of ["b", "c"]) { await age(); await register(userId, name); }
    expect(await active(userId)).toEqual(["b", "c", "device"]);

    // Refreshing an existing subscription keeps it; it does not use a new slot.
    await age();
    await register(userId, "device");
    expect(await active(userId)).toEqual(["b", "c", "device"]);

    await age();
    await register(userId, "d");
    expect(await active(userId)).toEqual(["c", "d", "device"]);
    expect(await active(otherId)).toEqual(["other"]);
  });

  it("一位成員狂登記，也擠不掉別人的提醒", async () => {
    await db.query("update public.reminder_preferences set next_reminder_at = now()");
    await db.query(`insert into public.reminder_preferences(user_id, enabled, start_time, end_time, interval_minutes, time_zone, next_reminder_at)
      values ($1, true, '00:00', '23:30', 30, 'UTC', now())`, [otherId]);
    for (let index = 0; index < 150; index += 1) {
      await db.query("select public.register_push_subscription($1, $2, 'key', 'auth', null, 'en')", [userId, `https://push.example.test/flood-${index}`]);
    }
    await db.query("select public.register_push_subscription($1, 'https://push.example.test/other', 'key', 'auth', null, 'en')", [otherId]);
    const claimed = (await db.query<{ endpoint: string }>("select endpoint from public.claim_due_deliveries(now(), 100)")).rows;
    expect(claimed).toHaveLength(4);
    expect(claimed.map(row => row.endpoint)).toContain("https://push.example.test/other");
  });

  it("只知道網址不能搶走別人的訂閱；金鑰相同才代表同一個瀏覽器", async () => {
    const register = (p256dh: string, auth: string) => db.query(
      "select public.register_push_subscription($1, 'https://push.example.test/device', $2, $3, null, 'en')", [otherId, p256dh, auth],
    );
    const row = async () => (await db.query("select user_id, p256dh from public.push_subscriptions")).rows;

    await db.exec("savepoint attempt");
    for (const keys of [["stolen", "stolen"], ["key", "stolen"], ["stolen", "auth"]]) {
      await expect(register(keys[0], keys[1])).rejects.toThrow("push_endpoint_already_registered");
      await db.exec("rollback to savepoint attempt");
    }
    expect(await row()).toEqual([{ user_id: userId, p256dh: "key" }]);

    await register("key", "auth");
    expect(await row()).toEqual([{ user_id: otherId, p256dh: "key" }]);
  });

  it("登記訂閱只讓後端呼叫，非成員不能登記", async () => {
    expect((await db.query("select has_function_privilege('authenticated', 'public.register_push_subscription(uuid, text, text, text, bigint, text)', 'EXECUTE') as allowed")).rows)
      .toEqual([{ allowed: false }]);
    await db.exec("update public.members set revoked_at = now()");
    await expect(db.query("select public.register_push_subscription($1, 'https://push.example.test/x', 'key', 'auth', null, 'en')", [userId]))
      .rejects.toThrow("active_member_required");
  });

  it("前端只能讀 App 需要的欄位，不能寫入，也讀不到推播金鑰", async () => {
    const tables = ["members", "reminder_preferences", "push_subscriptions", "invite_codes", "invite_redemption_limits", "notification_deliveries"];
    for (const role of ["anon", "authenticated"]) {
      for (const table of tables) {
        expect((await db.query("select has_table_privilege($1, $2, 'INSERT, UPDATE, DELETE, TRUNCATE') as allowed", [role, `public.${table}`])).rows)
          .toEqual([{ allowed: false }]);
      }
    }
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    // The exact columns the app reads.
    expect((await db.query("select role from public.members")).rows).toEqual([{ role: "member" }]);
    expect((await db.query("select enabled, start_time, end_time, interval_minutes, next_reminder_at from public.reminder_preferences")).rows).toHaveLength(1);
    expect((await db.query("select disabled_at from public.push_subscriptions where endpoint = 'https://push.example.test/device'")).rows)
      .toEqual([{ disabled_at: null }]);
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [otherId]);
    expect((await db.query("select disabled_at from public.push_subscriptions")).rows).toEqual([]);
    await expect(db.query("select p256dh, auth from public.push_subscriptions")).rejects.toThrow("permission denied");
  });

  it("recover_owner_invite 清除所有授權、舊邀請碼與未送出通知，並產生可兌換的新 owner 邀請碼", async () => {
    const ownerId = "00000000-0000-0000-0000-000000000003";
    const ownerSubId = "10000000-0000-0000-0000-000000000002";
    await db.exec(`
      insert into auth.users(id) values ('${ownerId}');
      insert into public.members(user_id, role) values ('${ownerId}', 'owner');
      insert into public.reminder_preferences(user_id, enabled, start_time, end_time, interval_minutes, time_zone, next_reminder_at)
        values ('${ownerId}', true, '07:00', '23:00', 60, 'UTC', now() + interval '30 minutes');
      insert into public.push_subscriptions(id, user_id, endpoint, p256dh, auth, language)
        values ('${ownerSubId}', '${ownerId}', 'https://push.example.test/owner', 'key', 'auth', 'zh-TW');
      insert into public.invite_codes(code_hash, grants_role, created_by, expires_at, redeemed_by, redeemed_at)
        values (private.normalized_invite_hash('AAAA-AAAA-AAAA-AAAA-AAAA'), 'owner', null, now() + interval '1 day', '${ownerId}', now()),
               (private.normalized_invite_hash('BBBB-BBBB-BBBB-BBBB-BBBB'), 'member', '${ownerId}', now() + interval '1 day', '${userId}', now()),
               (private.normalized_invite_hash('CCCC-CCCC-CCCC-CCCC-CCCC'), 'member', '${ownerId}', now() + interval '1 day', null, null),
               (private.normalized_invite_hash('DDDD-DDDD-DDDD-DDDD-DDDD'), 'owner', null, now() + interval '1 day', null, null);
      insert into public.notification_deliveries(user_id, subscription_id, scheduled_for, status, send_started_at)
        values ('${userId}', '${subscriptionId}', now(), 'pending', null),
               ('${ownerId}', '${ownerSubId}', now() - interval '10 seconds', 'processing', now());
    `);

    const recovery = (await db.query<{ code: string; expires_at: string }>("select * from private.recover_owner_invite()")).rows;
    expect(recovery).toHaveLength(1);
    expect(recovery[0].code).toMatch(/^[0-9A-F]{4}(?:-[0-9A-F]{4}){4}$/);

    // All active members (owner + regular members) are revoked.
    expect((await db.query("select count(*)::int as active from public.members where revoked_at is null")).rows)
      .toEqual([{ active: 0 }]);

    // All reminders and active push subscriptions are disabled.
    expect((await db.query("select count(*)::int as enabled from public.reminder_preferences where enabled is true or next_reminder_at is not null")).rows)
      .toEqual([{ enabled: 0 }]);
    expect((await db.query("select count(*)::int as active from public.push_subscriptions where disabled_at is null")).rows)
      .toEqual([{ active: 0 }]);

    // Unsent delivery is cancelled; in-flight delivery with send_started_at is untouched.
    expect((await db.query("select status, error_message from public.notification_deliveries order by send_started_at is not null")).rows)
      .toEqual([
        { status: "failed", error_message: "owner_recovered" },
        { status: "processing", error_message: null },
      ]);

    // All old invite codes are deleted; only the new unredeemed owner code remains.
    expect((await db.query("select grants_role, redeemed_at is null as unredeemed from public.invite_codes")).rows)
      .toEqual([{ grants_role: "owner", unredeemed: true }]);

    // Only privileged SQL Editor can call recover_owner_invite.
    expect((await db.query("select has_function_privilege('anon', 'private.recover_owner_invite()', 'EXECUTE') as anon, has_function_privilege('authenticated', 'private.recover_owner_invite()', 'EXECUTE') as auth, has_function_privilege('service_role', 'private.recover_owner_invite()', 'EXECUTE') as svc")).rows)
      .toEqual([{ anon: false, auth: false, svc: false }]);

    // The newly generated owner invite code can be redeemed to restore owner access.
    expect((await db.query("select * from public.redeem_invite($1, $2)", [ownerId, recovery[0].code])).rows)
      .toEqual([{ outcome: "redeemed", member_role: "owner" }]);
    expect((await db.query("select role, revoked_at is null as active from public.members where user_id = $1", [ownerId])).rows)
      .toEqual([{ role: "owner", active: true }]);
  });
});
