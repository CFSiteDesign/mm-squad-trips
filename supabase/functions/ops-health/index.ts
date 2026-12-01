// "Is anything stuck?" for the morning health check (1 Dec 2026).
//
// The Experience Database's ops-health function asks once a day and emails a person
// only when something needs one. Requests are signed exactly like allin-sync's:
// ECDSA P-256 over "<timestamp>.<raw body>", checked with app_config
// 'experience_db_public_jwk', five minutes either side. No shared password.
//
// Answers ops_health_report(): counts plus booking refs. Never guest names or emails.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

function jr(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

export async function signedByExperienceDb(req: Request, raw: string, publicJwk: string | null, nowMs = Date.now()): Promise<boolean> {
  const ts = req.headers.get("x-mmx-timestamp") ?? "";
  const sig = req.headers.get("x-mmx-signature") ?? "";
  if (!/^\d{9,11}$/.test(ts) || !sig || !publicJwk) return false;
  if (Math.abs(nowMs / 1000 - Number(ts)) > 300) return false;
  try {
    const key = await crypto.subtle.importKey("jwk", JSON.parse(publicJwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, fromB64url(sig), new TextEncoder().encode(`${ts}.${raw}`));
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jr({ error: "POST only" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return jr({ error: "Supabase not configured" }, 500);
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const raw = await req.text();
  const { data: jwk } = await sb.from("app_config").select("value").eq("key", "experience_db_public_jwk").maybeSingle();
  if (!(await signedByExperienceDb(req, raw, (jwk?.value as string | undefined) ?? null))) {
    return jr({ error: "Not allowed" }, 401);
  }

  const { data, error } = await sb.rpc("ops_health_report");
  if (error) return jr({ error: `ops_health_report: ${error.message}` }, 500);
  return jr({ ok: true, report: data });
});
