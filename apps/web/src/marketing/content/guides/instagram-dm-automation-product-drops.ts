import type { EnglishGuide } from '../articles';

export const instagramDmAutomationProductDrops: EnglishGuide = {
  topic: 'direct',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'Instagram DM automation for a product drop with limited stock',
  seoTitle: 'Instagram DM automation for product drops',
  description: 'Plan which Instagram DMs to automate during a launch. Test a sold-out size, two buyers asking for the last item and a change after checkout.',
  sections: [
    {
      title: 'Start with the last jacket',
      paragraphs: [
        'A jacket launch goes live at noon. At 12.03 two people send “I’ll take the last medium” a few seconds apart. If each receives “It’s yours”, the shop already has a problem. An automatic reply can acknowledge both requests immediately while one person decides which order can be filled.',
        'For a limited release, draw a line between information that stays true throughout the launch and information that changes with every sale. A measurement chart belongs on the first side. Availability, reservations and dispatch dates belong on the second.',
      ],
    },
    {
      title: 'Write the safe part of the conversation',
      paragraphs: [
        'List five questions from your last launch. For each one write the shortest answer that will still be accurate if ten other people order before the buyer reads it. A link to the collection or a request for a colour and size often passes this test. A promise to hold an item rarely does.',
        'Make the next step explicit. If an automation asks for a variant, make sure the person receiving the answer can see the original product. A reply of “medium” is almost useless when three styles launched together.',
      ],
      example: 'Thanks for asking about the Field jacket. Which colour and size would you like? We’ll check the remaining stock and confirm whether we can hold one.',
    },
    {
      title: 'Rehearse the race for one medium',
      paragraphs: [
        'Use the checklist with two teammates playing buyers. Give the person managing stock a single fictional medium jacket. Have both buyers ask for it, then have one repeat the message. Count requests by buyer and item. You should see two interested buyers, one available unit and no more than one confirmed reservation.',
        'Decide in advance how the team allocates stock. For example, a shop might give the first confirmed buyer a ten-minute hold. In that case record who owns the hold, the exact expiry time and who releases it. If you cannot enforce the expiry consistently, leave it out of the reply.',
      ],
      download: { href: '/en/blog/instagram-dm-automation-product-drops.csv', label: 'Download the launch rehearsal checklist (CSV)' },
    },
    {
      title: 'Stop the sequence when a buyer changes course',
      paragraphs: [
        'A customer who writes “Actually, can I change the size?” after paying needs someone to find the order and pause packing. Give one person responsibility for that decision. During rehearsal, check that the customer does not get another prompt to choose a product while the edit is open.',
        'After the launch, count contradictory replies and duplicate holds. Read the first conversation in each category. Fix the earliest message that made a promise the team could not keep before you automate another question.',
      ],
    },
  ],
  next: { path: '/instagram-automation', label: 'Explore Instagram sales automation' },
};
