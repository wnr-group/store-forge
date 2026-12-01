import { LoadingShell, SkeletonHeader, SkeletonStats, SkeletonTable, SkeletonToolbar } from "@/components/shared/skeletons";

/** A category's page: header, the two counts, the filters and the product table. */
export default function Loading() {
  return (
    <LoadingShell>
      <SkeletonHeader actions={2} />
      <SkeletonStats count={2} />
      <SkeletonToolbar selects={2} sort />
      <SkeletonTable
        rows={6}
        columns={[
          { kind: "check" },
          { kind: "media" },
          { kind: "badge" },
          { kind: "text", w: "w-24" },
          { kind: "text", w: "w-16", align: "right" },
          { kind: "actions" },
        ]}
      />
    </LoadingShell>
  );
}
