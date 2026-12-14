import type { OrderStatus } from "@/lib/services/shop";
import { cancelOrderAction, markOrderCollectedAction, markOrderPaidAction, markOrderReadyAction } from "@/server/actions/shop";

function HiddenFields({ clubId, orderId }: { clubId: string; orderId: string }) {
  return <><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="orderId" value={orderId} /></>;
}

export function OrderTransitionControls({ clubId, orderId, status, detail = false }: { clubId: string; orderId: string; status: OrderStatus; detail?: boolean }) {
  const cancellable = ["pending_payment", "paid", "ready_for_pickup"].includes(status);
  return (
    <div className={`order-actions ${detail ? "detail" : ""}`}>
      {status === "pending_payment" ? <form action={markOrderPaidAction}><HiddenFields clubId={clubId} orderId={orderId} /><button className="button small" type="submit">Mark paid</button></form> : null}
      {status === "paid" ? <form action={markOrderReadyAction}><HiddenFields clubId={clubId} orderId={orderId} /><button className="button" type="submit">Ready for pickup</button></form> : null}
      {["paid", "ready_for_pickup"].includes(status) ? <form action={markOrderCollectedAction}><HiddenFields clubId={clubId} orderId={orderId} /><button className="button small accent" type="submit">Collected</button></form> : null}
      {cancellable ? (
        <details className="cancel-order-control">
          <summary className="button small danger">Cancel</summary>
          <form action={cancelOrderAction} className="cancel-order-popover">
            <HiddenFields clubId={clubId} orderId={orderId} />
            <label>Reason<input name="reason" placeholder="Customer requested cancellation" /></label>
            <button className="button small danger" type="submit">Cancel and restock</button>
          </form>
        </details>
      ) : null}
    </div>
  );
}
