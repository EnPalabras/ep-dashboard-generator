// Insights de un media (post o historia). Las métricas con breakdown se piden aparte: la API rechaza
// mezclarlas con las que no lo admiten ("Incompatible breakdowns").

export const BASE = "https://graph.facebook.com/v25.0";

export interface Metric { value: number; breakdown: Record<string, number> }

interface Datum {
  name: string;
  values?: { value: number }[];
  total_value?: { value: number; breakdowns?: { results?: { dimension_values: string[]; value: number }[] }[] };
}

export async function mediaInsights(
  mediaId: string,
  metrics: string[],
  breakdown?: string,
): Promise<Record<string, Metric> | null> {
  const token = process.env.META_ACCESS_TOKEN;
  const q = `metric=${metrics.join(",")}${breakdown ? `&breakdown=${breakdown}` : ""}`;
  const res = await fetch(`${BASE}/${mediaId}/insights?${q}&access_token=${token}`);
  const json = (await res.json().catch(() => ({}))) as { data?: Datum[]; error?: { message?: string } };
  if (!res.ok || json.error) {
    console.log(`[instagram] insights ${mediaId} (${metrics.join(",")}): ${json.error?.message ?? res.status}`);
    return null;
  }
  const out: Record<string, Metric> = {};
  for (const d of json.data ?? []) {
    const results = d.total_value?.breakdowns?.flatMap((b) => b.results ?? []) ?? [];
    out[d.name] = {
      value: Number(d.total_value?.value ?? d.values?.[0]?.value) || 0,
      breakdown: Object.fromEntries(results.map((r) => [r.dimension_values[0], Number(r.value) || 0])),
    };
  }
  return out;
}
