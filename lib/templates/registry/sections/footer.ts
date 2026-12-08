import type { SectionDefinition } from "../../engine/descriptors";

export const footerSection: SectionDefinition = {
  type: "footer",
  name: "Footer",
  category: "Footer",
  accepts: ["link-column", "social-link", "text", "heading", "image", "link", "button", "icon", "divider", "spacer", "video"],
  maxChildren: 10,
  settings: [
    {
      id: "backgroundColor",
      type: "color",
      label: "Background Color",
      default: "#f8fafc",
    },
    {
      id: "textColor",
      type: "color",
      label: "Text Color",
      default: "#0f172a",
    },
    {
      id: "columns",
      type: "segmented",
      label: "Columns",
      default: 4,
      options: [
        { label: "2", value: 2 },
        { label: "3", value: 3 },
        { label: "4", value: 4 },
        { label: "5", value: 5 },
      ],
      help: "How many columns the footer's blocks are laid out in on a wide screen. On phones they always use two.",
    },
    {
      id: "showPaymentIcons",
      type: "toggle",
      label: "Show Payment Badges",
      default: false,
      help: "A row of the payment methods you take, under the columns.",
    },
    {
      id: "paymentMethods",
      type: "text",
      label: "Payment methods",
      default: "Visa, Mastercard, UPI, RuPay",
      visibleIf: { setting: "showPaymentIcons", eq: true },
      help: "Separated by commas. Up to eight are shown.",
    },
    {
      id: "showSocial",
      type: "toggle",
      label: "Show Social Media Links",
      default: true,
    },
  ],
};
