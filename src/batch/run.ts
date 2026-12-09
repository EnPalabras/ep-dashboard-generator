import "dotenv/config";
import { fetchAndStoreMetaData } from "./meta/fetch.ts";
import { fetchAndStoreGA4Data } from "./ga4/fetch.ts";
import { fetchAndStoreGA4Reports } from "./ga4-reports/fetch.ts";
import { fetchAndStoreInstagram } from "./instagram/fetch.ts";
import { fetchAndStoreInstagramPosts } from "./instagram/posts.ts";
import { fetchAndStoreInstagramStories } from "./instagram/stories.ts";
import { fetchAndStoreTikTok } from "./tiktok/fetch.ts";
import { fetchAndStoreGoogleAds } from "./google-ads/fetch.ts";
import { fetchAndStoreGoogleAdsApi } from "./google-ads-api/fetch.ts";
import { fetchAndStoreMercadoLibreAds } from "./mercadolibre/fetch.ts";
import { fetchAndStoreSearchConsole } from "./gsc/fetch.ts";
import { buildCombinedReport } from "./combined/build.ts";
import { fetchAndStoreFxRates } from "./fx/fetch.ts";
import pool from "../server/db/pool.ts";
import { endLegacy } from "./legacy-mirror.ts";

// Uso:
//   bun run batch                -> últimos 3 días
//   bun run batch 540            -> últimos 540 días
//   bun run batch 2025-01-01     -> desde esa fecha hasta hoy
//   bun run batch 2025-01-01 2025-01-31  -> rango explícito (útil para tramos del backfill)
function parseArgs(): { lookbackDays?: number; from?: string; to?: string } {
  const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const a = process.argv[2];
  const b = process.argv[3];
  if (!a) return { lookbackDays: 3 };
  if (isDate(a)) return { from: a, to: isDate(b) ? b : undefined };
  const n = parseInt(a);
  return { lookbackDays: Number.isFinite(n) && n > 0 ? n : 3 };
}

// Cada fuente en su propio try/catch: si una cae (credencial, API, permiso) no tumba al resto.
async function step(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err: any) {
    console.error(`[batch] ${name} FALLÓ (sigo con el resto):`, err?.message ?? err);
  }
}

async function main() {
  const opts = parseArgs();
  console.log("[batch] starting...");

  // Ingest propio (rico) → tablas nuestras en analytics (ep_analytics las posee).
  await step("meta (rich)", () => fetchAndStoreMetaData(opts));
  await step("ga4 daily (rich)", () => fetchAndStoreGA4Data(opts));
  await step("tiktok ads", () => fetchAndStoreTikTok(opts));
  await step("google ads", () => fetchAndStoreGoogleAds(opts));
  await step("google ads api", () => fetchAndStoreGoogleAdsApi(opts));
  await step("mercado libre ads", () => fetchAndStoreMercadoLibreAds(opts));
  await step("search console", () => fetchAndStoreSearchConsole(opts));
  await step("tipo de cambio", () => fetchAndStoreFxRates());

  // Ingest portado de server_en_palabras → tablas existentes de analytics (necesita write grant).
  await step("ga4 reports (sessions/events/funnel/product)", () => fetchAndStoreGA4Reports());
  await step("instagram", () => fetchAndStoreInstagram(opts.lookbackDays ?? 10));
  // Los posts siguen sumando visitas y clics en la bio por semanas: se refrescan al menos los de 30 días.
  await step("instagram posts", () =>
    fetchAndStoreInstagramPosts(opts.lookbackDays ? { lookbackDays: Math.max(opts.lookbackDays, 30) } : opts),
  );
  await step("instagram stories", () => fetchAndStoreInstagramStories());

  // Al final: se arma con lo que acaban de traer los pasos de anuncios.
  await step("combined report", () => buildCombinedReport(opts));

  console.log("[batch] done");
  await pool.end();
  await endLegacy();
}

main();
