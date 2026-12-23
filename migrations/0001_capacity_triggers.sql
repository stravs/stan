-- D1 has no interactive transactions, so capacity is checked inside the write itself.
CREATE TRIGGER bookings_capacity_insert BEFORE INSERT ON bookings
WHEN NEW.status = 'confirmed'
BEGIN
	SELECT RAISE(ABORT, 'DEPARTURE_CANCELLED')
	WHERE (SELECT status FROM departures WHERE id = NEW.departure_id) = 'cancelled';
	SELECT RAISE(ABORT, 'CAPACITY_EXCEEDED')
	WHERE NEW.allow_overbook = 0
		AND (SELECT COALESCE(SUM(pax), 0) FROM bookings WHERE departure_id = NEW.departure_id AND status = 'confirmed') + NEW.pax
			> (SELECT capacity FROM departures WHERE id = NEW.departure_id);
END;
--> statement-breakpoint
-- Only fires when the booking takes more places than before, so notes on a full departure stay editable.
CREATE TRIGGER bookings_capacity_update BEFORE UPDATE ON bookings
WHEN NEW.status = 'confirmed'
	AND (OLD.status <> 'confirmed' OR OLD.departure_id IS NOT NEW.departure_id OR NEW.pax > OLD.pax)
BEGIN
	SELECT RAISE(ABORT, 'DEPARTURE_CANCELLED')
	WHERE (SELECT status FROM departures WHERE id = NEW.departure_id) = 'cancelled';
	SELECT RAISE(ABORT, 'CAPACITY_EXCEEDED')
	WHERE NEW.allow_overbook = 0
		AND (SELECT COALESCE(SUM(pax), 0) FROM bookings WHERE departure_id = NEW.departure_id AND status = 'confirmed' AND id <> NEW.id) + NEW.pax
			> (SELECT capacity FROM departures WHERE id = NEW.departure_id);
END;
