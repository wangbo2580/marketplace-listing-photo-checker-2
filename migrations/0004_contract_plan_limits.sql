-- The 2026-12 pricing contract: Pro $9 a month with 60 cloud photo reviews,
-- Studio $19 a month with 200. Free carries no metered reviews (technical
-- checks stay unlimited and unmetered). The contract sells no intro price,
-- so any stored coupon id is cleared.
UPDATE plans SET visual_checks_per_month = 0 WHERE tier = 'free';
UPDATE plans SET monthly_usd = 9, annual_usd = 90, visual_checks_per_month = 60 WHERE tier IN ('pro', 'pro-annual');
UPDATE plans SET monthly_usd = 19, annual_usd = 190, visual_checks_per_month = 200 WHERE tier IN ('studio', 'studio-annual');
UPDATE plans SET provider_coupon_id = NULL;
