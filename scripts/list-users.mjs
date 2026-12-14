import { withDb } from "./with-db.mjs";

await withDb(async (prisma) => {
  const users = await prisma.user.findMany({
    select: { name: true, email: true, loginId: true, role: true },
    orderBy: { createdAt: "asc" },
  });
  console.log("total", users.length);
  console.log(users);
  console.log(
    "visible to admin (not root):",
    users.filter((u) => u.loginId !== "root").length,
  );
});
