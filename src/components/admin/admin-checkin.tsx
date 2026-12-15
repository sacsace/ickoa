import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { EventCheckin } from "@/components/events/event-checkin";

export function AdminCheckinClient() {
  return (
    <>
      <AdminPageHeader title="QR 체크인" />
      <div className="max-w-xl border border-border p-4">
        <EventCheckin />
      </div>
    </>
  );
}
