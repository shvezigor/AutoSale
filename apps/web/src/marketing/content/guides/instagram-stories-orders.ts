import type { Article } from '../articles';

export const story: Article = {
  slug: 'instagram-stories-orders',
  topic: 'instagram-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як оформити замовлення з Instagram Stories, коли покупець пише «цю»',
    seoTitle: 'Замовлення з Instagram Stories у CRM',
    description: 'Два схожі товари в Stories й одне коротке повідомлення в Direct. Як уточнити модель, перевірити ціну та перенести вибір покупця в замовлення CRM.',
    sections: [
      {
        title: 'Дайте покупцеві коротку назву товару',
        paragraphs: [
          'Припустімо, ви показуєте дві схожі сумки в сусідніх Stories. Одну назвіть «Луна 18», другу — «Луна 24». Цифри означають ширину в сантиметрах. Додайте назву на кожне фото, зокрема на крупний план застібки. Так покупець зможе назвати модель, навіть якщо збереже лише один кадр.',
          'Перед публікацією звірте назву, артикул і ціну з каталогом. Якщо акція стосується лише меншої сумки, вкажіть це поруч із ціною.',
        ],
      },
      {
        title: 'Відновіть контекст повідомлення в Direct',
        paragraphs: [
          'Клієнт пише «Беру цю в чорному». Відкрийте діалог у CRM для Instagram і перевірте попередні репліки. Якщо покупець уже назвав розмір, підтвердьте вибір одразу. Коли з тексту модель не зрозуміла, запропонуйте два конкретні варіанти.',
        ],
        example: '«У чорному є “Луна 18” за 950 грн і “Луна 24” за 1 250 грн. Підкажіть, яку ширину обрали — 18 чи 24 см?»',
      },
      {
        title: 'Перевірте, чи поміститься блокнот',
        paragraphs: [
          'Покупець уточнює «Та, в яку влізе мій блокнот». Запитайте його розміри й виміряйте внутрішнє відділення сумки та отвір застібки. Зовнішня ширина сама по собі не підкаже, чи поміститься річ.',
          'Коли покупець обрав більшу модель, звірте артикул чорної «Луни 24» в каталозі. Повторіть модель, колір, кількість і ціну перед оформленням.',
        ],
      },
      {
        title: 'Перевірте наступну серію Stories',
        paragraphs: [
          'Зберіть запитання, які довелося поставити кільком покупцям. Якщо всі перепитують про місткість, покажіть у наступній історії сумку з блокнотом і підпишіть його розміри. Порахуйте, у скількох із наступних десяти діалогів модель вдалося визначити з першого повідомлення.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Як працювати з діалогами в CRM для Instagram' },
  },
  en: {
    title: 'How to take an Instagram Stories order when the buyer says “this one”',
    seoTitle: 'Instagram Stories orders in your CRM',
    description: 'Two similar products in Stories and one short DM. Learn how to identify the right model, verify the price and turn the shopper’s choice into a CRM order.',
    sections: [
      {
        title: 'Give shoppers a short product name',
        paragraphs: [
          'Imagine showing two similar bags in consecutive Stories. Call one “Luna 18” and the other “Luna 24”. The numbers indicate the width in centimetres. Put the name on every image, including the close-up of the clasp. A buyer who saves just one frame can still identify the bag.',
          'Before posting, match the name, SKU and price to the catalogue. If only the smaller bag is on sale, put that detail next to the price.',
        ],
      },
      {
        title: 'Recover the context of a DM',
        paragraphs: [
          'The buyer writes “I’ll take this one in black.” Open the Instagram conversation in the CRM and read the earlier messages. If the buyer already specified the size, confirm the choice directly. If the model is unclear, offer two concrete options.',
        ],
        example: '“In black we have the Luna 18 for UAH 950 and the Luna 24 for UAH 1,250. Which width did you have in mind, 18 or 24 cm?”',
      },
      {
        title: 'Check the fit before picking a SKU',
        paragraphs: [
          'The reply is “The one that fits my notebook.” Ask for its dimensions and measure the lining and the opening of the bag. External width alone can’t tell you whether the notebook will fit.',
          'Once the buyer chooses the larger size, check the SKU for the black Luna 24. Repeat the model, colour, quantity and price before placing the order.',
        ],
      },
      {
        title: 'Test the next set of Stories',
        paragraphs: [
          'Collect questions that came up repeatedly. If everyone asks about capacity, show the bag with a notebook inside and label its dimensions. Count how many of the next ten conversations identify the model in the first message.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Explore conversations in the Instagram CRM' },
  },
};
