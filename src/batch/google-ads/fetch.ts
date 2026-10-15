import type pg from "pg";
import pool from "../../server/db/pool.ts";
import { legacy } from "../legacy-mirror.ts";
import { ga4CredsFromEnv, runReport, ga4DateToISO, type GA4Credentials } from "../ga4/client.ts";
import type { FetchOptions } from "../ga4/fetch.ts";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export async function fetchAndStoreGoogleAds(opts: FetchOptions = {}) {
  const creds = ga4CredsFromEnv();
  if (!creds) throw new Error("GA_* (service account) requeridas para Google Ads");

  const to = opts.to ?? daysAgo(0);
  const from = opts.from ?? daysAgo(opts.lookbackDays ?? 3);
  await storeCampaigns(creds, from, to);
}

export type CampaignRow = {
  date: string;
  campaign_id: string;
  campaign_name: string;
  cost: number;
  clicks: number;
  impressions: number;
  key_events: number;
  total_revenue: number;
};

export async function fetchCampaigns(creds: GA4Credentials, from: string, to: string): Promise<CampaignRow[]> {
  console.log(`[google-ads] fetching from ${from} to ${to}`);
  const rows = await runReport(creds, {
    dimensions: ["date", "sessionGoogleAdsCampaignId", "sessionGoogleAdsCampaignName"],
    metrics: ["advertiserAdCost", "advertiserAdClicks", "advertiserAdImpressions", "keyEvents", "totalRevenue"],
    startDate: from,
    endDate: to,
  });

  const num = (s: string | undefined) => Number(s) || 0;
  const acc = new Map<string, CampaignRow>();
  for (const r of rows) {
    const date = ga4DateToISO(r.date ?? "");
    const campaign_id = r.sessionGoogleAdsCampaignId || "(not set)";
    const key = `${date}|${campaign_id}`;
    const cur = acc.get(key) ?? {
      date,
      campaign_id,
      campaign_name: r.sessionGoogleAdsCampaignName || "(not set)",
      cost: 0, clicks: 0, impressions: 0, key_events: 0, total_revenue: 0,
    };
    cur.cost += num(r.advertiserAdCost);
    cur.clicks += num(r.advertiserAdClicks);
    cur.impressions += num(r.advertiserAdImpressions);
    cur.key_events += num(r.keyEvents);
    cur.total_revenue += num(r.totalRevenue);
    acc.set(key, cur);
  }

  // Las filas sin costo son tráfico de Google Ads sin gasto imputado ese día
  // (ej. Shopping Free Listings): no son inversión, no entran.
  const agg = [...acc.values()].filter((r) => r.cost > 0);
  console.log(`[google-ads] ${rows.length} filas GA4 → ${agg.length} con costo`);
  return agg;
}

async function storeCampaigns(creds: GA4Credentials, from: string, to: string) {
  const rows = await fetchCampaigns(creds, from, to);
  if (rows.length === 0) return;

  await inTransaction(pool, (client) => upsertCampaigns(client, from, to, rows));
  if (legacy) {
    await inTransaction(legacy, (client) => replaceLegacyCampaigns(client, from, to, rows)).catch(
      (err: Error) => console.error("[legacy] google_ads_daily fallo:", err.message),
    );
  }
  console.log(`[google-ads] google_ads_daily ${from}..${to}: ${rows.length} filas`);
}

export async function inTransaction(db: pg.Pool, fn: (client: pg.PoolClient) => Promise<void>) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await fn(client);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

const columns = (rows: CampaignRow[]) => [
  rows.map((r) => r.date),
  rows.map((r) => r.campaign_name),
  rows.map((r) => r.cost),
  rows.map((r) => Math.round(r.clicks)),
  rows.map((r) => Math.round(r.impressions)),
  rows.map((r) => r.key_events),
  rows.map((r) => r.total_revenue),
];

// GA4 devuelve el nombre vigente de cada campaña también hacia atrás: la clave es el id,
// y lo que GA4 ya no devuelve en el rango se borra (antes un renombre duplicaba el gasto).
export async function upsertCampaigns(client: pg.PoolClient, from: string, to: string, rows: CampaignRow[]) {
  await client.query(
    `DELETE FROM google_ads_daily g
      WHERE g.date BETWEEN $1 AND $2
        AND NOT EXISTS (SELECT 1 FROM UNNEST($3::date[], $4::text[]) AS k(date, campaign_id)
                         WHERE k.date = g.date AND k.campaign_id = g.campaign_id)`,
    [from, to, rows.map((r) => r.date), rows.map((r) => r.campaign_id)],
  );
  await client.query(
    `INSERT INTO google_ads_daily
       (date, campaign_name, cost, clicks, impressions, key_events, total_revenue, campaign_id)
     SELECT * FROM UNNEST(
       $1::date[], $2::text[], $3::numeric[], $4::integer[], $5::integer[], $6::numeric[], $7::numeric[], $8::text[]
     )
     ON CONFLICT (date, campaign_id) DO UPDATE SET
       campaign_name = EXCLUDED.campaign_name,
       cost = EXCLUDED.cost,
       clicks = EXCLUDED.clicks,
       impressions = EXCLUDED.impressions,
       key_events = EXCLUDED.key_events,
       total_revenue = EXCLUDED.total_revenue,
       updated_at = now()`,
    [...columns(rows), rows.map((r) => r.campaign_id)],
  );
}

// El legacy no tiene campaign_id: se reescribe el rango por nombre.
export async function replaceLegacyCampaigns(client: pg.PoolClient, from: string, to: string, rows: CampaignRow[]) {
  const acc = new Map<string, CampaignRow>();
  for (const r of rows) {
    const key = `${r.date}|${r.campaign_name}`;
    const cur = acc.get(key);
    if (!cur) {
      acc.set(key, { ...r });
      continue;
    }
    cur.cost += r.cost;
    cur.clicks += r.clicks;
    cur.impressions += r.impressions;
    cur.key_events += r.key_events;
    cur.total_revenue += r.total_revenue;
  }
  const byName = [...acc.values()];

  await client.query("DELETE FROM google_ads_daily WHERE date BETWEEN $1 AND $2", [from, to]);
  await client.query(
    `INSERT INTO google_ads_daily
       (date, campaign_name, cost, clicks, impressions, key_events, total_revenue)
     SELECT * FROM UNNEST(
       $1::date[], $2::text[], $3::numeric[], $4::integer[], $5::integer[], $6::numeric[], $7::numeric[]
     )`,
    columns(byName),
  );
}
