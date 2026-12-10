-- service_records.latest_recorder_id was added in 0034 with ALTER TABLE ... REFERENCES recorders(id), which
-- left out the ON DELETE SET NULL the schema declares. Deleting a recorder who was still some record's
-- latest recorder failed with a foreign key error (the service clears the column first since #64).
-- SQLite can't change a foreign key in place, so the table is rebuilt with the same rows and ids.
--
-- Drizzle runs migrations in one transaction, where PRAGMA foreign_keys can't be turned off. With foreign
-- keys on, dropping service_records cascades into service_record_edits (the attendance history), so the
-- edits are copied aside first and put back, ids included, once the new table is in place. The restore
-- clears the table before inserting, so it is correct whether or not the drop cascaded.

CREATE TEMP TABLE `service_record_edits_backup` AS SELECT * FROM `service_record_edits`;
--> statement-breakpoint
CREATE TABLE `__new_service_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`service_time_id` integer NOT NULL,
	`service_date` text NOT NULL,
	`attendance` integer,
	`streaming` integer,
	`latest_recorder_id` integer,
	`latest_recorder_name` text,
	`latest_entered_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`service_time_id`) REFERENCES `service_times`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`latest_recorder_id`) REFERENCES `recorders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_service_records` (`id`, `service_time_id`, `service_date`, `attendance`, `streaming`, `latest_recorder_id`, `latest_recorder_name`, `latest_entered_at`, `created_at`, `updated_at`)
SELECT `id`, `service_time_id`, `service_date`, `attendance`, `streaming`, `latest_recorder_id`, `latest_recorder_name`, `latest_entered_at`, `created_at`, `updated_at` FROM `service_records`;
--> statement-breakpoint
DROP TABLE `service_records`;
--> statement-breakpoint
ALTER TABLE `__new_service_records` RENAME TO `service_records`;
--> statement-breakpoint
CREATE UNIQUE INDEX `service_records_time_date_uniq` ON `service_records` (`service_time_id`,`service_date`);
--> statement-breakpoint
DELETE FROM `service_record_edits`;
--> statement-breakpoint
INSERT INTO `service_record_edits` (`id`, `service_record_id`, `recorder_id`, `recorder_name`, `attendance`, `streaming`, `created_at`, `kind`, `adjustment`, `client_edit_id`)
SELECT `id`, `service_record_id`, `recorder_id`, `recorder_name`, `attendance`, `streaming`, `created_at`, `kind`, `adjustment`, `client_edit_id` FROM `service_record_edits_backup`;
--> statement-breakpoint
DROP TABLE `service_record_edits_backup`;
