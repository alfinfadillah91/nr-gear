#!/usr/bin/env node
/**
 * Provision all 15 NR Gear @rgei.com accounts in Supabase Auth + public.profiles.
 *
 * Usage:
 *   NEXT_PUBLIC_SUPABASE_URL="https://xxxx.supabase.co" \
 *   SUPABASE_SERVICE_ROLE_KEY="eyJ..." \
 *   node scripts/provision-supabase-users.mjs
 */

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "Missing env vars. Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TEAM_USERS = [
  { email: "alfin_fadillah@rgei.com", password: process.env.ADMIN_INITIAL_PASSWORD || "Shakayla@2026", full_name: "Alfin Fadillah", department: "Newsroom · Equipment Admin", role: "admin" },
  { email: "adrian_sutomo@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Adrian Sutomo", department: "Newsroom", role: "user" },
  { email: "adrian_welan@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Adrian Welan", department: "Newsroom", role: "user" },
  { email: "andrianto_wijaya@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Andrianto Wijaya", department: "Newsroom", role: "user" },
  { email: "pierre_saechan@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Pierre Saechan", department: "Newsroom", role: "user" },
  { email: "pandhit_prana@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Pandhit Prana", department: "Newsroom", role: "user" },
  { email: "doni_siahaya@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Doni Siahaya", department: "Newsroom", role: "user" },
  { email: "remmy_renaldy@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Remmy Renaldy", department: "Newsroom", role: "user" },
  { email: "astri_arsita@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Astri Arsita", department: "Newsroom", role: "user" },
  { email: "anggara_pradityatama@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Anggara Pradityatama", department: "Newsroom", role: "user" },
  { email: "ian_hariananda@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Ian Hariananda", department: "Newsroom", role: "user" },
  { email: "juliansa_darta@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Juliansa Darta", department: "Newsroom", role: "user" },
  { email: "gita_riastuti@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Gita Riastuti", department: "Newsroom", role: "user" },
  { email: "yeshyca_puspitasari@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Yeshyca Puspitasari", department: "Newsroom", role: "user" },
  { email: "widya_lestari@rgei.com", password: process.env.USER_INITIAL_PASSWORD || "Newsroom@2027", full_name: "Widya Lestari", department: "Newsroom", role: "user" },
];

async function main() {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) throw listErr;
  const existingByEmail = new Map(
    (listData?.users || []).map((u) => [String(u.email || "").toLowerCase(), u])
  );

  for (const acc of TEAM_USERS) {
    const email = acc.email.toLowerCase();
    let userId = existingByEmail.get(email)?.id;

    if (!userId) {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: acc.password,
        email_confirm: true,
        user_metadata: {
          full_name: acc.full_name,
          department: acc.department,
        },
      });
      if (error) {
        console.error(`Failed creating ${email}:`, error.message);
        continue;
      }
      userId = data.user.id;
      console.log(`Created: ${email} (${acc.role})`);
    } else {
      console.log(`Already exists: ${email} — syncing profile & role...`);
    }

    const { error: profileErr } = await supabase
      .from("profiles")
      .upsert(
        {
          id: userId,
          email,
          full_name: acc.full_name,
          department: acc.department,
          role: acc.role,
        },
        { onConflict: "id" }
      );
    if (profileErr) {
      console.error(`Failed syncing profile for ${email}:`, profileErr.message);
    }
  }

  console.log("Done provisioning NR Gear team accounts.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
