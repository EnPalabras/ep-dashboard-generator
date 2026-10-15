import "dotenv/config";
import pool from "../src/server/db/pool.ts";
import { endLegacy, legacy } from "../src/batch/legacy-mirror.ts";
import { ga4CredsFromEnv } from "../src/batch/ga4/client.ts";
import {
  fetchCampaigns,
  inTransaction,
  replaceLegacyCampaigns,
  upsertCampaigns,
} from "../src/batch/google-ads/fetch.ts";
import { buildCombinedReport } from "../src/batch/combined/build.ts";

// Uso: bun run scripts/migrate-google-ads-campaign-id.ts [--apply]
// google_ads_daily pasa de (date, campaign_name) a (date, campaign_id). Se recarga toda la historia
// desde GA4 en la misma transacción que cambia la clave: la tabla nunca queda vacía.
const apply = process.argv.includes("--apply");
const FROM = "2024-06-01";
const LEGACY_FROM = "2026-10-01";
const to = new Date().toISOString().slice(0, 10);

const rows = await fetchCampaigns(ga4CredsFromEnv()!, FROM, to);
const { rows: before } = await pool.query(
  `SELECT to_char(date, 'YYYY-MM') AS month, round(sum(cost)) AS cost FROM google_ads_daily GROUP BY 1 ORDER BY 1`,
);
const after = new Map<string, number>();
for (const r of rows) after.set(r.date.slice(0, 7), (after.get(r.date.slice(0, 7)) ?? 0) + r.cost);
console.table(before.map((b) => ({ ...b, ga4: Math.round(after.get(b.month) ?? 0) })));

if (!apply) {
  console.log("DRY RUN. Agrega --apply.");
} else {
  await inTransaction(pool, async (client) => {
    await client.query(`
      ALTER TABLE google_ads_daily
        ADD COLUMN campaign_id TEXT,
        ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`);
    await client.query("DELETE FROM google_ads_daily");
    await client.query(`
      ALTER TABLE google_ads_daily
        DROP CONSTRAINT google_ads_daily_pkey,
        ALTER COLUMN campaign_id SET NOT NULL,
        ADD PRIMARY KEY (date, campaign_id)`);
    await upsertCampaigns(client, FROM, to, rows);
  });
  console.log(`[migrate] google_ads_daily: ${rows.length} filas con campaign_id`);

  if (legacy) {
    const recent = rows.filter((r) => r.date >= LEGACY_FROM);
    await inTransaction(legacy, (client) => replaceLegacyCampaigns(client, LEGACY_FROM, to, recent));
    console.log(`[migrate] legacy google_ads_daily ${LEGACY_FROM}..${to}: reescrito`);
  }

  await buildCombinedReport({ from: LEGACY_FROM, to });
}

await endLegacy();
await pool.end();
