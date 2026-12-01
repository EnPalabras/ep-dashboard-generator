import "dotenv/config";
import pool from "../../server/db/pool.ts";
import { BASE, mediaInsights } from "./insights.ts";

// Historias de Instagram → analytics.instagram_stories (sólo v2). /stories devuelve sólo las vivas
// (últimas 24 h): cada corrida pisa los números con los últimos, y la última antes de que venza queda.
// Corre cada 2 horas (instagram-stories.yml, disparado desde en-palabras-core) y en cada batch.

interface Story { id: string; media_type?: string; permalink?: string; timestamp: string }

const BASE_METRICS = ["reach", "views", "replies", "shares", "total_interactions", "link_clicks", "profile_visits", "follows"];
const COLS = [
  "media_id", "timestamp", "date", "media_type", "permalink",
  ...BASE_METRICS, "profile_activity", "bio_link_clicks",
  "navigation", "tap_forward", "tap_back", "tap_exit", "swipe_forward",
];

export async function fetchAndStoreInstagramStories() {
  const igId = process.env.META_INSTAGRAM_ACCOUNT_ID;
  const token = process.env.META_ACCESS_TOKEN;
  if (!igId || !token) throw new Error("META_INSTAGRAM_ACCOUNT_ID y META_ACCESS_TOKEN son requeridas para IG stories");

  const stories: Story[] = [];
  let url: string | null = `${BASE}/${igId}/stories?fields=id,media_type,permalink,timestamp&limit=50&access_token=${token}`;
  while (url) {
    const res = await fetch(url);
    const json = (await res.json()) as { data?: Story[]; paging?: { next?: string }; error?: { message?: string } };
    if (json.error) throw new Error(`IG stories error: ${json.error.message}`);
    stories.push(...(json.data ?? []));
    url = json.paging?.next ?? null;
  }

  let stored = 0;
  for (const s of stories) {
    const [base, activity, nav] = await Promise.all([
      mediaInsights(s.id, BASE_METRICS),
      mediaInsights(s.id, ["profile_activity"], "action_type"),
      mediaInsights(s.id, ["navigation"], "story_navigation_action_type"),
    ]);
    const n = nav?.navigation;
    const values = [
      s.id, s.timestamp, artDate(s.timestamp), s.media_type ?? null, s.permalink ?? null,
      ...BASE_METRICS.map((m) => base?.[m]?.value ?? null),
      activity?.profile_activity?.value ?? null,
      activity ? (activity.profile_activity?.breakdown.bio_link_clicked ?? 0) : null,
      n?.value ?? null,
      ...["tap_forward", "tap_back", "tap_exit", "swipe_forward"].map((k) => (n ? (n.breakdown[k] ?? 0) : null)),
    ];
    const metricCols = COLS.slice(5);
    await pool.query(
      `INSERT INTO analytics.instagram_stories (${COLS.join(", ")})
       VALUES (${COLS.map((_, i) => `$${i + 1}`).join(", ")})
       ON CONFLICT (media_id) DO UPDATE SET
         ${metricCols.map((c) => `${c} = COALESCE(EXCLUDED.${c}, instagram_stories.${c})`).join(", ")},
         updated_at = now()`,
      values,
    );
    stored++;
  }
  console.log(`[instagram-stories] ${stored} historias vivas actualizadas`);
}

function artDate(ts: string): string {
  return new Date(new Date(ts).getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

if (import.meta.main) {
  await fetchAndStoreInstagramStories();
  await pool.end();
}
