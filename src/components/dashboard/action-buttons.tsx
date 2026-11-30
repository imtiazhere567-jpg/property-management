"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { cancelAgreementAction, resendAgreementAction, sendReminderAction, type ActionResult } from "@/app/dashboard/actions";
import { Button } from "@/components/ui";

function useAction(fn: () => Promise<ActionResult>) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const router = useRouter();
  const run = () =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) router.refresh();
      if (!r.ok) alert(r.error);
    });
  return { pending, result, run };
}

export function RemindButton({ chargeId, size = "sm", variant = "secondary", label = "Remind" }: { chargeId: string; size?: "sm" | "md"; variant?: "secondary" | "primary"; label?: string }) {
  const { pending, result, run } = useAction(() => sendReminderAction(chargeId));
  if (result?.ok) {
    return (
      <span className="inline-flex h-[34px] items-center gap-1 px-2 text-[13px] font-bold text-st-green" role="status">
        <Check size={15} aria-hidden="true" /> Sent
      </span>
    );
  }
  return (
    <Button size={size} variant={variant} onClick={run} disabled={pending}>
      {pending ? "Sending…" : label}
    </Button>
  );
}

export function ResendAgreementButton({ leaseId }: { leaseId: string }) {
  const { pending, result, run } = useAction(() => resendAgreementAction(leaseId));
  if (result?.ok) return <span className="inline-flex h-[34px] items-center gap-1 px-2 text-[13px] font-bold text-st-green" role="status"><Check size={15} aria-hidden="true" /> Sent again</span>;
  return (
    <Button size="sm" onClick={run} disabled={pending}>
      {pending ? "Sending…" : "Resend link"}
    </Button>
  );
}

export function CancelAgreementButton({ leaseId }: { leaseId: string }) {
  const { pending, run } = useAction(() => cancelAgreementAction(leaseId));
  return (
    <Button
      size="sm"
      variant="danger"
      disabled={pending}
      onClick={() => {
        if (confirm("Cancel this agreement? The tenant's link stops working and the unit becomes vacant.")) run();
      }}
    >
      {pending ? "Cancelling…" : "Cancel"}
    </Button>
  );
}
