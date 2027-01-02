import type { EnglishGuide } from '../articles';

export const orderFulfillmentProcessSmallTeam: EnglishGuide = {
  topic: 'orders',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'An order fulfillment process for a shop with one packing table',
  seoTitle: 'Order fulfillment process for a small shop',
  description: 'Follow a two-item order from Instagram to dispatch. Use a printable pick list, catch a last-minute edit and check the handoff to the carrier.',
  sections: [
    {
      title: 'Give each parcel a place to wait',
      paragraphs: [
        'At 3.30 pm a shop has eight orders to pack, one clear table and a carrier arriving in an hour. One buyer wants to change a mug. If the change lives only in a message, the parcel can be sealed while someone is still typing a reply.',
        'For this small shop the order fulfillment process has four steps. Release an agreed order, pick the items, check the parcel and record the carrier handoff. Each step needs one physical cue. Try an empty tray for a released order, a pick list in the tray, a signed check beside the box and a collection record at the door.',
      ],
    },
    {
      title: 'Release one current version',
      paragraphs: [
        'Order P402 originally contained two sand mugs. The buyer changed one to green and asked for the green one to be wrapped separately. The seller agreed before packing began. Write revision 2 on the new pick list and remove the first copy from the working stack.',
        'Put P402 on the tray before the first mug leaves the shelf. Keep a separate area for orders waiting for a customer answer. A parcel in that area needs a named person to release it, even if everything appears to be inside.',
      ],
      download: { href: '/en/blog/order-fulfillment-process-small-team.csv', label: 'Download the sample pick list (CSV)' },
    },
    {
      title: 'Pick by shelf and check by order',
      paragraphs: [
        'The sample file lists a sand mug on A3, a green mug on A4 and a gift note at the desk. Pick in shelf order. Then turn the list over, read each product label from the tray and compare it with the latest order on screen. Doing the second pass in a different direction makes it harder to read right past the wrong colour.',
        'The note is a packing task, so the shop should find two saleable items and one insert. A count of three without looking at the item codes could let three mugs leave in a box.',
      ],
      example: 'P402 · Revision 2 · One sand mug and one green mug · Green wrapped separately · Gift note checked',
    },
    {
      title: 'Handle the edit that arrives after sealing',
      paragraphs: [
        'If the buyer asks for another change, first locate the parcel. While it is still on the table, move it to the waiting area before answering. If you agree to the edit, replace the pick list and repeat the contents check. Verify that the label still belongs to the revised parcel.',
        'At collection, reconcile the parcels you handed over with the carrier record. Keep any box left behind on tomorrow’s list, even if a label exists. When a shopper asks where their parcel is, the person answering can now distinguish a printed label from a completed handoff.',
      ],
    },
  ],
  next: { path: '/order-management', label: 'Explore order management for Instagram' },
};
