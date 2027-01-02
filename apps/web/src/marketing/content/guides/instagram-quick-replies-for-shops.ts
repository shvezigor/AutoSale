import type { EnglishGuide } from '../articles';

export const instagramQuickRepliesForShops: EnglishGuide = {
  topic: 'direct',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'Six Instagram quick replies for questions that slow down a sale',
  seoTitle: 'Instagram quick replies for online shops',
  description: 'Copy six editable replies for sizing, colours, gift wrap, pickup, substitutions and order edits. Learn which detail to check before you hit send.',
  sections: [
    {
      title: 'Choose a shortcut by the decision it unlocks',
      paragraphs: [
        'A saved reply is a draft a person selects, checks and sends. For a shop, the most useful shortcuts often ask one question. A shopper who writes “How big is it?” needs help choosing a size. Sending a long introduction to your returns policy gives them another paragraph to navigate.',
        'Use the six lines in the file as a starting library. Give each shortcut a name that describes the buyer’s problem. Before saving a line, have a colleague read the question it should answer. If they pick a different shortcut, rename one of them.',
      ],
      download: { href: '/en/blog/instagram-quick-replies-for-shops.csv', label: 'Download six saved reply drafts (CSV)' },
    },
    {
      title: 'Fit and shade',
      paragraphs: [
        'Use “fit” when a customer is comparing sizes. State how you measure the garment before quoting a number. A width measured across a flat shirt and a measurement around the body can be very different even when both are in centimetres.',
        'Use “shade” when the photo contains more than one option. Replace left and right with labels from the actual post. If the buyer is looking at a different image, send the variant name back in writing before creating the order.',
      ],
      example: 'Which size are you comparing? I can check the width laid flat. / Do you mean the sand colour on the left or the stone on the right?',
    },
    {
      title: 'Gift wrap and pickup',
      paragraphs: [
        'The “wrap” shortcut keeps the whole basket from being wrapped by mistake. Follow the answer with a short note beside the item. If the order contains two identical pieces, record how many should be wrapped.',
        'Use “pickup” to establish the location first. Verify the date and opening hours before offering a collection time. On a holiday weekend, even the correct hours from last Tuesday may mislead a customer.',
      ],
      example: 'Which item is the gift? I can check wrapping options for that piece. / Which pickup point works for you? I’ll check its hours for the day you need.',
    },
    {
      title: 'Substitutions and edits',
      paragraphs: [
        'Use “swap” to ask permission before suggesting an alternative. If someone has already paid, leave the original item on the order until the buyer accepts the change.',
        'Use “edit” when a parcel might already be moving. Check the packing record before promising anything. Each Friday, pick a shortcut that staff keep rewriting and compare three sent versions. Save the one sentence that survived all three edits.',
      ],
      example: 'Would you like to see the closest available colour or keep looking for the original? / What would you like to change? I’ll check whether the parcel is still here.',
    },
  ],
  next: { path: '/crm-instagram', label: 'See how to manage Instagram conversations' },
};
