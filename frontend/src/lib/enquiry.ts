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
  special_needs: "",
};

// Today's date in Nepal as YYYY-MM-DD, whatever time zone the server or browser uses.
export function todayInNepal(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu" }).format(new Date());
}
