import { statusColour, statusNames, type EnquiryStatus } from "@/lib/enquiries";

// The small coloured label that says where a trip request stands.
export function StatusBadge({ status }: { status: EnquiryStatus }) {
  return <span className={`status-badge status-${statusColour(status)}`}>{statusNames[status] ?? status}</span>;
}
