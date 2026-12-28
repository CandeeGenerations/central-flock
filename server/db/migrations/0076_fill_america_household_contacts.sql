CREATE TABLE `fill_america_household_contacts` (
	`household_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	PRIMARY KEY(`household_id`, `person_id`),
	FOREIGN KEY (`household_id`) REFERENCES `fill_america_households`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fill_america_household_contacts_person_idx` ON `fill_america_household_contacts` (`person_id`);--> statement-breakpoint
CREATE TABLE `fill_america_reminders` (
	`message_id` integer PRIMARY KEY NOT NULL,
	`week_id` integer NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`week_id`) REFERENCES `fill_america_campaign_weeks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `drafts` ADD `fill_america_week_id` integer;