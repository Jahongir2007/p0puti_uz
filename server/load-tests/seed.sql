-- Load-test data: one seed user (in the k6 id range) and 50 000 active ads over the next 30 days,
-- spread over 8 routes, every 10 minutes. ONLY for a local/staging database. Remove with cleanup.sql.
INSERT INTO users (telegram_id, first_name, last_name)
VALUES (9000000999999, 'Load', 'Seed')
ON CONFLICT (telegram_id) DO NOTHING;

INSERT INTO ads (type, user_id, departure_date, departure_time, from_location, to_location, price, seats, status, description)
SELECT
  CASE WHEN n % 3 = 0 THEN 'DRIVER' ELSE 'PASSENGER' END,
  (SELECT id FROM users WHERE telegram_id = 9000000999999),
  day,
  day + ((n * 10) % 1440) * interval '1 minute',
  (ARRAY['Toshkent','Samarqand','Toshkent','Zarafshon','Toshkent','Navoiy','Toshkent','Farg''ona'])[1 + n % 8],
  (ARRAY['Samarqand','Toshkent','Buxoro','Toshkent','Andijon','Toshkent','Qarshi','Toshkent'])[1 + n % 8],
  100000 + (n % 10) * 10000,
  1 + n % 4,
  'ACTIVE',
  'k6 seed'
FROM generate_series(1, 50000) AS n,
LATERAL (SELECT (date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') + (1 + n % 30) * interval '1 day')
                AT TIME ZONE 'Asia/Tashkent' AS day) d;
