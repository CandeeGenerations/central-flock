CREATE TABLE `bot_tokens` (
	`hash` text PRIMARY KEY NOT NULL,
	`bot_id` text NOT NULL,
	`kind` text NOT NULL,
	`areas` text NOT NULL,
	`expires_at` integer NOT NULL,
	`code_challenge` text,
	`redirect_uri` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`bot_id`) REFERENCES `bots`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `bot_tokens_bot_id_idx` ON `bot_tokens` (`bot_id`);--> statement-breakpoint
CREATE TABLE `bots` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`redirect_uris` text NOT NULL,
	`secret_hash` text,
	`areas` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`approved_at` text,
	`last_used_at` text,
	`switched_off_at` text
);
