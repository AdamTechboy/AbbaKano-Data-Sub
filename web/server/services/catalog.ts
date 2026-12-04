import { PoolClient } from 'pg';
import { query, queryOne } from '@/server/database/db';

/**
 * Catalog access: networks, data plans and biller products. The admin
 * dashboard manages these rows; customers only ever see what is here.
 */

export interface Network {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface DataPlan {
  id: string;
  network_code: string;
  plan_code: string;
  name: string;
  volume_mb: number;
  validity_days: number;
  category: string;
  cost_price_kobo: number;
  retail_price_kobo: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  sku: string;
  service_type: 'airtime' | 'electricity' | 'cable_tv' | 'education';
  network_code: string | null;
  provider_code: string | null;
  name: string;
  amount_type: 'fixed' | 'variable';
  fixed_price_kobo: number | null;
  min_amount_kobo: number | null;
  max_amount_kobo: number | null;
  cost_price_kobo: number;
  retail_price_kobo: number;
  is_active: boolean;
  metadata: Record<string, unknown> | null;
}

export async function listNetworks(): Promise<Network[]> {
  const res = await query<Network>(
    `SELECT id, code, name, is_active FROM networks WHERE is_active = true ORDER BY name`
  );
  return res.rows;
}

export async function listDataPlans(network?: string): Promise<DataPlan[]> {
  if (network) {
    const res = await query<DataPlan>(
      `SELECT id, network_code, plan_code, name, volume_mb, validity_days, category,
              cost_price_kobo, retail_price_kobo, is_active
         FROM data_plans
        WHERE is_active = true AND network_code = $1
        ORDER BY volume_mb ASC`,
      [network.toUpperCase()]
    );
    return res.rows;
  }
  const res = await query<DataPlan>(
    `SELECT id, network_code, plan_code, name, volume_mb, validity_days, category,
            cost_price_kobo, retail_price_kobo, is_active
       FROM data_plans
      WHERE is_active = true
      ORDER BY network_code, volume_mb ASC`
  );
  return res.rows;
}

export async function findDataPlan(planCode: string, network?: string): Promise<DataPlan | null> {
  return queryOne<DataPlan>(
    `SELECT id, network_code, plan_code, name, volume_mb, validity_days, category,
            cost_price_kobo, retail_price_kobo, is_active
       FROM data_plans
      WHERE plan_code = $1 AND is_active = true ${network ? 'AND network_code = $2' : ''}
      LIMIT 1`,
    network ? [planCode, network.toUpperCase()] : [planCode]
  );
}

export async function listProducts(serviceType: string): Promise<Product[]> {
  const res = await query<Product>(
    `SELECT id, sku, service_type, network_code, provider_code, name, amount_type,
            fixed_price_kobo, min_amount_kobo, max_amount_kobo, cost_price_kobo,
            retail_price_kobo, is_active, metadata
       FROM products
      WHERE is_active = true AND service_type = $1
      ORDER BY name ASC`,
    [serviceType]
  );
  return res.rows;
}

export async function findProduct(serviceType: string, key: string): Promise<Product | null> {
  // Match by SKU or provider/network code within a service.
  return queryOne<Product>(
    `SELECT id, sku, service_type, network_code, provider_code, name, amount_type,
            fixed_price_kobo, min_amount_kobo, max_amount_kobo, cost_price_kobo,
            retail_price_kobo, is_active, metadata
       FROM products
      WHERE is_active = true AND service_type = $1 AND (sku = $2 OR provider_code = $2 OR network_code = $2)
      ORDER BY amount_type ASC
      LIMIT 1`,
    [serviceType, key]
  );
}

export async function appSetting(key: string): Promise<unknown | null> {
  const row = await queryOne<{ value: unknown }>(
    `SELECT value FROM app_settings WHERE key = $1`,
    [key]
  );
  return row?.value ?? null;
}

export async function isFeatureEnabled(key: string, fallback = true): Promise<boolean> {
  const value = await appSetting(key);
  if (typeof value === 'boolean') return value;
  return fallback;
}
