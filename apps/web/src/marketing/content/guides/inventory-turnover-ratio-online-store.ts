import type { EnglishGuide } from '../articles';

export const inventoryTurnoverRatioOnlineStore: EnglishGuide = {
  topic: 'orders',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'How to calculate inventory turnover when stock arrives in batches',
  seoTitle: 'Inventory turnover ratio for an online store',
  description: 'Calculate inventory turnover using cost of goods sold and average stock. See why two stock counts can hide a large delivery in the middle of the quarter.',
  sections: [
    {
      title: 'What the ratio tells a shop owner',
      paragraphs: [
        'The inventory turnover ratio measures how many times a business sold the equivalent of its average inventory during a period. Divide cost of goods sold for the period by average inventory at cost. For a shop that buys in large batches, the most consequential choice can be which days you measure.',
        'Consider a stationery shop with $2,000 of stock on 1 January and another $2,000 on 31 March. During that quarter the cost of the products it sold was $12,000. A quick calculation suggests six turns. The owner remembers a storeroom full of notebooks for most of February. Both observations can be true.',
      ],
    },
    {
      title: 'Calculate a first estimate',
      paragraphs: [
        'Start with the average of the opening and closing values. The sum of $2,000 and $2,000 divided by two is $2,000. Divide $12,000 by that number and you get six turns for the quarter. Record the period alongside the result so you do not compare it with a full year by accident.',
        'Use the cost assigned to the goods that were sold. If a notebook cost the shop $4 and the buyer paid $9, the sale contributes $4 to the numerator in this simplified example. Using the selling price in that calculation would make a price rise look like faster stock movement.',
      ],
      example: 'Quarterly turns = cost of goods sold in the quarter ÷ average inventory at cost',
    },
    {
      title: 'Look at the dates between the two counts',
      paragraphs: [
        'Open the worksheet. The four inventory values are $2,000 at the start, then $8,000, $6,000 and $2,000 at successive month ends. Treating those four observations equally gives a sample average of $4,500. Dividing $12,000 by $4,500 gives about 2.67 turns.',
        'The two estimates describe exactly the same sales. The difference is how well the snapshots represent the stock you held. The second estimate still misses changes between counts. If daily closing balances are available, average those over the period and use the same method next quarter.',
      ],
      download: { href: '/en/blog/inventory-turnover-ratio-online-store.csv', label: 'Download the stock snapshot example (CSV)' },
    },
    {
      title: 'Choose a shelf to investigate',
      paragraphs: [
        'Split the calculation into notebooks and accessories, keeping costs and stock in the same group. If notebooks turn slowly, look for one particular design or size that stayed on the shelf. Check whether stock was unavailable in another design before reducing the next order across the range.',
        'When average stock is zero, leave the ratio undefined and check the timing of receipts and sales. A spreadsheet that silently turns a division error into zero can send the buyer looking for unsold stock that never existed.',
      ],
    },
  ],
  next: { path: '/crm-online-store', label: 'Organise your online store catalogue' },
};
