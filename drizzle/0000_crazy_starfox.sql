CREATE TABLE `daily_ai_usage` (
	`day` text PRIMARY KEY NOT NULL,
	`requests` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
