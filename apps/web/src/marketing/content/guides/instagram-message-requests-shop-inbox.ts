import type { EnglishGuide } from '../articles';

export const instagramMessageRequestsShopInbox: EnglishGuide = {
  topic: 'direct',
  published: '2027-01-02',
  updated: '2027-01-02',
  title: 'How to find missed orders in Instagram message requests',
  seoTitle: 'Instagram message requests for shop teams',
  description: 'Check Instagram message requests and hidden requests with a short shop routine. Trace a missing enquiry and assign one person to reply.',
  sections: [
    {
      title: 'A buyer says they wrote yesterday',
      paragraphs: [
        'A customer comments under a scarf photo, “I sent a message about the blue one.” Your teammate searches the main inbox and sees nothing. Before asking the buyer to start again, check which account published the photo and which inbox your teammate opened. A business with a main shop and a pop-up account can easily search the wrong place.',
        'Open Instagram messages on the account that received the enquiry. Look for Requests, then check Hidden requests if that option appears. Messages from people you have never spoken to may be separated from existing conversations. Available folders depend on your account and message settings.',
      ],
    },
    {
      title: 'Trace one request without collecting extra details',
      paragraphs: [
        'Ask for the approximate time and the product in a private conversation if you can reach the buyer. Avoid asking for a phone number or order address under a public post. Look for the sender and the context of the original message before accepting a request.',
        'If a message contains an unexpected account warning or asks you to sign in through a link, leave the link alone. A reference to a product photo by itself does not prove the sender represents the shop or the platform.',
      ],
      example: 'Thanks for flagging this. We’re checking the inbox for the scarf post. Please keep your order and contact details out of the comments.',
    },
    {
      title: 'Check the path from Instagram to your team',
      paragraphs: [
        'Use a willing colleague’s test account with no previous conversation and a harmless phrase such as “Test A, blue scarf”. Record when it was sent, where it first appeared in Instagram and whether it also appeared in the shared inbox your team uses.',
        'If the message appears in Instagram only, record the folder and check which account is connected to the shared tool. If it is missing in Instagram too, first verify the recipient handle and the sender’s delivery screen. These two cases need different investigations.',
      ],
      download: { href: '/en/blog/instagram-message-requests-shop-inbox.csv', label: 'Download the inbox audit worksheet (CSV)' },
    },
    {
      title: 'Give the opening shift a stopping rule',
      paragraphs: [
        'One person checks requests at opening time and after a campaign starts. That person records an owner and a next check for every genuine enquiry that still needs work. When a request moves to the main inbox, keep the same reference so the next teammate can see who is replying.',
        'At closing time, count unresolved requests without an owner. If the number is zero, the team can hand off the remaining named conversations without rereading every request. Keep only operational references in a shared audit sheet.',
      ],
    },
  ],
  next: { path: '/crm-instagram', label: 'Explore the Instagram CRM workflow' },
};
