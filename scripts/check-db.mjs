import { withDb } from "./with-db.mjs";

await withDb(async (prisma) => {
  console.log("user.count", await prisma.user.count());
});
