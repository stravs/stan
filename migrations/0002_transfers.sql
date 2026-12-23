ALTER TABLE `activities` ADD `transfer_min` integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE `activities` ADD `start_place` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `activities` ADD `finish_place` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `departures` ADD `out_time` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `departures` ADD `back_time` text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Existing departures: leave at the start, and be back at the base by the end.
UPDATE `departures` SET `out_time` = `start_time`, `back_time` = strftime('%H:%M', `end_time`, '-20 minutes');--> statement-breakpoint
-- A driver used to cover the whole departure, so they now drive both ways.
INSERT INTO `departure_staff` (`departure_id`, `user_id`, `duty`) SELECT `departure_id`, `user_id`, 'driver_back' FROM `departure_staff` WHERE `duty` = 'driver';--> statement-breakpoint
UPDATE `departure_staff` SET `duty` = 'driver_out' WHERE `duty` = 'driver';
