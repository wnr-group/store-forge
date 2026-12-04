import { RichTextSection } from "../../sections/rich-text";
import { SearchBox, searchTermOf } from "../../search-box";
import { cn } from "@/lib/utils";
import { DisplayHeading, Eyebrow } from "./eyebrow";
import { SHELL } from "./shell";
import type { SectionProps } from "..";

/**
 * Boutique rich text: the engine's own, except that the generated search page (a section called `intro` titled "Search...")
 * gets a designed header: an eyebrow, the term as a display heading, the result count and a search field, so a shopper can
 * search again without editing the address.
 */
export function BoutiqueRichText(props: SectionProps) {
  const { node, context, sectionId } = props;
  const term = sectionId === "intro" ? searchTermOf(String(node.blocks?.title?.settings?.text ?? "")) : null;
  if (term === null) return <RichTextSection {...props} />;
  const note = String(node.blocks?.note?.settings?.content ?? "");
  return (
    <section className={cn(SHELL, "pb-2 pt-10 md:pt-16")}>
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
        <Eyebrow>Search</Eyebrow>
        <DisplayHeading as="h1">{term ? <>Results for &ldquo;{term}&rdquo;</> : "What are you looking for?"}</DisplayHeading>
        {note ? <p className="text-[15px] text-[color:var(--sf-color-muted)]">{note}</p> : null}
        <SearchBox term={term} basePath={String(context.basePath ?? "")} contained={false} className="mt-2 h-12 max-w-xl" />
      </div>
      <div className="mt-10 border-b border-border md:mt-14" />
    </section>
  );
}
