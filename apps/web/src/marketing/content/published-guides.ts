import type { Locale } from '../routing/locales';
import { englishGuideSlugs } from '../routing/english-guides';
import { articles, type EnglishGuide } from './articles';
import { instagramCrmContactCards } from './guides/instagram-crm-contact-cards';
import { instagramDmAutomationProductDrops } from './guides/instagram-dm-automation-product-drops';
import { productOrderFormTemplate } from './guides/product-order-form-template';
import { instagramQuickRepliesForShops } from './guides/instagram-quick-replies-for-shops';
import { instagramMessageRequestsShopInbox } from './guides/instagram-message-requests-shop-inbox';
import { instagramAutoReplyAfterHours } from './guides/instagram-auto-reply-after-hours';
import { orderConfirmationEmailTemplate } from './guides/order-confirmation-email-template';
import { inventoryTurnoverRatioOnlineStore } from './guides/inventory-turnover-ratio-online-store';
import { sellThroughRateBySize } from './guides/sell-through-rate-by-size';
import { orderFulfillmentProcessSmallTeam } from './guides/order-fulfillment-process-small-team';

const english: Record<typeof englishGuideSlugs[number], EnglishGuide> = {
  'instagram-crm-contact-cards': instagramCrmContactCards,
  'instagram-dm-automation-product-drops': instagramDmAutomationProductDrops,
  'product-order-form-template': productOrderFormTemplate,
  'instagram-quick-replies-for-shops': instagramQuickRepliesForShops,
  'instagram-message-requests-shop-inbox': instagramMessageRequestsShopInbox,
  'instagram-auto-reply-after-hours': instagramAutoReplyAfterHours,
  'order-confirmation-email-template': orderConfirmationEmailTemplate,
  'inventory-turnover-ratio-online-store': inventoryTurnoverRatioOnlineStore,
  'sell-through-rate-by-size': sellThroughRateBySize,
  'order-fulfillment-process-small-team': orderFulfillmentProcessSmallTeam,
};

export function publishedGuides(locale: Locale) {
  const shared = articles.map(article => ({
    slug: article.slug,
    topic: article.topic,
    published: article.published,
    updated: article.updated,
    copy: article[locale],
    translated: true,
  }));
  if (locale === 'uk') return shared;
  return [
    ...englishGuideSlugs.map(slug => {
      const { topic, published, updated, ...copy } = english[slug];
      return { slug, topic, published, updated, copy, translated: false };
    }),
    ...shared,
  ];
}
