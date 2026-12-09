import type pg from "pg";
import pool from "../../server/db/pool.ts";
import { inTransaction } from "../google-ads/fetch.ts";
import type { FetchOptions } from "../ga4/fetch.ts";
import { num, operations, search } from "./client.ts";
import { SPECS, type DailySpec, type Row, type Spec } from "./tables.ts";

// Google Ads directo desde su API → tablas gads_* de analytics (sólo v2). La google_ads_daily de siempre
// sale de GA4 y sigue igual. Las métricas diarias se reescriben siempre los últimos 45 días (las
// conversiones maduran); las fotos de configuración son una por día; change_event se acumula porque
// la API sólo guarda 30 días. Los términos de búsqueda de PMax no se abren por día: van por mes.

const REWRITE_DAYS = 45;
const CHANGE_EVENT_DAYS = 29;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

function months(from: string, to: string): [string, string][] {
  const out: [string, string][] = [];
  let start = from;
  while (start <= to) {
    const [y = 0, m = 0] = start.split("-").map(Number);
    const last = iso(new Date(Date.UTC(y, m, 0)));
    out.push([start, last < to ? last : to]);
    start = iso(new Date(Date.UTC(y, m, 1)));
  }
  return out;
}

function dedupe(rows: Row[], key: string[], sum: string[] = []): Row[] {
  const acc = new Map<string, Row>();
  for (const r of rows) {
    const k = key.map((c) => String(r[c])).join("|");
    const cur = acc.get(k);
    if (!cur) acc.set(k, { ...r });
    else for (const c of sum) cur[c] = num(cur[c]) + num(r[c]);
  }
  return [...acc.values()];
}

async function insert(client: pg.PoolClient, table: string, rows: Row[], conflict?: string[]) {
  if (rows.length === 0) return;
  const cols = Object.keys(rows[0]!);
  const list = cols.join(", ");
  const onConflict = conflict
    ? `ON CONFLICT (${conflict.join(", ")}) DO UPDATE SET ${cols
        .filter((c) => !conflict.includes(c))
        .map((c) => `${c} = EXCLUDED.${c}`)
        .concat("updated_at = now()")
        .join(", ")}`
    : "";
  for (let i = 0; i < rows.length; i += 5000) {
    await client.query(
      `INSERT INTO ${table} (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb) ${onConflict}`,
      [JSON.stringify(rows.slice(i, i + 5000))],
    );
  }
}

async function storeDaily(spec: DailySpec, from: string, to: string) {
  let total = 0;
  for (const [a, b] of months(from, to)) {
    const rows = dedupe((await search(spec.query(a, b))).map(spec.map), spec.key, spec.sum);
    await inTransaction(pool, async (client) => {
      await client.query(`DELETE FROM ${spec.table} WHERE date BETWEEN $1 AND $2`, [a, b]);
      await insert(client, spec.table, rows);
    });
    total += rows.length;
  }
  return total;
}

async function storeSnapshot(spec: Spec & { kind: "snapshot" }) {
  const date = today();
  const rows = dedupe(
    (await search(spec.query)).map((r) => ({ snapshot_date: date, ...spec.map(r) })),
    spec.key,
  );
  await inTransaction(pool, async (client) => {
    await client.query(`DELETE FROM ${spec.table} WHERE snapshot_date = $1`, [date]);
    await insert(client, spec.table, rows);
  });
  return rows.length;
}

async function storeEntity(spec: Spec & { kind: "entity" }) {
  const rows = dedupe((await search(spec.query(daysAgo(CHANGE_EVENT_DAYS), daysAgo(-1)))).map(spec.map), spec.key);
  await inTransaction(pool, (client) => insert(client, spec.table, rows, spec.key));
  return rows.length;
}

async function storePmaxSearchInsights(from: string, to: string) {
  let total = 0;
  for (const [a, b] of months(from, to)) {
    const campaigns = await search(
      `SELECT campaign.id FROM campaign WHERE campaign.advertising_channel_type = 'PERFORMANCE_MAX'
       AND segments.date BETWEEN '${a}' AND '${b}' AND metrics.impressions > 0`,
    );
    const ids = [...new Set(campaigns.map((c) => c.campaign.id as string))];
    const rows: Row[] = [];
    for (const id of ids) {
      const res = await search(
        `SELECT campaign_search_term_insight.id, campaign_search_term_insight.category_label, metrics.clicks, metrics.impressions,
         metrics.conversions, metrics.conversions_value FROM campaign_search_term_insight
         WHERE segments.date BETWEEN '${a}' AND '${b}' AND campaign_search_term_insight.campaign_id = '${id}'`,
      );
      for (const r of res)
        rows.push({
          month: a.slice(0, 7) + "-01",
          period_to: b,
          campaign_id: id,
          insight_id: r.campaignSearchTermInsight.id ?? "0",
          category_label: r.campaignSearchTermInsight.categoryLabel ?? "",
          clicks: num(r.metrics?.clicks),
          impressions: num(r.metrics?.impressions),
          conversions: num(r.metrics?.conversions),
          conversions_value: num(r.metrics?.conversionsValue),
        });
    }
    await inTransaction(pool, async (client) => {
      await client.query("DELETE FROM gads_pmax_search_insights WHERE month = $1", [a.slice(0, 7) + "-01"]);
      await insert(client, "gads_pmax_search_insights", dedupe(rows, ["month", "campaign_id", "insight_id"]));
    });
    total += rows.length;
  }
  return total;
}

export async function fetchAndStoreGoogleAdsApi(opts: FetchOptions = {}) {
  const to = opts.to ?? today();
  const from = opts.from ?? daysAgo(Math.max(opts.lookbackDays ?? 0, REWRITE_DAYS));
  const pmaxFrom = opts.from ?? `${daysAgo(REWRITE_DAYS).slice(0, 7)}-01`;
  const failures: string[] = [];

  const run = async (name: string, fn: () => Promise<number>) => {
    try {
      console.log(`[gads] ${name}: ${await fn()} filas`);
    } catch (err: any) {
      failures.push(name);
      console.error(`[gads] ${name} falló:`, err?.message ?? err);
    }
  };

  console.log(`[gads] ${from}..${to}`);
  for (const spec of SPECS) {
    if (spec.kind === "daily") await run(spec.table, () => storeDaily(spec, from, to));
    else if (spec.kind === "snapshot") await run(spec.table, () => storeSnapshot(spec));
    else await run(spec.table, () => storeEntity(spec));
  }
  await run("gads_pmax_search_insights", () => storePmaxSearchInsights(pmaxFrom, to));
  console.log(`[gads] ${operations} operaciones de API`);
  if (failures.length) throw new Error(`fallaron ${failures.join(", ")}`);
}
