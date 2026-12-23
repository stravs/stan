ALTER TABLE `pickups` DROP COLUMN `destination`;--> statement-breakpoint
-- A stop can only name a driver of its own transfer.
UPDATE `pickups` SET `driver_id` = NULL WHERE NOT EXISTS (
	SELECT 1 FROM `bookings` b JOIN `departure_staff` s ON s.`departure_id` = b.`departure_id`
	WHERE b.`id` = `pickups`.`booking_id` AND s.`user_id` = `pickups`.`driver_id` AND s.`duty` = 'driver_out'
);
