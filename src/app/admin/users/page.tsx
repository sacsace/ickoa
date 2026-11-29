import { Prisma, Role } from "@prisma/client";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { AdminUsersList } from "@/components/admin/admin-users-list";
import { getAdminUser } from "@/lib/session-kind";

export const dynamic = "force-dynamic";

const pageSize = 20;

async function getUsers(member: boolean, query: string, requestedPage: number) {
  const where: Prisma.UserWhereInput = {
    role: member ? Role.MEMBER : { not: Role.MEMBER },
    OR: [{ loginId: null }, { loginId: { not: "root" } }],
  };
  if (query) {
    where.AND = query.split(/\s+/).map((term) => ({
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { loginId: { contains: term.replace(/^@/, ""), mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
      ],
    }));
  }
  const count = await prisma.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.max(1, Math.min(requestedPage, totalPages))
    : 1;
  const skip = (page - 1) * pageSize;
  const users = await prisma.user.findMany({
    where,
    skip,
    take: pageSize,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true, name: true, loginId: true, email: true, role: true,
      createdAt: true, emailVerified: true,
      _count: { select: { posts: true, comments: true, eventRegs: true, clubMembers: true } },
    },
  });
  return { users, count, page, totalPages, firstNumber: count - skip };
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; admins?: string; members?: string }>;
}) {
  const [session, params] = await Promise.all([auth(), searchParams]);
  const admin = getAdminUser(session);
  if (!admin) redirect("/admin/login");

  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const [admins, members] = await Promise.all([
    getUsers(false, query, Number(params.admins)),
    getUsers(true, query, Number(params.members)),
  ]);
  return <AdminUsersList admins={admins} members={members} query={query}
    isSuperAdmin={admin.role === "SUPER_ADMIN"} />;
}
