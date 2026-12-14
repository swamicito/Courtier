import type { OrderStatus } from "@/lib/services/shop";

const steps: Array<{ id: OrderStatus; label: string }> = [
  { id: "pending_payment", label: "Payment" },
  { id: "paid", label: "Paid" },
  { id: "ready_for_pickup", label: "Ready" },
  { id: "collected", label: "Collected" }
];

function stepState(step: OrderStatus, status: OrderStatus) {
  if (status === "canceled" || status === "expired") return "inactive";
  const currentIndex = steps.findIndex((item) => item.id === status);
  const stepIndex = steps.findIndex((item) => item.id === step);
  if (stepIndex < currentIndex) return "complete";
  if (stepIndex === currentIndex) return "current";
  return "inactive";
}

export function OrderStatusSteps({ status, compact = false }: { status: OrderStatus; compact?: boolean }) {
  if (status === "canceled" || status === "expired") {
    return <span className={`pill ${status === "expired" ? "yellow" : "red"}`}>{status}</span>;
  }
  return (
    <div className={`order-steps ${compact ? "compact" : ""}`} aria-label={`Order status: ${status.replaceAll("_", " ")}`}>
      {steps.map((step, index) => {
        const state = stepState(step.id, status);
        return (
          <div className={`order-step ${state}`} key={step.id}>
            <span className="order-step-dot">{state === "complete" ? "✓" : index + 1}</span>
            <span className="order-step-label">{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}
