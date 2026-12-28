// Shared by the enquiry form (in the browser) and its server action.

export type EnquiryFields = {
  full_name: string;
  phone: string;
  email: string;
  preferred_contact: string;
  origin: string;
  destinations: string[];
  start_date: string;
  end_date: string;
  adult_count: string;
  child_count: string;
  budget_npr: string;
  self_drive: string; // "yes" when the visitor wants to rent a car and drive it themselves, otherwise empty
  special_needs: string;
};

export type EnquiryState =
  | { status: "editing"; values: EnquiryFields; errors: Partial<Record<keyof EnquiryFields, string>>; message: string }
  | { status: "sent"; reference: string };

export const contactChoices = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "viber", label: "Viber" },
  { value: "phone", label: "Phone call" },
  { value: "email", label: "Email" },
] as const;

export const emptyEnquiry: EnquiryFields = {
  full_name: "",
  phone: "",
  email: "",
  preferred_contact: "whatsapp",
  origin: "Kathmandu",
  destinations: [],
  start_date: "",
  end_date: "",
  adult_count: "2",
  child_count: "0",
  budget_npr: "",
  self_drive: "",
  special_needs: "",
};

// The travel trade's name for hiring a car without a driver. Staff see this on the enquiry.
export const selfDriveNote = "Self-drive car rental";

// Today's date in Nepal as YYYY-MM-DD, whatever time zone the server or browser uses.
export function todayInNepal(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu" }).format(new Date());
}
