-- ═══════════════════════════════════════════════════════════════════════════
-- TBC VTU Platform (TECHBOYCOPY) — Migration 0008 (seed — DEVELOPMENT DEFAULTS)
--
-- ⚠️  PLACEHOLDER PRICES: every price below is a development default. Before
-- going live, review every price in Admin → Catalogue and set your real
-- cost/retail prices from your VTU aggregator. Nothing here is a real
-- customer record and no fake users/balances are created.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Networks ────────────────────────────────────────────────────────────────
insert into networks (code, name) values
  ('MTN', 'MTN Nigeria'),
  ('AIRTEL', 'Airtel Nigeria'),
  ('GLO', 'Glo Nigeria'),
  ('9MOBILE', '9mobile Nigeria')
on conflict (code) do nothing;

-- ── Agent hierarchy (Platform Administrator → Master → Sub-agent → Customer) ─
insert into agent_levels (code, name, rank) values
  ('master_agent', 'Master Agent', 30),
  ('sub_agent', 'Sub-Agent', 20),
  ('customer', 'Customer', 0)
on conflict (code) do nothing;

-- ── Airtime products (variable amounts, placeholder prices) ─────────────────
insert into products (sku, service_type, network_code, name, amount_type, min_amount_kobo, max_amount_kobo, cost_price_kobo, retail_price_kobo) values
  ('AIRTIME-MTN', 'airtime', 'MTN', 'MTN airtime', 'variable', 5000, 1000000, 990, 1000),
  ('AIRTIME-AIRTEL', 'airtime', 'AIRTEL', 'Airtel airtime', 'variable', 5000, 1000000, 990, 1000),
  ('AIRTIME-GLO', 'airtime', 'GLO', 'Glo airtime', 'variable', 5000, 1000000, 990, 1000),
  ('AIRTIME-9MOBILE', 'airtime', '9MOBILE', '9mobile airtime', 'variable', 5000, 1000000, 990, 1000)
on conflict (sku) do nothing;

-- ── Data plans (placeholder prices — replace with your aggregator pricing) ──
insert into data_plans (network_code, plan_code, name, volume_mb, validity_days, category, cost_price_kobo, retail_price_kobo) values
  ('MTN', 'MTN-1GB-30', 'MTN 1GB (30 days)', 1024, 30, 'GENERAL', 92000, 99000),
  ('MTN', 'MTN-2GB-30', 'MTN 2GB (30 days)', 2048, 30, 'GENERAL', 178000, 185000),
  ('MTN', 'MTN-5GB-30', 'MTN 5GB (30 days)', 5120, 30, 'GENERAL', 435000, 450000),
  ('MTN', 'MTN-10GB-30', 'MTN 10GB (30 days)', 10240, 30, 'GENERAL', 860000, 890000),
  ('AIRTEL', 'AIRTEL-1GB-30', 'Airtel 1GB (30 days)', 1024, 30, 'GENERAL', 90000, 98000),
  ('AIRTEL', 'AIRTEL-2GB-30', 'Airtel 2GB (30 days)', 2048, 30, 'GENERAL', 175000, 184000),
  ('AIRTEL', 'AIRTEL-5GB-30', 'Airtel 5GB (30 days)', 5120, 30, 'GENERAL', 430000, 445000),
  ('GLO', 'GLO-1GB-30', 'Glo 1GB (30 days)', 1024, 30, 'GENERAL', 88000, 95000),
  ('GLO', 'GLO-2GB-30', 'Glo 2GB (30 days)', 2048, 30, 'GENERAL', 172000, 180000),
  ('GLO', 'GLO-5GB-30', 'Glo 5GB (30 days)', 5120, 30, 'GENERAL', 420000, 440000),
  ('9MOBILE', '9MB-1GB-30', '9mobile 1GB (30 days)', 1024, 30, 'GENERAL', 89000, 96000),
  ('9MOBILE', '9MB-2GB-30', '9mobile 2GB (30 days)', 2048, 30, 'GENERAL', 174000, 182000)
on conflict (plan_code) do nothing;

-- ── Electricity DISCOs (variable amounts) ───────────────────────────────────
insert into products (sku, service_type, provider_code, name, amount_type, min_amount_kobo, max_amount_kobo, cost_price_kobo, retail_price_kobo) values
  ('EKEDC', 'electricity', 'EKEDC', 'Eko Electricity (EKEDC)', 'variable', 100000, 5000000, 100000, 100000),
  ('IKEDC', 'electricity', 'IKEDC', 'Ikeja Electric (IKEDC)', 'variable', 100000, 5000000, 100000, 100000),
  ('AEDC', 'electricity', 'AEDC', 'Abuja Electricity (AEDC)', 'variable', 100000, 5000000, 100000, 100000),
  ('IBEDC', 'electricity', 'IBEDC', 'Ibadan Electricity (IBEDC)', 'variable', 100000, 5000000, 100000, 100000),
  ('EEDC', 'electricity', 'EEDC', 'Enugu Electricity (EEDC)', 'variable', 100000, 5000000, 100000, 100000),
  ('PHED', 'electricity', 'PHED', 'Port Harcourt Electricity (PHED)', 'variable', 100000, 5000000, 100000, 100000),
  ('KEDCO', 'electricity', 'KEDCO', 'Kano Electricity (KEDCO)', 'variable', 100000, 5000000, 100000, 100000),
  ('JED', 'electricity', 'JED', 'Jos Electricity (JED)', 'variable', 100000, 5000000, 100000, 100000),
  ('KAEDCO', 'electricity', 'KAEDCO', 'Kaduna Electric (KAEDCO)', 'variable', 100000, 5000000, 100000, 100000),
  ('BEDC', 'electricity', 'BEDC', 'Benin Electricity (BEDC)', 'variable', 100000, 5000000, 100000, 100000)
on conflict (sku) do nothing;

-- ── Cable TV packages (fixed prices — placeholder) ──────────────────────────
insert into products (sku, service_type, provider_code, name, amount_type, fixed_price_kobo, cost_price_kobo, retail_price_kobo, metadata) values
  ('DSTV-PADI', 'cable_tv', 'DSTV', 'DStv Padi', 'fixed', 440000, 440000, 440000, '{"provider":"DSTV"}'),
  ('DSTV-YANGA', 'cable_tv', 'DSTV', 'DStv Yanga', 'fixed', 360000, 360000, 360000, '{"provider":"DSTV"}'),
  ('DSTV-CONFAM', 'cable_tv', 'DSTV', 'DStv Confam', 'fixed', 600000, 600000, 600000, '{"provider":"DSTV"}'),
  ('DSTV-COMPACT', 'cable_tv', 'DSTV', 'DStv Compact', 'fixed', 1050000, 1050000, 1050000, '{"provider":"DSTV"}'),
  ('GOTV-SMALLIE', 'cable_tv', 'GOTV', 'GOtv Smallie', 'fixed', 130000, 130000, 130000, '{"provider":"GOTV"}'),
  ('GOTV-JINJA', 'cable_tv', 'GOTV', 'GOtv Jinja', 'fixed', 390000, 390000, 390000, '{"provider":"GOTV"}'),
  ('GOTV-MAX', 'cable_tv', 'GOTV', 'GOtv Max', 'fixed', 600000, 600000, 600000, '{"provider":"GOTV"}'),
  ('STARTIMES-NOVA', 'cable_tv', 'STARTIMES', 'Startimes Nova', 'fixed', 130000, 130000, 130000, '{"provider":"STARTIMES"}'),
  ('STARTIMES-BASIC', 'cable_tv', 'STARTIMES', 'Startimes Basic', 'fixed', 225000, 225000, 225000, '{"provider":"STARTIMES"}'),
  ('STARTIMES-SMART', 'cable_tv', 'STARTIMES', 'Startimes Smart', 'fixed', 550000, 550000, 550000, '{"provider":"STARTIMES"}')
on conflict (sku) do nothing;

-- ── Education / exam PINs (fixed prices — placeholder) ──────────────────────
insert into products (sku, service_type, provider_code, name, amount_type, fixed_price_kobo, cost_price_kobo, retail_price_kobo, metadata) values
  ('WAEC-RESULT', 'education', 'WAEC', 'WAEC Result Checker PIN', 'fixed', 350000, 350000, 350000, '{"examBody":"WAEC"}'),
  ('NECO-RESULT', 'education', 'NECO', 'NECO Result Checker PIN', 'fixed', 300000, 300000, 300000, '{"examBody":"NECO"}'),
  ('NABTEB-RESULT', 'education', 'NABTEB', 'NABTEB Result Checker PIN', 'fixed', 300000, 300000, 300000, '{"examBody":"NABTEB"}'),
  ('JAMB-EPIPIN', 'education', 'JAMB', 'JAMB e-PIN (Profile Code)', 'fixed', 600000, 600000, 600000, '{"examBody":"JAMB"}')
on conflict (sku) do nothing;

-- ── Platform settings ───────────────────────────────────────────────────────
insert into app_settings (key, value) values
  ('agents_enabled', 'true'::jsonb),
  ('referral_enabled', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb)
on conflict (key) do nothing;

-- ── Referral configuration (amounts are 0 until the administrator sets them) ─
insert into referral_config (is_enabled, registration_reward_kobo, first_transaction_reward_kobo, min_first_transaction_amount_kobo, require_phone_verified_for_registration)
select true, 0, 0, 0, false
where not exists (select 1 from referral_config);
