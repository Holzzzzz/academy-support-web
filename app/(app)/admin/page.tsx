import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminExperience } from "@/components/admin/AdminExperience";
import { requirePageUser } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "Админ-панель",
  description: "Очередь заявок академии и управление их статусами.",
};

interface AdminPageProps {
  searchParams: Promise<{ ticket?: string | string[] }>;
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const user = await requirePageUser();
  if (user.role !== "admin") redirect("/map");
  const query = await searchParams;
  const rawTicket = Array.isArray(query.ticket) ? query.ticket[0] : query.ticket;
  const initialTicketId =
    rawTicket && /^\d+$/.test(rawTicket) ? Number(rawTicket) : null;
  return <AdminExperience initialTicketId={initialTicketId} />;
}
