import type { EnglishGuide } from '../articles';

export const sellThroughRateBySize: EnglishGuide = {
  topic: 'orders',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'How to calculate sell-through rate by size before a restock',
  seoTitle: 'Sell-through rate by size with a CSV example',
  description: 'Calculate sell-through for a small clothing drop, account for returns and spot the size that sold out behind an ordinary collection average.',
  sections: [
    {
      title: 'Would you reorder this T-shirt?',
      paragraphs: [
        'A shop receives 60 shirts for a weekend drop and ends Sunday with 22 left. The owner can see two piles of shirts on the shelf. Someone checking the inbox sees five customers asking for a medium. The total for the collection hides the most useful fact for Monday’s buying decision.',
        'Sell-through rate tells you what share of a defined supply sold over a chosen period. For this example we take units shipped, subtract units returned to sellable stock and divide by opening units plus receipts. Multiply the result by 100. We count a reservation only after the item ships.',
      ],
      example: 'Sell-through (%) = 100 × (units shipped − resellable returns) ÷ (opening units + receipts)',
    },
    {
      title: 'Count the same weekend for all three sizes',
      paragraphs: [
        'The shop starts with no shirts in this design and receives 20 of each size. Nine small shirts ship and one comes back in sellable condition. Eight of 20 have sold, giving a 40% sell-through rate. A count at closing should find 12 small shirts.',
        'All 20 mediums ship and none come back. That gives 100% sell-through. Thirteen large shirts ship and three come back, so that size finishes at 50%. You can reproduce the calculation in the sample file by entering =(D2-E2)/(B2+C2) in G2, formatting it as a percentage and filling down.',
      ],
      download: { href: '/en/blog/sell-through-rate-by-size.csv', label: 'Download the size breakdown (CSV)' },
    },
    {
      title: 'Rebuild the collection total',
      paragraphs: [
        'The three sizes sold 8, 20 and 10 net units. Divide their sum of 38 by 60 and you get 63.3%. The shelf check agrees because 12 small plus 10 large leaves 22. If those totals disagree, check for transfers, damaged goods or parcels still waiting to ship.',
        'For a later drop you might buy twice as many mediums as smalls. Always divide combined units sold by combined supply. Averaging three percentages gives each size equal weight even if one size accounted for most of the stock.',
      ],
    },
    {
      title: 'Use the first stockout time',
      paragraphs: [
        'If the final medium sold on Friday evening, the weekend figure cannot tell you how many more would have sold on Saturday. Look for distinct requests after the stockout. A customer who asks twice about the same shirt is one potential buyer.',
        'Before you reorder, write the date range and counting rule beside the calculation. A dashboard using a rolling month, different treatment of returns or a different definition of supply can reasonably show another percentage. Compare like periods before changing the size mix.',
      ],
    },
  ],
  next: { path: '/crm-online-store', label: 'Explore the online store CRM' },
};
