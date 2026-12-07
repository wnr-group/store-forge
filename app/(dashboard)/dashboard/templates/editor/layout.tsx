import { FeatureGate } from "@/components/billing/feature-gate";

/** The theme store (the parent route) is open to browse on every plan; the editor needs storefront design. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <FeatureGate feature="storefront_design">{children}</FeatureGate>;
}
