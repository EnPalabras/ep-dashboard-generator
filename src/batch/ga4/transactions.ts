import pool from "../../server/db/pool.ts";
import { inTransaction } from "../google-ads/fetch.ts";
import { ga4DateToISO, runReport, type GA4Credentials } from "./client.ts";

// Una fila por compra de GA4 (transactionId = número de orden de Tiendanube) con la sesión que la trajo:
// fuente/medio, campaña, campaña de Google Ads y página de entrada. Sólo v2. Una compra puede repetirse
// en más de una fila si GA4 la asocia a más de una sesión (~1%).

export async function storeTransactions(creds: GA4Credentials, from: string, to: string) {
  const rows = await runReport(creds, {
    dimensions: ["date", "transactionId", "sessionSourceMedium", "sessionCampaignName", "sessionGoogleAdsCampaignName", "landingPage"],
    metrics: ["purchaseRevenue", "transactions"],
    startDate: from,
    endDate: to,
  });
  const data = rows
    .filter((r) => r.transactionId && r.transactionId !== "(not set)")
    .map((r) => ({
      date: ga4DateToISO(r.date ?? ""),
      transaction_id: r.transactionId,
      source_medium: r.sessionSourceMedium || "(not set)",
      campaign_name: r.sessionCampaignName || "(not set)",
      google_ads_campaign_name: r.sessionGoogleAdsCampaignName || "(not set)",
      landing_page: r.landingPage || "(not set)",
      purchase_revenue: Number(r.purchaseRevenue) || 0,
      transactions: Number(r.transactions) || 0,
    }));

  await inTransaction(pool, async (client) => {
    await client.query("DELETE FROM ga4_transactions WHERE date BETWEEN $1 AND $2", [from, to]);
    for (let i = 0; i < data.length; i += 5000) {
      await client.query(
        `INSERT INTO ga4_transactions
           (date, transaction_id, source_medium, campaign_name, google_ads_campaign_name, landing_page, purchase_revenue, transactions)
         SELECT date, transaction_id, source_medium, campaign_name, google_ads_campaign_name, landing_page, purchase_revenue, transactions
         FROM jsonb_populate_recordset(NULL::ga4_transactions, $1::jsonb)
         ON CONFLICT (date, transaction_id, source_medium, campaign_name, google_ads_campaign_name, landing_page) DO UPDATE SET
           purchase_revenue = ga4_transactions.purchase_revenue + EXCLUDED.purchase_revenue,
           transactions = ga4_transactions.transactions + EXCLUDED.transactions`,
        [JSON.stringify(data.slice(i, i + 5000))],
      );
    }
  });
  console.log(`[ga4] ga4_transactions ${from}..${to}: ${data.length} filas`);
}
