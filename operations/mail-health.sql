-- Only run when migration 004 is present. Acceptance does not prove delivery.
SELECT COUNT(*) AS attention FROM receipt_delivery
 WHERE state='retry' OR (state='sending' AND changed<unixepoch()-90);
