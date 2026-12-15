BEGIN;

CREATE TYPE "EventRegistrationMode" AS ENUM ('AUTO', 'CLOSED', 'ENDED');

-- No dates means immediate registration until the event, including for existing events.
ALTER TABLE "Event"
  ADD COLUMN "registrationOpensAt" TIMESTAMP(3),
  ADD COLUMN "registrationClosesAt" TIMESTAMP(3),
  ADD COLUMN "registrationMode" "EventRegistrationMode" NOT NULL DEFAULT 'AUTO',
  ADD CONSTRAINT "Event_registration_window_check" CHECK (
    "registrationOpensAt" < COALESCE("registrationClosesAt", "date")
    AND "registrationClosesAt" <= "date"
  );

-- Legacy QR registrations keep their original IDs and use the account as a fallback.
ALTER TABLE "EventRegistration"
  ADD COLUMN "name" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "email" TEXT;

COMMIT;
