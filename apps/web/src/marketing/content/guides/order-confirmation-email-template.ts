import type { EnglishGuide } from '../articles';

export const orderConfirmationEmailTemplate: EnglishGuide = {
  topic: 'store-crm',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'How to write an order confirmation email after an Instagram sale',
  seoTitle: 'Order confirmation email template for DM sales',
  description: 'Use a worked order confirmation email for a custom purchase. Check the wording, payment status, shipping charge and revised total before sending it.',
  sections: [
    {
      title: 'Check which milestone the email confirms',
      paragraphs: [
        'A shopper agrees to a custom notebook in a DM, pays a deposit and asks you to send the details by email. The purchase is confirmed, but there is money left to pay. The notebook has yet to be printed. A subject like “Your order has shipped” would create a second conversation almost immediately.',
        'Use an order confirmation email to give the buyer a single version of the agreement they can check. Start with the order number. Include the selected item, the exact custom wording and a breakdown of what has been paid. Leave tracking details for the dispatch message.',
      ],
    },
    {
      title: 'Write the subject so it is easy to search',
      paragraphs: [
        'Put a reference and the shop name near the beginning. Customers sometimes look for an order from the payment screen, where a statement may show a different business name. Use the name they saw when they bought the item.',
        'For our fictional shop the subject is “Order N104 confirmed | Finch Paper”. A later correction can keep N104 and add “Revised” so the buyer can find both copies.',
      ],
      download: { href: '/en/blog/order-confirmation-email-template.txt', label: 'Download the order confirmation email template (TXT)' },
    },
    {
      title: 'A complete example with a deposit',
      paragraphs: [
        'Hi Sam, we’ve confirmed order N104. You ordered two navy A5 notebooks at £16 each. Both covers will read “A. Lee” with the full stop after A. We’ll send one proof for approval before printing.',
        'The notebooks come to £32 and standard delivery is £4. Your total is £36. We received a £12 deposit, leaving £24 to pay after you approve the proof. We’ll send the next payment instructions with the proof.',
      ],
      example: 'Please reply to this email with N104 if the initials need changing. We’ll check the production stage and confirm whether the change is possible. Thanks, the Finch Paper team.',
    },
    {
      title: 'Handle a change without leaving two competing totals',
      paragraphs: [
        'Suppose Sam adds a third notebook before approving the proof. The new item total is £48. If delivery stays at £4, the revised total is £52 and the balance is £40. Send the full revised order, including the original deposit, so nobody has to add figures from two emails.',
        'Before sending, compare the revised message with the packing record. Count three notebooks, check the punctuation on the cover and verify the payment against the recorded transaction. This example is a message your team can send from its mailbox. Keep a copy with the order so the next person sees the same agreement.',
      ],
    },
  ],
  next: { path: '/crm-online-store', label: 'Explore CRM for online stores' },
};
