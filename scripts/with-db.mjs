import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

export async function withDb(run) {
  if (!process.env.DATABASE_URL && existsSync(".env")) loadEnvFile(".env");
  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL is required.");
    process.exitCode = 1;
    return;
  }

  // Importing Prisma can load a different .env relative to the generated client.
  // Resolve and validate the caller's configuration first.
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  try {
    await run(prisma);
  } catch (error) {
    // Do not print connection strings or raw driver errors to shared logs.
    const code = error?.errorCode ?? error?.code;
    console.error("Database query failed", /^P\d{4}$/.test(code) ? code : "");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
