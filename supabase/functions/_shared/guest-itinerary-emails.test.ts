import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { againSubject, DAY_BY_DAY, dueAgain, type SentEmail, TOMORROW } from "./guest-itinerary-emails.ts";
import { sendEmail } from "./email.ts";

const NOW = Date.parse("2026-12-30T14:00:05Z");
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const mail = (over: Partial<SentEmail> = {}): SentEmail =>
  ({ id: "a", template_name: DAY_BY_DAY, created_at: ago(48), open_token: "t", opened_at: null, metadata: { booking_ref: "R1" }, ...over });
const ids = (log: SentEmail[]) => dueAgain(log, NOW).map((e) => e.id);

Deno.test("not opened after two days goes again", () => {
  assertEquals(ids([mail()]), ["a"]);
  assertEquals(ids([mail({ template_name: "trip_countdown_7d" })]), ["a"]);
  assertEquals(ids([mail({ template_name: "balance_reminder_7d" })]), ["a"]);
});

Deno.test("opened, too soon, too late or never tracked: left alone", () => {
  assertEquals(ids([mail({ opened_at: ago(1) })]), []);
  assertEquals(ids([mail({ created_at: ago(24) })]), []);
  assertEquals(ids([mail({ created_at: ago(96) })]), []);
  assertEquals(ids([mail({ open_token: null })]), []);
  assertEquals(ids([mail({ metadata: null })]), []);
  assertEquals(ids([mail({ template_name: TOMORROW })]), []);
  assertEquals(ids([mail({ template_name: "booking_confirmed" })]), []);
});

Deno.test("goes again once: the second copy never causes a third, even on a repeat run", () => {
  const second = mail({ id: "b", created_at: ago(0.01), metadata: { booking_ref: "R1", resend_of: "a" } });
  assertEquals(ids([mail(), second]), []);
  assertEquals(ids([{ ...second, created_at: ago(48) }, mail({ created_at: ago(95) })]), []);
});

Deno.test("a newer itinerary email replaces the old one, per booking", () => {
  assertEquals(ids([mail(), mail({ id: "b", template_name: "trip_countdown_7d", created_at: ago(2) })]), []);
  assertEquals(ids([mail(), mail({ id: "b", metadata: { booking_ref: "R2" }, created_at: ago(2) })]), ["a"]);
});

Deno.test("the picture goes to the guest only, and the saved copy is without it", async () => {
  const env = { RESEND_API_KEY: "k", SUPABASE_URL: "https://x.example", SUPABASE_SERVICE_ROLE_KEY: "s" };
  const before = Object.fromEntries(Object.keys(env).map((k) => [k, Deno.env.get(k)]));
  const real = globalThis.fetch;
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  let refuseLog = false;
  try {
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    globalThis.fetch = ((url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push({ url: String(url), body });
      if (refuseLog && "open_token" in body) return Promise.resolve(new Response("no column", { status: 400 }));
      return Promise.resolve(new Response(JSON.stringify({ id: "re_1" }), { status: 200 }));
    }) as typeof fetch;
    const html = "<html><body>Hi $& there</body></html>";
    assertEquals(await sendEmail({ to: "a@example.com", subject: "S", html, trackOpens: true }), true);
    const [out, log] = calls;
    const token = String(log.body.open_token);
    assertStringIncludes(String(out.body.html), `https://x.example/functions/v1/email-open?t=${token}`);
    assertStringIncludes(String(out.body.html), "Hi $& there");
    assertEquals(log.body.html, html);

    calls.length = 0;
    await sendEmail({ to: "a@example.com", subject: "S", html });
    assertEquals(calls[0].body.html, html);
    assert(!("open_token" in calls[1].body));

    // Before the column exists: the log line is still kept.
    calls.length = 0; refuseLog = true;
    await sendEmail({ to: "a@example.com", subject: "S", html, trackOpens: true });
    assertEquals(calls.length, 3);
    assert(!("open_token" in calls[2].body) && !("html" in calls[2].body));

    globalThis.fetch = (() => Promise.resolve(new Response("busy", { status: 429 }))) as typeof fetch;
    assertEquals(await sendEmail({ to: "a@example.com", subject: "S", html }), false);
  } finally {
    globalThis.fetch = real;
    for (const [k, v] of Object.entries(before)) v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
  }
});

Deno.test("the second copy says so", () => assertEquals(againSubject("6 days to Laos"), "In case you missed it: 6 days to Laos"));
