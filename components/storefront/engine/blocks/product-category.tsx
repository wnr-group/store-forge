import { StoreLink as Link } from "@/components/storefront/store-link";
import type { ComponentNode } from "@/lib/templates/document";
import type { RenderContext, ProductDetailData } from "../types";
import { blockMarkers } from "../markers";
import { categoryHref } from "@/lib/storefront/category-tree";

interface ProductCategoryBlockProps {
  node: ComponentNode;
  context: RenderContext;
  blockId?: string;
}

export function ProductCategoryBlock({ node, context, blockId }: ProductCategoryBlockProps) {
  const product = context.resource as ProductDetailData | undefined;
  const linkToCategory = Boolean(node.settings?.linkToCategory ?? true);

  const categoryName = product?.category;
  // With category navigation on and the category visible, the link opens the category itself; otherwise the collections, as before.
  const path = product?.category_path;
  const href = path?.length ? categoryHref(path[path.length - 1].slug, String(context.basePath ?? "")) : `/collections`;

  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = blockMarkers(blockId, isPreview, node);

  if (!categoryName) return null;

  return (
    <div className="text-xs text-muted-foreground" {...sfProps}>
      <span>Category: </span>
      {linkToCategory ? (
        <Link href={href} className="font-medium text-foreground hover:underline">
          {categoryName}
        </Link>
      ) : (
        <span className="font-medium text-foreground">{categoryName}</span>
      )}
    </div>
  );
}
