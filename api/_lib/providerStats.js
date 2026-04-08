// api/_lib/providerStats.js — Provider Usage Tracking and Statistics Module
// Tracks calls, costs, failures, and response times per provider for the diagnostics dashboard

const providerStatsStore = new Map();

const DEFAULT_STATS = {
  totalCalls: 0,
  successCount: 0,
  failureCount: 0,
  totalCost: 0,
  totalResponseTime: 0,
  lastTest: null,
  enabled: true,
  order: 0,
};

function getOrCreateProviderStats(providerId) {
  if (!providerStatsStore.has(providerId)) {
    providerStatsStore.set(providerId, {
      metadata: { ...DEFAULT_STATS },
      calls: [],
    });
  }
  return providerStatsStore.get(providerId);
}

export function trackUsage(
  providerId,
  modelId,
  success,
  cost = 0,
  responseTime = 0
) {
  const stats = getOrCreateProviderStats(providerId);

  stats.metadata.totalCalls += 1;
  stats.metadata.totalCost += cost;
  stats.metadata.totalResponseTime += responseTime;

  if (success) {
    stats.metadata.successCount += 1;
  } else {
    stats.metadata.failureCount += 1;
  }

  stats.calls.push({
    timestamp: new Date().toISOString(),
    modelId,
    success,
    cost,
    responseTime,
  });

  const maxHistoryLength = 1000;
  if (stats.calls.length > maxHistoryLength) {
    stats.calls = stats.calls.slice(-maxHistoryLength);
  }
}

export function getProviderStats(providerId) {
  const stats = providerStatsStore.get(providerId);
  if (!stats) {
    return {
      providerId,
      ...DEFAULT_STATS,
      successRate: 0,
      avgResponseTime: 0,
    };
  }

  const { metadata, calls } = stats;
  const successRate =
    metadata.totalCalls > 0
      ? (metadata.successCount / metadata.totalCalls) * 100
      : 0;
  const avgResponseTime =
    metadata.totalCalls > 0
      ? metadata.totalResponseTime / metadata.totalCalls
      : 0;

  return {
    providerId,
    totalCalls: metadata.totalCalls,
    successCount: metadata.successCount,
    failureCount: metadata.failureCount,
    totalCost: metadata.totalCost,
    successRate: Math.round(successRate * 100) / 100,
    avgResponseTime: Math.round(avgResponseTime),
    lastTest: metadata.lastTest,
    enabled: metadata.enabled,
    order: metadata.order,
    recentCalls: calls.slice(-50),
  };
}

export function getAllProvidersStats() {
  const allStats = [];
  for (const [providerId] of providerStatsStore) {
    allStats.push(getProviderStats(providerId));
  }
  return allStats.sort((a, b) => a.order - b.order);
}

export function updateProviderStatus(providerId, enabled) {
  const stats = getOrCreateProviderStats(providerId);
  stats.metadata.enabled = enabled;
}

export function updateProviderOrder(providerId, order) {
  const stats = getOrCreateProviderStats(providerId);
  stats.metadata.order = order;
}

export function recordLastTest(providerId, result) {
  const stats = getOrCreateProviderStats(providerId);
  stats.metadata.lastTest = {
    timestamp: new Date().toISOString(),
    success: result.success,
    latency: result.latency,
    error: result.error || null,
  };
}

export function getHistory(providerId, startDate, endDate) {
  const stats = providerStatsStore.get(providerId);
  if (!stats) return [];

  let filtered = stats.calls;

  if (providerId) {
    filtered = filtered.filter((c) => c.providerId === providerId);
  }

  if (startDate) {
    const start = new Date(startDate);
    filtered = filtered.filter((c) => new Date(c.timestamp) >= start);
  }

  if (endDate) {
    const end = new Date(endDate);
    filtered = filtered.filter((c) => new Date(c.timestamp) <= end);
  }

  return filtered;
}

export function clearStats() {
  providerStatsStore.clear();
}

export default {
  trackUsage,
  getProviderStats,
  getAllProvidersStats,
  updateProviderStatus,
  updateProviderOrder,
  recordLastTest,
  getHistory,
  clearStats,
};
