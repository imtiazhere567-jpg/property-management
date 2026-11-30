import { formatDate, money } from "./format";

export type AgreementData = {
  ownerName: string;
  ownerCompany: string | null;
  tenantName: string;
  tenantCompany: string | null;
  place: string;
  address: string;
  city: string;
  state: string;
  commercial: boolean;
  startDate: string;
  endDate: string;
  rentCents: number;
  depositCents: number;
  dueDay: number;
  lateFeeType: "flat" | "percent" | "none";
  lateFeeValue: number;
  graceDays: number;
  depositReturnDays: number;
};

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;

/** Plain-language agreement generated from the unit, lease and property rules. */
export function agreementSections(a: AgreementData) {
  const landlord = a.ownerCompany ?? a.ownerName;
  const tenant = a.tenantCompany ? `${a.tenantCompany} (represented by ${a.tenantName})` : a.tenantName;
  const fee = a.lateFeeType === "flat" ? money(a.lateFeeValue) : `${a.lateFeeValue / 100}% of the monthly rent`;
  return [
    { title: "1. Parties", body: `This ${a.commercial ? "commercial lease" : "residential lease"} is between ${landlord} ("Landlord") and ${tenant} ("Tenant").` },
    { title: "2. Premises", body: `${a.place}, ${a.address}, ${a.city}, ${a.state}${a.commercial ? ", to be used only for the Tenant's lawful business" : ", to be used only as a private residence"}.` },
    { title: "3. Term", body: `The lease starts on ${formatDate(a.startDate)} and ends on ${formatDate(a.endDate)}. Either party may discuss renewal before the end date; RentFlow sends renewal reminders 90 and 60 days before it ends.` },
    { title: "4. Rent", body: `Rent is ${money(a.rentCents)} per month, due on the ${ordinal(a.dueDay)} day of each month. Tenant can pay by card or bank transfer (ACH) through the RentFlow link sent before every due date, or by check.` },
    { title: "5. Late payment", body: a.lateFeeType === "none" ? `Rent paid more than ${a.graceDays} ${a.graceDays === 1 ? "day" : "days"} after the due date is late. No late fee is charged under this lease; Tenant receives reminders until it is paid.` : `If rent is not paid within ${a.graceDays} ${a.graceDays === 1 ? "day" : "days"} after the due date, a late fee of ${fee} is charged once for that month, as allowed by ${a.state} law.` },
    { title: "6. Security deposit", body: `Tenant pays a security deposit of ${money(a.depositCents)} before moving in. After move-out the deposit, less any charges for damage beyond normal wear and tear, is returned within ${a.depositReturnDays} days with an itemized statement.` },
    { title: "7. Condition of the premises", body: "The condition of each room at move-in is recorded in the dated photos attached to this agreement, and Tenant confirms them by signing. At move-out the same rooms are photographed again and compared with the move-in photos. Only damage beyond normal wear and tear may be charged; Tenant sees the before and after photo for every item and may pay it from the security deposit or separately." },
    { title: "8. Repairs", body: "Tenant tells Landlord promptly about any needed repair. Landlord keeps the premises in good repair as required by state law. Tenant pays for damage caused by Tenant or guests." },
    { title: "9. Notices", body: "Both parties agree that notices, reminders, receipts and statements may be sent electronically by SMS, WhatsApp and email. Tenant can opt out of text messages at any time by replying STOP." },
    { title: "10. Electronic signature", body: "Tenant agrees that typing their name and signing on screen has the same legal effect as a handwritten signature under the federal ESIGN Act and the Uniform Electronic Transactions Act." },
  ];
}
