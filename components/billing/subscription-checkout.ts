import { loadRazorpay } from "@/components/storefront/checkout/razorpay";
import { APP_NAME } from "@/config/app";

/**
 * Razorpay Checkout for a SUBSCRIPTION: the customer authorizes recurring payments once and Razorpay collects every period after that. The
 * server creates the subscription and decides the amount; this only opens the widget with what the server returned and hands back the
 * three values Razorpay gives, which the server checks with Razorpay. The widget closing "successfully" proves nothing by itself: access
 * follows Razorpay's verified events, and no card or bank detail ever reaches the dashboard.
 */
export type SubscriptionCheckoutResult =
  | { status: "authorized"; razorpayPaymentId: string; razorpaySubscriptionId: string; razorpaySignature: string }
  | { status: "dismissed" }
  | { status: "failed"; message: string };

export async function openSubscriptionCheckout(input: {
  keyId: string;
  subscriptionId: string;
  description: string;
  prefill?: { name: string; email: string };
}): Promise<SubscriptionCheckoutResult> {
  const Razorpay = await loadRazorpay();
  return new Promise<SubscriptionCheckoutResult>((resolve) => {
    let settled = false;
    let failure: string | null = null;
    const done = (value: SubscriptionCheckoutResult) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    const widget = new Razorpay({
      key: input.keyId,
      // A subscription is opened with `subscription_id`, never `order_id`; the amount and period belong to its Razorpay plan.
      subscription_id: input.subscriptionId,
      name: APP_NAME,
      description: input.description,
      ...(input.prefill ? { prefill: input.prefill } : {}),
      handler: (response: { razorpay_payment_id?: string; razorpay_subscription_id?: string; razorpay_signature?: string }) => {
        if (!response.razorpay_payment_id || !response.razorpay_subscription_id || !response.razorpay_signature)
          return done({ status: "failed", message: "Razorpay did not return the authorization. You have not been charged; please try again." });
        done({
          status: "authorized",
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySubscriptionId: response.razorpay_subscription_id,
          razorpaySignature: response.razorpay_signature,
        });
      },
      modal: { ondismiss: () => done(failure ? { status: "failed", message: failure } : { status: "dismissed" }) },
    });
    widget.on("payment.failed", (r) => {
      failure = r.error?.description ?? "The authorization failed. You have not been charged; please try again.";
    });
    widget.open();
  });
}
