import type { EnglishGuide } from '../articles';

export const instagramCrmContactCards: EnglishGuide = {
  topic: 'instagram-crm',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'How to set up an Instagram CRM for customers who buy gifts',
  seoTitle: 'Instagram CRM setup for repeat buyers',
  description: 'Build a contact card that keeps a buyer’s preferences separate from each gift order. Try the sample records and a two-minute check for your team.',
  sections: [
    {
      title: 'Which size does the customer wear?',
      paragraphs: [
        'A buyer messages your apron shop in March to order an adult green apron for a friend. In June they order a blue one for a child. In October they ask, “Could you send me one for myself this time?” What size would you suggest?',
        'An Instagram CRM gives a team a way to connect a conversation with a buyer and their orders. How useful it becomes depends on where you put each fact. In this case the shop knows two things about past gifts and nothing about the buyer’s size. A single “last size” field would give a very confident wrong answer.',
      ],
    },
    {
      title: 'Give each fact a home',
      paragraphs: [
        'Start with a customer reference such as B17. Use it on every purchase so a change of display name does not erase the connection. On the contact record keep the reference, the conversation you use to reach the buyer and preferences they have explicitly asked you to remember.',
        'Give each order a separate number. Put the item, selected variant, delivery instructions and gift message against that number. Even a frequent buyer can send two gifts to different addresses on the same afternoon. A new shipping instruction should never change the destination of an earlier parcel.',
        'When you are unsure where a note belongs, ask a colleague to read it as an instruction for the next purchase. “Wrap separately” sounds reasonable until you realise it applied to one birthday gift. Leave it on G101.',
      ],
    },
    {
      title: 'Run a three-order check',
      paragraphs: [
        'Open the example file and filter the first column to B17. Three lines should remain. Cover the final row and ask someone who has never read the conversation to answer the October question. They should be able to identify both previous purchases and still ask about fit.',
        'Now reveal G130. The buyer picked adult natural without wrapping. Try changing that purchase to green. Only G130 should change. The March gift stays wrapped and the June gift keeps its note. You can use this same exercise when you compare CRM tools or train a new teammate.',
      ],
      example: 'You previously ordered our adult green and child blue aprons as gifts. Which fit and colour would you like for your own apron?',
      download: { href: '/en/blog/instagram-crm-contact-cards.csv', label: 'Download the sample contact and order records (CSV)' },
    },
    {
      title: 'Choose one rule for repeat purchases',
      paragraphs: [
        'When a customer says “the same again”, ask which order they mean and repeat the product details before copying anything. Recheck delivery and gift instructions on every new order. The shop can save time looking up a product without making the customer correct an old address.',
        'For the next week, mark every occasion when someone has to ask a buyer to undo an assumption. At the end of the week, inspect the field that prompted each mistake. A label as small as “Size for this order” can prevent a misunderstanding that would otherwise survive a shift change.',
      ],
    },
  ],
  next: { path: '/crm-instagram', label: 'Explore CRM for Instagram DMs' },
};
