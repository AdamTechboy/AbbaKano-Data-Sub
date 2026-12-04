import { ApiError, api, apiData, isApiConfigured, getApiConfigError } from '@/lib/api';
import type { DataPlan } from '@/types/records';

export type { DataPlan };

/**
 * Data plan catalogue from the platform backend (authoritative prices).
 * The old Supabase Edge Function call has been replaced with the REST API.
 */

export interface ApiDataPlan {
  planCode: string;
  network: string;
  name: string;
  volumeMb: number;
  validityDays: number;
  category: string;
  priceKobo: number;
  priceNaira: number;
}

const planCache = new Map<string, { plans: DataPlan[]; expiresAt: number }>();
const planRequests = new Map<string, Promise<DataPlan[]>>();

function planCapacity(label: string) {
  const match = label.match(/(\d+(?:\.\d+)?)\s*(KB|MB|GB|TB)/i);
  if (!match) return Number.POSITIVE_INFINITY;
  const amount = Number(match[1]);
  const unit = match[2].toUpperCase();
  return amount * (unit === 'KB' ? 1 / 1024 : unit === 'GB' ? 1024 : unit === 'TB' ? 1024 * 1024 : 1);
}

function sortPlans(plans: DataPlan[]) {
  return [...plans].sort((a, b) => {
    const capacityDifference = planCapacity(a.dataAmount) - planCapacity(b.dataAmount);
    if (capacityDifference !== 0) return capacityDifference;
    const priceDifference = a.price - b.price;
    if (priceDifference !== 0) return priceDifference;
    return a.dataAmount.localeCompare(b.dataAmount, undefined, { numeric: true, sensitivity: 'base' });
  });
}

function mapApiPlan(plan: ApiDataPlan, network: string): DataPlan {
  return {
    id: `${network}-${plan.planCode}`,
    network: network as DataPlan['network'],
    type: (plan.category || 'GENERAL') as DataPlan['type'],
    planType: plan.category || 'GENERAL',
    dataAmount: plan.name,
    validity: plan.validityDays ? `${plan.validityDays} days` : '',
    price: plan.priceNaira ?? plan.priceKobo / 100,
    resellerDiscount: 0,
    planToken: plan.planCode,
    purchaseAvailable: true,
  };
}

export const fetchDataPlans = async (
  network = 'MTN',
  category?: 'GENERAL' | 'SME' | 'GIFTING' | 'DIRECT',
): Promise<DataPlan[]> => {
  const cacheKey = network.toUpperCase();
  const cached = planCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return category
      ? cached.plans.filter((plan) => (plan.type || plan.planType || '').toUpperCase() === category)
      : cached.plans;
  }
  const pending = planRequests.get(cacheKey);
  if (pending) {
    const plans = await pending;
    return category
      ? plans.filter((plan) => (plan.type || plan.planType || '').toUpperCase() === category)
      : plans;
  }

  const executeRequest = async (): Promise<DataPlan[]> => {
    try {
      const payload = await apiData<{ plans: ApiDataPlan[] }>(
        `/api/v1/services/data/plans?network=${encodeURIComponent(network.toUpperCase())}`
      );
      const plans = sortPlans((payload.plans || []).map((p) => mapApiPlan(p, network.toUpperCase())));
      planCache.set(cacheKey, { plans, expiresAt: Date.now() + 5 * 60 * 1000 });
      return plans;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SETUP_REQUIRED') {
        throw new ApiError('Data plans are unavailable until the platform database is configured.', err.status, err.code);
      }
      throw new ApiError(
        err instanceof ApiError ? err.message : 'Could not load data plans right now.',
        err instanceof ApiError ? err.status : 0
      );
    } finally {
      planRequests.delete(cacheKey);
    }
  };

  const request = executeRequest();
  planRequests.set(cacheKey, request);
  const plans = await request;
  return category
    ? plans.filter((plan) => (plan.type || plan.planType || '').toUpperCase() === category)
    : plans;
};

export const getCachedPlans = (
  network = 'MTN',
  category?: 'GENERAL' | 'SME' | 'GIFTING' | 'DIRECT',
): DataPlan[] | null => {
  const cacheKey = network.toUpperCase();
  const cached = planCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() && cached.plans.length > 0) {
    return category
      ? cached.plans.filter((plan) => (plan.type || plan.planType || '').toUpperCase() === category)
      : cached.plans;
  }
  return null;
};

export const preloadDataPlans = async (): Promise<void> => {
  if (!isApiConfigured()) return;
  const networks = ['MTN', 'AIRTEL', 'GLO', '9MOBILE'];
  await Promise.allSettled(networks.map((net) => fetchDataPlans(net)));
};

export { api, apiData, getApiConfigError };
