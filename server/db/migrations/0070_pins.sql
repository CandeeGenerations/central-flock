CREATE TABLE `pins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`path` text NOT NULL,
	`label` text NOT NULL,
	`position` integer NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pins_path_unique` ON `pins` (`path`);--> statement-breakpoint
DROP TABLE `pinned_items`;--> statement-breakpoint
-- The starting Pins: the pages the old Home "Tools" cards linked to (plans: Home redesign, PR 2).
INSERT INTO `pins` (`path`, `label`, `position`) VALUES
	('/dashboard', 'Messaging', 0),
	('/devotions/stats', 'Devotions', 1),
	('/nursery', 'Nursery Schedule', 2),
	('/sermons/research', 'Sermon Prep', 3),
	('/calendar', 'Calendar', 4);