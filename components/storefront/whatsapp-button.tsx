import { whatsappHref } from "@/lib/storefront/whatsapp";

/**
 * The floating "chat on WhatsApp" button. Renders nothing unless the theme has it switched on with a usable number. Where it
 * sits, and when it steps aside (cookie question, bottom bars), is in app/globals.css under `.sf-whatsapp`.
 */
export function WhatsAppButton({ theme }: { theme: unknown }) {
  const href = whatsappHref(theme);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp (opens in a new tab)" title="Chat on WhatsApp" className="sf-whatsapp">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" aria-hidden focusable="false">
        <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path
          d="M8.9 7.8c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.5l-.5.6c-.2.2-.2.3 0 .6.7 1.2 1.7 2.1 2.9 2.7.3.1.4.1.6-.1l.7-.8c.2-.2.3-.2.6-.1l1.6.8c.3.1.4.2.4.4 0 .5-.2 1.3-.9 1.7-.6.5-1.6.6-2.7.2-2.8-.9-5-3.3-5.7-4.8-.5-1.2-.1-2.5.7-3.4Z"
          fill="currentColor"
        />
      </svg>
    </a>
  );
}
