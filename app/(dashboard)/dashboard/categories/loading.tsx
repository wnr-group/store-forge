import { LoadingShell, SkeletonHeader, SkeletonToolbar } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Categories: header with Expand / Collapse / Add, the search box, and the tree (rows at different depths). */
export default function Loading() {
  const depths = [0, 1, 2, 1, 0, 1, 0, 0];
  return (
    <LoadingShell>
      <SkeletonHeader actions={3} />
      <SkeletonToolbar />
      <div className="overflow-hidden rounded-lg border bg-card">
        {depths.map((depth, i) => (
          <div key={i} className="flex items-center gap-3 border-b px-3 py-3 last:border-b-0" style={{ paddingLeft: 12 + depth * 16 }}>
            <Skeleton className="size-5 shrink-0" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="ml-auto h-4 w-16" />
            <Skeleton className="size-7 shrink-0" />
          </div>
        ))}
      </div>
    </LoadingShell>
  );
}
