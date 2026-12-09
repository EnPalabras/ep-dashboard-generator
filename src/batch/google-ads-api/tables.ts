import { idFrom, micros, num, optNum, type GadsRow } from "./client.ts";

// Qué se trae de la Google Ads API y a qué tabla va. Tres tipos:
// - daily: métricas por día; cada corrida reescribe el rango entero (Google sigue sumando conversiones
//   a días pasados durante la ventana de conversión).
// - snapshot: foto de la configuración; una fila por día de corrida (snapshot_date), la del día se pisa.
// - entity: catálogo vigente o historia que la API borra (change_event guarda 30 días); upsert por clave.

export type Row = Record<string, unknown>;

interface Base {
  table: string;
  key: string[];
  map: (r: GadsRow) => Row;
}
export interface DailySpec extends Base {
  kind: "daily";
  query: (from: string, to: string) => string;
  sum?: string[];
}
export interface SnapshotSpec extends Base {
  kind: "snapshot";
  query: string;
}
export interface EntitySpec extends Base {
  kind: "entity";
  query: (since: string, until: string) => string;
}
export type Spec = DailySpec | SnapshotSpec | EntitySpec;

const METRICS = "metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.conversions_value";
const SUM = ["cost", "clicks", "impressions", "conversions", "conversions_value"];
const metrics = (r: GadsRow) => ({
  cost: micros(r.metrics?.costMicros),
  clicks: num(r.metrics?.clicks),
  impressions: num(r.metrics?.impressions),
  conversions: num(r.metrics?.conversions),
  conversions_value: num(r.metrics?.conversionsValue),
});
const range = (from: string, to: string) => `segments.date BETWEEN '${from}' AND '${to}'`;

export const SPECS: Spec[] = [
  {
    kind: "daily",
    table: "gads_campaign_daily",
    key: ["date", "campaign_id"],
    query: (from, to) => `SELECT segments.date, campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type,
      campaign.bidding_strategy_type, ${METRICS}, metrics.all_conversions, metrics.all_conversions_value,
      metrics.conversions_by_conversion_date, metrics.conversions_value_by_conversion_date,
      metrics.search_impression_share, metrics.search_budget_lost_impression_share, metrics.search_rank_lost_impression_share,
      metrics.search_top_impression_share, metrics.search_absolute_top_impression_share,
      metrics.search_budget_lost_top_impression_share, metrics.search_rank_lost_top_impression_share
      FROM campaign WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      campaign_name: r.campaign.name,
      status: r.campaign.status,
      channel_type: r.campaign.advertisingChannelType,
      bidding_strategy_type: r.campaign.biddingStrategyType,
      ...metrics(r),
      all_conversions: num(r.metrics.allConversions),
      all_conversions_value: num(r.metrics.allConversionsValue),
      conversions_by_conversion_date: num(r.metrics.conversionsByConversionDate),
      conversions_value_by_conversion_date: num(r.metrics.conversionsValueByConversionDate),
      search_impression_share: optNum(r.metrics.searchImpressionShare),
      search_budget_lost_impression_share: optNum(r.metrics.searchBudgetLostImpressionShare),
      search_rank_lost_impression_share: optNum(r.metrics.searchRankLostImpressionShare),
      search_top_impression_share: optNum(r.metrics.searchTopImpressionShare),
      search_absolute_top_impression_share: optNum(r.metrics.searchAbsoluteTopImpressionShare),
      search_budget_lost_top_impression_share: optNum(r.metrics.searchBudgetLostTopImpressionShare),
      search_rank_lost_top_impression_share: optNum(r.metrics.searchRankLostTopImpressionShare),
    }),
  },
  {
    kind: "daily",
    table: "gads_campaign_device_daily",
    key: ["date", "campaign_id", "device"],
    query: (from, to) =>
      `SELECT segments.date, segments.device, campaign.id, ${METRICS} FROM campaign WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({ date: r.segments.date, campaign_id: r.campaign.id, device: r.segments.device, ...metrics(r) }),
  },
  {
    kind: "daily",
    table: "gads_campaign_hourly",
    key: ["date", "hour", "campaign_id"],
    query: (from, to) =>
      `SELECT segments.date, segments.hour, campaign.id, ${METRICS} FROM campaign WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({ date: r.segments.date, hour: num(r.segments.hour), campaign_id: r.campaign.id, ...metrics(r) }),
  },
  {
    kind: "daily",
    table: "gads_location_daily",
    key: ["date", "campaign_id", "country_id", "region_id"],
    sum: SUM,
    query: (from, to) => `SELECT segments.date, campaign.id, user_location_view.country_criterion_id, segments.geo_target_region,
      ${METRICS} FROM user_location_view WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      country_id: r.userLocationView?.countryCriterionId ?? "",
      region_id: idFrom(r.segments.geoTargetRegion) ?? "",
      ...metrics(r),
    }),
  },
  {
    kind: "daily",
    table: "gads_conversion_lag_daily",
    key: ["date", "campaign_id", "conversion_action_name", "lag_bucket"],
    query: (from, to) => `SELECT segments.date, campaign.id, segments.conversion_action_name, segments.conversion_lag_bucket,
      metrics.conversions, metrics.conversions_value FROM campaign WHERE ${range(from, to)} AND metrics.conversions > 0`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      conversion_action_name: r.segments.conversionActionName,
      lag_bucket: r.segments.conversionLagBucket,
      conversions: num(r.metrics.conversions),
      conversions_value: num(r.metrics.conversionsValue),
    }),
  },
  {
    kind: "daily",
    table: "gads_search_terms_daily",
    key: ["date", "campaign_id", "ad_group_id", "search_term", "match_type"],
    sum: SUM,
    query: (from, to) => `SELECT segments.date, campaign.id, ad_group.id, search_term_view.search_term, search_term_view.status,
      segments.search_term_match_type, ${METRICS} FROM search_term_view WHERE ${range(from, to)}`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      ad_group_id: r.adGroup.id,
      search_term: r.searchTermView.searchTerm,
      match_type: r.segments.searchTermMatchType,
      status: r.searchTermView.status,
      ...metrics(r),
    }),
  },
  {
    kind: "daily",
    table: "gads_product_daily",
    key: ["date", "campaign_id", "product_item_id"],
    sum: SUM,
    query: (from, to) => `SELECT segments.date, campaign.id, segments.product_item_id, segments.product_title, segments.product_type_l1,
      segments.product_custom_attribute0, segments.product_custom_attribute1, segments.product_custom_attribute2,
      segments.product_custom_attribute3, segments.product_custom_attribute4, ${METRICS}
      FROM shopping_performance_view WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      product_item_id: r.segments.productItemId ?? "",
      product_title: r.segments.productTitle ?? null,
      product_type_l1: r.segments.productTypeL1 ?? null,
      custom_attribute0: r.segments.productCustomAttribute0 ?? null,
      custom_attribute1: r.segments.productCustomAttribute1 ?? null,
      custom_attribute2: r.segments.productCustomAttribute2 ?? null,
      custom_attribute3: r.segments.productCustomAttribute3 ?? null,
      custom_attribute4: r.segments.productCustomAttribute4 ?? null,
      ...metrics(r),
    }),
  },
  {
    kind: "daily",
    table: "gads_asset_group_daily",
    key: ["date", "asset_group_id"],
    query: (from, to) => `SELECT segments.date, campaign.id, asset_group.id, asset_group.name, asset_group.status, asset_group.ad_strength,
      ${METRICS} FROM asset_group WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({
      date: r.segments.date,
      asset_group_id: r.assetGroup.id,
      campaign_id: r.campaign.id,
      asset_group_name: r.assetGroup.name,
      status: r.assetGroup.status,
      ad_strength: r.assetGroup.adStrength,
      ...metrics(r),
    }),
  },
  {
    kind: "daily",
    table: "gads_keyword_daily",
    key: ["date", "ad_group_id", "criterion_id"],
    query: (from, to) => `SELECT segments.date, campaign.id, ad_group.id, ad_group_criterion.criterion_id, ad_group_criterion.keyword.text,
      ad_group_criterion.keyword.match_type, ad_group_criterion.status, metrics.historical_quality_score,
      metrics.historical_creative_quality_score, metrics.historical_landing_page_quality_score, metrics.historical_search_predicted_ctr,
      ${METRICS} FROM keyword_view WHERE ${range(from, to)} AND metrics.impressions > 0`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      ad_group_id: r.adGroup.id,
      criterion_id: r.adGroupCriterion.criterionId,
      keyword: r.adGroupCriterion.keyword?.text ?? null,
      match_type: r.adGroupCriterion.keyword?.matchType ?? null,
      status: r.adGroupCriterion.status,
      quality_score: optNum(r.metrics.historicalQualityScore),
      creative_quality: r.metrics.historicalCreativeQualityScore ?? null,
      landing_page_quality: r.metrics.historicalLandingPageQualityScore ?? null,
      predicted_ctr: r.metrics.historicalSearchPredictedCtr ?? null,
      ...metrics(r),
    }),
  },
  {
    kind: "daily",
    table: "gads_landing_page_daily",
    key: ["date", "campaign_id", "url"],
    sum: SUM,
    query: (from, to) => `SELECT segments.date, campaign.id, expanded_landing_page_view.expanded_final_url, ${METRICS}
      FROM expanded_landing_page_view WHERE ${range(from, to)} AND metrics.cost_micros > 0`,
    map: (r) => ({
      date: r.segments.date,
      campaign_id: r.campaign.id,
      url: r.expandedLandingPageView.expandedFinalUrl ?? "",
      ...metrics(r),
    }),
  },
  {
    kind: "snapshot",
    table: "gads_campaign_config",
    key: ["snapshot_date", "campaign_id"],
    query: `SELECT campaign.id, campaign.name, campaign.status, campaign.serving_status, campaign.primary_status,
      campaign.primary_status_reasons, campaign.advertising_channel_type, campaign.bidding_strategy_type, campaign.bidding_strategy,
      campaign_budget.id, campaign_budget.amount_micros, campaign_budget.delivery_method, campaign_budget.explicitly_shared,
      campaign.target_cpa.target_cpa_micros, campaign.maximize_conversions.target_cpa_micros, campaign.target_roas.target_roas,
      campaign.maximize_conversion_value.target_roas, campaign.start_date_time, campaign.end_date_time
      FROM campaign WHERE campaign.status != 'REMOVED'`,
    map: (r) => ({
      campaign_id: r.campaign.id,
      campaign_name: r.campaign.name,
      status: r.campaign.status,
      serving_status: r.campaign.servingStatus ?? null,
      primary_status: r.campaign.primaryStatus ?? null,
      primary_status_reasons: r.campaign.primaryStatusReasons ?? [],
      channel_type: r.campaign.advertisingChannelType,
      bidding_strategy_type: r.campaign.biddingStrategyType ?? null,
      portfolio_strategy_id: idFrom(r.campaign.biddingStrategy),
      budget_id: r.campaignBudget?.id ?? null,
      daily_budget: r.campaignBudget?.amountMicros == null ? null : micros(r.campaignBudget.amountMicros),
      budget_delivery: r.campaignBudget?.deliveryMethod ?? null,
      budget_shared: r.campaignBudget?.explicitlyShared ?? null,
      target_cpa:
        r.campaign.targetCpa?.targetCpaMicros != null
          ? micros(r.campaign.targetCpa.targetCpaMicros)
          : r.campaign.maximizeConversions?.targetCpaMicros != null
            ? micros(r.campaign.maximizeConversions.targetCpaMicros)
            : null,
      target_roas: optNum(r.campaign.targetRoas?.targetRoas ?? r.campaign.maximizeConversionValue?.targetRoas),
      start_date_time: r.campaign.startDateTime ?? null,
      end_date_time: r.campaign.endDateTime ?? null,
    }),
  },
  {
    kind: "snapshot",
    table: "gads_asset_group_assets",
    key: ["snapshot_date", "asset_group_id", "asset_id", "field_type"],
    query: `SELECT asset_group.id, asset_group.campaign, asset.id, asset.type, asset.name, asset.text_asset.text,
      asset.image_asset.full_size.url, asset.youtube_video_asset.youtube_video_id, asset_group_asset.field_type,
      asset_group_asset.status, asset_group_asset.primary_status, asset_group_asset.primary_status_reasons, asset_group_asset.source
      FROM asset_group_asset WHERE asset_group_asset.status != 'REMOVED'`,
    map: (r) => ({
      asset_group_id: r.assetGroup.id,
      campaign_id: idFrom(r.assetGroup.campaign),
      asset_id: r.asset.id,
      field_type: r.assetGroupAsset.fieldType,
      asset_type: r.asset.type,
      status: r.assetGroupAsset.status,
      primary_status: r.assetGroupAsset.primaryStatus ?? null,
      primary_status_reasons: r.assetGroupAsset.primaryStatusReasons ?? [],
      source: r.assetGroupAsset.source ?? null,
      text: r.asset.textAsset?.text ?? r.asset.name ?? null,
      url:
        r.asset.imageAsset?.fullSize?.url ??
        (r.asset.youtubeVideoAsset?.youtubeVideoId ? `https://youtu.be/${r.asset.youtubeVideoAsset.youtubeVideoId}` : null),
    }),
  },
  {
    kind: "snapshot",
    table: "gads_asset_group_listing_filters",
    key: ["snapshot_date", "asset_group_id", "filter_id"],
    query: `SELECT asset_group_listing_group_filter.asset_group, asset_group_listing_group_filter.id,
      asset_group_listing_group_filter.type, asset_group_listing_group_filter.parent_listing_group_filter,
      asset_group_listing_group_filter.listing_source, asset_group_listing_group_filter.case_value.product_item_id.value,
      asset_group_listing_group_filter.case_value.product_brand.value, asset_group_listing_group_filter.case_value.product_type.value,
      asset_group_listing_group_filter.case_value.product_type.level, asset_group_listing_group_filter.case_value.product_custom_attribute.value,
      asset_group_listing_group_filter.case_value.product_custom_attribute.index,
      asset_group_listing_group_filter.case_value.product_category.category_id, asset_group_listing_group_filter.case_value.product_category.level,
      asset_group_listing_group_filter.case_value.product_condition.condition, asset_group_listing_group_filter.case_value.product_channel.channel
      FROM asset_group_listing_group_filter`,
    map: (r) => {
      const f = r.assetGroupListingGroupFilter;
      return {
        asset_group_id: idFrom(f.assetGroup),
        filter_id: f.id,
        parent_filter_id: f.parentListingGroupFilter ? f.parentListingGroupFilter.split("~").pop() : null,
        type: f.type,
        listing_source: f.listingSource ?? null,
        case_value: f.caseValue ?? null,
      };
    },
  },
  {
    kind: "snapshot",
    table: "gads_asset_group_signals",
    key: ["snapshot_date", "asset_group_id", "signal_id"],
    query: `SELECT asset_group_signal.resource_name, asset_group_signal.asset_group, asset_group_signal.search_theme.text,
      asset_group_signal.audience.audience, asset_group_signal.approval_status FROM asset_group_signal`,
    map: (r) => {
      const s = r.assetGroupSignal;
      return {
        asset_group_id: idFrom(s.assetGroup),
        signal_id: s.resourceName.split("~").pop(),
        search_theme: s.searchTheme?.text ?? null,
        audience_id: idFrom(s.audience?.audience),
        approval_status: s.approvalStatus ?? null,
      };
    },
  },
  {
    kind: "snapshot",
    table: "gads_keyword_quality",
    key: ["snapshot_date", "ad_group_id", "criterion_id"],
    query: `SELECT campaign.id, ad_group.id, ad_group_criterion.criterion_id, ad_group_criterion.keyword.text,
      ad_group_criterion.keyword.match_type, ad_group_criterion.status, ad_group_criterion.quality_info.quality_score,
      ad_group_criterion.quality_info.creative_quality_score, ad_group_criterion.quality_info.post_click_quality_score,
      ad_group_criterion.quality_info.search_predicted_ctr FROM keyword_view WHERE ad_group_criterion.status != 'REMOVED'`,
    map: (r) => ({
      campaign_id: r.campaign.id,
      ad_group_id: r.adGroup.id,
      criterion_id: r.adGroupCriterion.criterionId,
      keyword: r.adGroupCriterion.keyword?.text ?? null,
      match_type: r.adGroupCriterion.keyword?.matchType ?? null,
      status: r.adGroupCriterion.status,
      quality_score: optNum(r.adGroupCriterion.qualityInfo?.qualityScore),
      creative_quality: r.adGroupCriterion.qualityInfo?.creativeQualityScore ?? null,
      post_click_quality: r.adGroupCriterion.qualityInfo?.postClickQualityScore ?? null,
      predicted_ctr: r.adGroupCriterion.qualityInfo?.searchPredictedCtr ?? null,
    }),
  },
  {
    kind: "snapshot",
    table: "gads_recommendations",
    key: ["snapshot_date", "recommendation_id"],
    query: `SELECT recommendation.resource_name, recommendation.type, recommendation.campaign, recommendation.dismissed,
      recommendation.impact FROM recommendation`,
    map: (r) => ({
      recommendation_id: r.recommendation.resourceName.split("/").pop(),
      type: r.recommendation.type,
      campaign_id: idFrom(r.recommendation.campaign),
      dismissed: r.recommendation.dismissed ?? false,
      base_metrics: r.recommendation.impact?.baseMetrics ?? null,
      potential_metrics: r.recommendation.impact?.potentialMetrics ?? null,
    }),
  },
  {
    kind: "snapshot",
    table: "gads_recommendation_subscriptions",
    key: ["snapshot_date", "type"],
    query: `SELECT recommendation_subscription.type, recommendation_subscription.status, recommendation_subscription.create_date_time,
      recommendation_subscription.modify_date_time FROM recommendation_subscription`,
    map: (r) => ({
      type: r.recommendationSubscription.type,
      status: r.recommendationSubscription.status,
      created_at_google: r.recommendationSubscription.createDateTime ?? null,
      modified_at_google: r.recommendationSubscription.modifyDateTime ?? null,
    }),
  },
  {
    kind: "snapshot",
    table: "gads_campaign_negatives",
    key: ["snapshot_date", "campaign_id", "criterion_id"],
    query: `SELECT campaign.id, campaign_criterion.criterion_id, campaign_criterion.type, campaign_criterion.keyword.text,
      campaign_criterion.keyword.match_type, campaign_criterion.status FROM campaign_criterion WHERE campaign_criterion.negative = TRUE`,
    map: (r) => ({
      campaign_id: r.campaign.id,
      criterion_id: r.campaignCriterion.criterionId,
      type: r.campaignCriterion.type,
      keyword: r.campaignCriterion.keyword?.text ?? null,
      match_type: r.campaignCriterion.keyword?.matchType ?? null,
      status: r.campaignCriterion.status ?? null,
    }),
  },
  {
    kind: "snapshot",
    table: "gads_shared_sets",
    key: ["snapshot_date", "shared_set_id"],
    query: `SELECT shared_set.id, shared_set.name, shared_set.type, shared_set.status, shared_set.member_count FROM shared_set`,
    map: (r) => ({
      shared_set_id: r.sharedSet.id,
      name: r.sharedSet.name,
      type: r.sharedSet.type,
      status: r.sharedSet.status,
      member_count: num(r.sharedSet.memberCount),
    }),
  },
  {
    kind: "snapshot",
    table: "gads_shared_criteria",
    key: ["snapshot_date", "shared_set_id", "criterion_id"],
    query: `SELECT shared_criterion.resource_name, shared_criterion.criterion_id, shared_criterion.type, shared_criterion.keyword.text,
      shared_criterion.keyword.match_type FROM shared_criterion`,
    map: (r) => ({
      shared_set_id: idFrom(r.sharedCriterion.resourceName),
      criterion_id: r.sharedCriterion.criterionId,
      type: r.sharedCriterion.type,
      keyword: r.sharedCriterion.keyword?.text ?? null,
      match_type: r.sharedCriterion.keyword?.matchType ?? null,
    }),
  },
  {
    kind: "snapshot",
    table: "gads_campaign_shared_sets",
    key: ["snapshot_date", "campaign_id", "shared_set_id"],
    query: `SELECT campaign.id, shared_set.id, campaign_shared_set.status FROM campaign_shared_set`,
    map: (r) => ({ campaign_id: r.campaign.id, shared_set_id: r.sharedSet.id, status: r.campaignSharedSet.status }),
  },
  {
    kind: "snapshot",
    table: "gads_assets",
    key: ["snapshot_date", "asset_id"],
    query: `SELECT asset.id, asset.type, asset.name, asset.final_urls, asset.sitelink_asset.link_text, asset.sitelink_asset.description1,
      asset.sitelink_asset.description2, asset.callout_asset.callout_text, asset.promotion_asset.promotion_target,
      asset.promotion_asset.percent_off, asset.promotion_asset.money_amount_off.amount_micros, asset.promotion_asset.promotion_code,
      asset.price_asset.type, asset.price_asset.price_offerings, asset.structured_snippet_asset.header,
      asset.structured_snippet_asset.values, asset.policy_summary.approval_status
      FROM asset WHERE asset.type IN ('SITELINK', 'CALLOUT', 'PROMOTION', 'PRICE', 'STRUCTURED_SNIPPET')`,
    map: (r) => {
      const a = r.asset;
      const promo = a.promotionAsset;
      return {
        asset_id: a.id,
        type: a.type,
        name: a.name ?? null,
        text:
          a.sitelinkAsset?.linkText ??
          a.calloutAsset?.calloutText ??
          promo?.promotionTarget ??
          a.structuredSnippetAsset?.header ??
          a.priceAsset?.type ??
          null,
        final_url: a.finalUrls?.[0] ?? null,
        approval_status: a.policySummary?.approvalStatus ?? null,
        detail:
          a.sitelinkAsset ?? a.calloutAsset ?? a.structuredSnippetAsset ?? a.priceAsset ??
          (promo
            ? { ...promo, moneyAmountOff: promo.moneyAmountOff ? micros(promo.moneyAmountOff.amountMicros) : undefined }
            : null),
      };
    },
  },
  {
    kind: "snapshot",
    table: "gads_campaign_assets",
    key: ["snapshot_date", "campaign_id", "asset_id", "field_type"],
    query: `SELECT campaign.id, asset.id, campaign_asset.field_type, campaign_asset.status, campaign_asset.source
      FROM campaign_asset WHERE campaign_asset.status != 'REMOVED'`,
    map: (r) => ({
      campaign_id: r.campaign.id,
      asset_id: r.asset.id,
      field_type: r.campaignAsset.fieldType,
      status: r.campaignAsset.status,
      source: r.campaignAsset.source ?? null,
    }),
  },
  {
    kind: "entity",
    table: "gads_conversion_actions",
    key: ["conversion_action_id"],
    query: () => `SELECT conversion_action.id, conversion_action.name, conversion_action.category, conversion_action.status,
      conversion_action.type, conversion_action.primary_for_goal, conversion_action.counting_type, conversion_action.origin,
      conversion_action.include_in_conversions_metric FROM conversion_action`,
    map: (r) => {
      const c = r.conversionAction;
      return {
        conversion_action_id: c.id,
        name: c.name,
        category: c.category,
        status: c.status,
        type: c.type,
        primary_for_goal: c.primaryForGoal ?? null,
        counting_type: c.countingType ?? null,
        origin: c.origin ?? null,
        include_in_conversions: c.includeInConversionsMetric ?? null,
      };
    },
  },
  {
    kind: "entity",
    table: "gads_geo_targets",
    key: ["geo_target_id"],
    query: () => `SELECT geo_target_constant.id, geo_target_constant.name, geo_target_constant.canonical_name,
      geo_target_constant.country_code, geo_target_constant.target_type FROM geo_target_constant
      WHERE geo_target_constant.country_code = 'AR' AND geo_target_constant.target_type IN ('Country', 'Province')`,
    map: (r) => ({
      geo_target_id: r.geoTargetConstant.id,
      name: r.geoTargetConstant.name,
      canonical_name: r.geoTargetConstant.canonicalName ?? null,
      country_code: r.geoTargetConstant.countryCode ?? null,
      target_type: r.geoTargetConstant.targetType ?? null,
    }),
  },
  {
    kind: "entity",
    table: "gads_change_events",
    key: ["change_id"],
    query: (since, until) => `SELECT change_event.resource_name, change_event.change_date_time, change_event.change_resource_type,
      change_event.resource_change_operation, change_event.changed_fields, change_event.old_resource, change_event.new_resource,
      change_event.campaign, change_event.ad_group, change_event.client_type, change_event.user_email FROM change_event
      WHERE change_event.change_date_time >= '${since}' AND change_event.change_date_time <= '${until}' ORDER BY change_event.change_date_time LIMIT 10000`,
    map: (r) => {
      const e = r.changeEvent;
      return {
        change_id: e.resourceName.split("/").pop(),
        changed_at: `${e.changeDateTime} America/Argentina/Buenos_Aires`,
        resource_type: e.changeResourceType,
        operation: e.resourceChangeOperation,
        changed_fields: e.changedFields ?? null,
        old_resource: e.oldResource ?? null,
        new_resource: e.newResource ?? null,
        campaign_id: idFrom(e.campaign),
        ad_group_id: idFrom(e.adGroup),
        client_type: e.clientType ?? null,
        user_email: e.userEmail ?? null,
      };
    },
  },
];
