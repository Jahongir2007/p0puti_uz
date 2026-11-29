-- Removes everything the load tests made: the k6 users (Telegram ids from 9 000 000 000 000), their ads and cars.
BEGIN;
DELETE FROM ads WHERE user_id IN (SELECT id FROM users WHERE telegram_id >= 9000000000000);
DELETE FROM vehicles WHERE user_id IN (SELECT id FROM users WHERE telegram_id >= 9000000000000);
DELETE FROM users WHERE telegram_id >= 9000000000000;
COMMIT;
