import React from "react";
import { parseRichtext, type BlockNode, type InlineNode, type ListItemNode } from "@/lib/templates/engine/richtext";
import { useStoreHref } from "@/components/storefront/store-link";

function renderInlineNode(node: InlineNode, key: number | string): React.ReactNode {
  switch (node.type) {
    case "text":
      return node.value;
    case "bold":
      return (
        <strong key={key} className="font-semibold">
          {node.children.map((child, i) => renderInlineNode(child, i))}
        </strong>
      );
    case "italic":
      return (
        <em key={key} className="italic">
          {node.children.map((child, i) => renderInlineNode(child, i))}
        </em>
      );
    case "link":
      return (
        <RichTextLink key={key} href={node.href}>
          {node.children.map((child, i) => renderInlineNode(child, i))}
        </RichTextLink>
      );
    default:
      return null;
  }
}

/**
 * A link written in rich text. The saved href (already checked by safeUrl when parsed) is written for the current address at
 * render time: a root path ("/collections/x") gets the store's base path on the shared address; external URLs, mailto: and
 * fragments are left alone. The saved content itself is never changed.
 */
function RichTextLink({ href, children }: { href: string; children: React.ReactNode }) {
  const storeHref = useStoreHref();
  return (
    <a href={storeHref(href)} className="underline hover:text-primary transition-colors" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function renderListItem(item: ListItemNode, key: number | string): React.ReactNode {
  return <li key={key}>{item.children.map((child, i) => renderInlineNode(child, i))}</li>;
}

function renderBlockNode(block: BlockNode, key: number | string): React.ReactNode {
  switch (block.type) {
    case "paragraph":
      return (
        <p key={key} className="leading-relaxed">
          {block.children.map((child, i) => renderInlineNode(child, i))}
        </p>
      );
    case "list":
      if (block.ordered) {
        return (
          <ol key={key} className="list-decimal pl-6 space-y-1">
            {block.items.map((item, i) => renderListItem(item, i))}
          </ol>
        );
      }
      return (
        <ul key={key} className="list-disc pl-6 space-y-1">
          {block.items.map((item, i) => renderListItem(item, i))}
        </ul>
      );
    default:
      return null;
  }
}

export function RichText({ content, className }: { content: string; className?: string }) {
  if (!content) return null;
  const nodes = parseRichtext(content);
  return (
    <div className={`space-y-3 ${className ?? ""}`}>
      {nodes.map((node, i) => renderBlockNode(node, i))}
    </div>
  );
}
