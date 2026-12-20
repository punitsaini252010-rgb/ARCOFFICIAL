import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");

  const token = req.query?.token;
  if (!process.env.GUMROAD_PING_TOKEN || token !== process.env.GUMROAD_PING_TOKEN) {
    return res.status(401).send("Unauthorized");
  }

  const rawBody = typeof req.body === "string"
    ? req.body
    : new URLSearchParams(req.body || {}).toString();
  const params = new URLSearchParams(rawBody);

  const email = (params.get("email") || "").trim().toLowerCase();
  const permalink = params.get("product_permalink") || params.get("short_product_id") || "";
  const saleId = params.get("sale_id") || "";
  const subId = params.get("subscription_id") || "";
  const resource = (params.get("resource_name") || "sale").toLowerCase();

  const expectedPermalink = process.env.GUMROAD_PRODUCT_PERMALINK || "yffib";
  if (permalink && !permalink.includes(expectedPermalink)) return res.status(200).send("Ignored");
  if (!email) return res.status(200).send("No email");

  let nextActive = null;
  if (resource === "sale") nextActive = true;
  else if (["refund", "dispute", "subscription_ended"].includes(resource)) nextActive = false;
  if (nextActive === null) return res.status(200).send("No-op");

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

  const { error } = await supabase.from("paid_members").upsert({
    email,
    is_active: nextActive,
    sale_id: saleId,
    subscription_id: subId,
    updated_at: new Date().toISOString(),
  });
  if (error) return res.status(500).send("DB error");

  await supabase.from("profiles").update({ is_active: nextActive }).eq("email", email);
  return res.status(200).send("OK");
}
