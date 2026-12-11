ALTER TABLE `generated_passages` ADD `source` text DEFAULT 'claude' NOT NULL;--> statement-breakpoint
ALTER TABLE `generated_passages` ADD `warnings` text DEFAULT '[]' NOT NULL;