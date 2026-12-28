// The 1x1 picture at the end of a tracked guest email (Kyle, 28 Dec 2026). When the guest's email app loads it, the email is
// marked opened in email_send_log, so it isn't sent again. The token is random per email and says nothing about the guest.
// Always answers with the picture, whatever happens, and only ever fills in opened_at once.
// Not exact: some apps load pictures by themselves (counts as opened) and some block them (counts as not opened).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (req.method === "GET" && UUID.test(token) && url && key) {
    const { error } = await createClient(url, key).from("email_send_log")
      .update({ opened_at: new Date().toISOString() }).eq("open_token", token).is("opened_at", null);
    if (error) console.warn("open not recorded:", error.message);
  }
  return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" } });
});
