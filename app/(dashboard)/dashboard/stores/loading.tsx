import { LoadingShell, SkeletonHeader, SkeletonTable } from "@/components/shared/skeletons";

/** Stores: header with Add, and the store table (name, currency, timezone, domains, created, status, actions). */
export default function Loading() {
  return (
    <LoadingShell>
      <SkeletonHeader actions={1} />
      <SkeletonTable
        rows={4}
        columns={[
          { kind: "text", w: "w-40" },
          { kind: "text", w: "w-12", hide: "sm" },
          { kind: "text", w: "w-24", hide: "md" },
          { kind: "text", w: "w-8", hide: "md" },
          { kind: "badge" },
          { kind: "actions" },
        ]}
      />
    </LoadingShell>
  );
}
