BEGIN;

CREATE TYPE "EventRegistrationForm" AS ENUM ('AUTO', 'STANDARD', 'GOLF');
ALTER TABLE "Event" ADD COLUMN "registrationForm" "EventRegistrationForm" NOT NULL DEFAULT 'AUTO';
ALTER TABLE "EventRegistration" ADD COLUMN "golfAnswers" JSONB;

COMMIT;
