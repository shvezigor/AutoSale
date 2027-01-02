import type { EnglishGuide } from '../articles';

export const instagramAutoReplyAfterHours: EnglishGuide = {
  topic: 'direct',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'What should an Instagram auto reply say after hours?',
  seoTitle: 'Instagram auto reply examples for closed shops',
  description: 'Set expectations when your shop is closed. Try three away messages for weekends, holiday closures and late order changes, then test the return to live replies.',
  sections: [
    {
      title: 'Tell the buyer when someone will read the message',
      paragraphs: [
        'At 8 pm a customer asks whether you can change a delivery address. “We usually reply within an hour” invites them to wait beside the phone. If the packing team starts work before the inbox opens, an even bigger problem is waiting in the morning.',
        'A useful Instagram auto reply gives the next time a person will check messages, asks for one useful detail and leaves uncertain decisions open. Use the examples below as drafts in the away-message tool your shop already uses. Replace the times with your own schedule.',
      ],
    },
    {
      title: 'For a regular weekend',
      paragraphs: [
        'Pick a time zone customers can recognise. A buyer in Toronto and a shop in Vancouver can both read “Monday at nine” and plan around different moments. If you sell across time zones, naming the city makes the promise easier to interpret.',
        'Give shoppers a choice between a product reference and an order number. Asking every visitor for an order number can leave first-time buyers wondering whether they are in the right place.',
      ],
      example: 'Thanks for writing. Our team checks messages again on Monday from 9 am Vancouver time. Please send the product link if you’re shopping, or your order number if you’ve already placed an order.',
    },
    {
      title: 'For a holiday closure',
      paragraphs: [
        'The usual Monday message becomes misleading on a long weekend. State the reopening day and date, then schedule a reminder for the person who will remove the override. Include one place where customers can help themselves while the team is away.',
        'Try a dated version like this for a shop taking a long weekend in January.',
      ],
      example: 'We’re closed through Monday, 4 January. We’ll start reading messages on Tuesday, 5 January at 10 am London time. You can find measurements in the size guide on each product page.',
    },
    {
      title: 'For an urgent change',
      paragraphs: [
        'A request to stop a parcel needs a different answer from a product question. If your tool supports only one away message, add the short sentence below to the general version. Tell the opening shift to check for edits before it prints the packing list.',
        'Choose a keyword the opening shift can search for, and check for plain-language requests too. Some buyers will never use the keyword.',
      ],
      example: 'If you need to change an order, please send the order number and the word CHANGE. We’ll check the packing status when we reopen. Your original order stays in place until we confirm the edit.',
    },
    {
      title: 'Test both sides of the clock',
      paragraphs: [
        'Send one test message just after closing and another just after reopening with a teammate. Check the actual conversation from the buyer’s side. Send a second line after the first message to see whether an entire paragraph repeats.',
        'If a reply still announces the weekend on Monday morning, check the time zone and any special closure dates. Repeat the test whenever your shop changes opening hours.',
      ],
      download: { href: '/en/blog/instagram-auto-reply-after-hours.csv', label: 'Download the away-message test plan (CSV)' },
    },
  ],
  next: { path: '/instagram-automation', label: 'Explore Instagram sales automation' },
};
