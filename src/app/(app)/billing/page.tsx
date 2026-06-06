import { Suspense } from "react";
import BillingPanel from "@/components/BillingPanel";

export const dynamic = "force-dynamic";

export default function BillingPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="text-sm text-slate-500">Buy and track your call minutes.</p>
      </div>
      <Suspense fallback={<div className="text-sm text-slate-500">Loading...</div>}>
        <BillingPanel />
      </Suspense>
    </div>
  );
}
