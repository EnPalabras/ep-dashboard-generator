import { ga4CredsFromEnv, getAccessToken } from "../ga4/client.ts";

// Cliente de la Google Ads API (REST, GAQL por googleAds:search, paginado por nextPageToken).
// Entra con la service account del batch de GA4, agregada como "Solo lectura" en la cuenta de Google Ads.
// Desde 2026 no hace falta developer token: el acceso depende del nivel del proyecto de Cloud
// (EnPalabras Analytics, nivel Explorador: 2.880 operaciones por día, cada página cuenta como una).
// La cuenta no cuelga de un MCC propio, así que tampoco va login-customer-id.

const API = "https://googleads.googleapis.com/v24";
const SCOPE = "https://www.googleapis.com/auth/adwords";

export const CUSTOMER_ID = (process.env.GOOGLE_ADS_CUSTOMER_ID ?? "5671286615").replace(/-/g, "");

export type GadsRow = Record<string, any>;

let token: { value: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  if (token && token.expires > Date.now()) return token.value;
  const creds = ga4CredsFromEnv();
  if (!creds) throw new Error("GA_SERVICE_ACCOUNT_EMAIL y GA_PRIVATE_KEY son requeridas para Google Ads");
  token = { value: await getAccessToken(creds.clientEmail, creds.privateKey, SCOPE), expires: Date.now() + 50 * 60_000 };
  return token.value;
}

export let operations = 0;

export async function search(query: string): Promise<GadsRow[]> {
  const out: GadsRow[] = [];
  let pageToken: string | undefined;
  do {
    operations++;
    const res = await fetch(`${API}/customers/${CUSTOMER_ID}/googleAds:search`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, ...(pageToken ? { pageToken } : {}) }),
    });
    const json = (await res.json()) as { results?: GadsRow[]; nextPageToken?: string; error?: any };
    if (!res.ok) {
      const detail = json.error?.details?.[0]?.errors?.map((e: any) => e.message).join("; ");
      throw new Error(`Google Ads ${res.status}: ${detail ?? json.error?.message ?? "sin detalle"}`);
    }
    out.push(...(json.results ?? []));
    pageToken = json.nextPageToken;
  } while (pageToken);
  return out;
}

export const micros = (v: unknown) => (v == null ? 0 : Number(v) / 1e6);
export const num = (v: unknown) => (v == null ? 0 : Number(v));
export const optNum = (v: unknown) => (v == null ? null : Number(v));
export const idFrom = (resourceName: unknown) => (typeof resourceName === "string" ? resourceName.split("/").pop()!.split("~")[0] : null);
