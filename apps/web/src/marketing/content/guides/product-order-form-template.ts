import type { EnglishGuide } from '../articles';

export const productOrderFormTemplate: EnglishGuide = {
  topic: 'store-crm',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'A product order form template for orders taken in DMs',
  seoTitle: 'Product order form template for Google Sheets',
  description: 'Download a free CSV order form for Google Sheets or Excel. Record sizes, quantities and delivery fees, then check the total against a worked example.',
  sections: [
    {
      title: 'Turn one message into two lines',
      paragraphs: [
        '“Can I get two small olive tees and a medium? Same colour. I have a four-dollar code.” One customer has chosen three pieces, but the person picking the order needs two different shelf labels. The order form below gives each variant its own line and keeps both lines under one order number.',
        'Use the file as an internal form for staff taking orders in messages. It contains fictional orders and no customer contact details. Import it into a blank Google Sheet or open it in Excel. Keep a clean copy so the next person can practise on the same examples.',
      ],
      download: { href: '/en/blog/product-order-form-template.csv', label: 'Download the editable product order form (CSV)' },
    },
    {
      title: 'Read the example before changing the numbers',
      paragraphs: [
        'The first two rows of data belong to EX-104. The small shirts cost $18 each, so two come to $36. The medium adds $18. The shop charges $5 for delivery and accepts a $4 discount on the order. The buyer should see $55.',
        'Notice the two zeros in the delivery and discount columns of the second line. The parcel travels once and the voucher applies once. Copying the first line’s charges onto both lines would give $56. That small difference is easy to miss during a busy shift.',
      ],
      example: 'EX-104 · Olive S × 2 and olive M × 1 · Items $54 · Delivery $5 · Discount $4 · Total $55',
    },
    {
      title: 'Make the sheet calculate the total',
      paragraphs: [
        'The CSV contains plain values so you can inspect every number. To calculate future line amounts, enter =E2*F2 in G2 and fill the formula down the rows you use. Keep the delivery and discount columns as positive amounts.',
        'In an empty cell such as M2, enter the formula below. It adds the item amounts and delivery for the order in A2, then subtracts the discount. EX-105 stays outside the result even when it sits directly beneath EX-104. If your spreadsheet uses semicolons as argument separators, replace the commas accordingly.',
      ],
      example: '=SUMIF(A:A,A2,G:G) + SUMIF(A:A,A2,H:H) - SUMIF(A:A,A2,I:I)',
    },
    {
      title: 'Test an edit before using the form on a shift',
      paragraphs: [
        'Change the number of small shirts from two to one. The calculated total should fall to $37. If it stays at $55, check that column G contains formulas. If it falls to $32, check whether you left out the $5 delivery charge.',
        'Give each new purchase a fresh order ID. Keep one currency per order and send only the agreed summary to the buyer. Sharing a link to the working sheet could expose other customers’ orders. When two people regularly edit the same row, review whether your team needs an order history and a named owner for each change.',
      ],
    },
  ],
  next: { path: '/crm-online-store', label: 'See CRM for online stores' },
};
