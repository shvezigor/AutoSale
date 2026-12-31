import type { Article } from '../articles';

export const planChoice: Article = {
  slug: 'online-store-crm-cost',
  topic: 'store-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Скільки коштує CRM для інтернет-магазину в розрахунку на замовлення',
    seoTitle: 'Вартість CRM для інтернет-магазину',
    description: 'Як вибрати тариф CRM за обсягом замовлень, командою та каталогом. Рахуємо витрати на одну покупку у звичайний місяць і в сезон розпродажів.',
    sections: [
      {
        title: 'Підготуйте три числа для порівняння',
        paragraphs: [
          'Випишіть кількість замовлень за минулий місяць, людей, яким потрібен доступ до CRM, і товарів у каталозі. Порахуйте також окремі варіанти, якщо ви ведете їх як самостійні товари. Поруч запишіть ті самі показники за найактивніший місяць.',
          'Уявімо магазин із 250 замовленнями, трьома користувачами й 1 600 товарами. Перед святами кількість замовлень зростає до 420, а на допомогу виходить четвертий працівник.',
        ],
      },
      {
        title: 'Порахуйте вартість підписки на одне замовлення',
        paragraphs: [
          'За місячними тарифами Sales AITO на 31 грудня 2026 року звичайний місяць вкладається у Start. Його межі — 300 замовлень, три користувачі й 2 000 товарів. Ділимо 350 грн на 250 і отримуємо 1,40 грн на замовлення.',
          'У сезон для цього прикладу підійде Growth. За 420 замовлень і підписки 1 000 грн виходить приблизно 2,38 грн на замовлення. Перед рішенням звірте актуальні умови на сторінці тарифів.',
        ],
      },
      {
        title: 'Перевірте, який ліміт спрацює першим',
        paragraphs: [
          'Припустімо, рекламу відклали й магазин знову отримав 250 замовлень. Якщо доступ досі потрібен чотирьом людям, обмеження за користувачами залишається. Місячні 1 000 грн тепер дають 4 грн на замовлення.',
        ],
        example: 'Для бюджету запишіть поруч три сценарії — звичайний місяць із трьома людьми, пік із чотирма та спокійний місяць із розширеною командою.',
      },
      {
        title: 'Додайте час на запуск',
        paragraphs: [
          'Якщо підготовка каталогу й навчання зайняли шість годин за умовної внутрішньої ставки 150 грн, додайте до першого місяця 900 грн. Для першого сценарію це разом 1 250 грн, або 5 грн на замовлення. Наступного місяця враховуйте тільки роботи, які справді повторяться.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Як інтернет-магазин працює із замовленнями в CRM' },
  },
  en: {
    title: 'What does an online store CRM cost per order?',
    seoTitle: 'Online store CRM cost per order',
    description: 'Choose a CRM plan by order volume, staff access and catalogue size. Compare cost per order in a regular month, during a sale and after hiring.',
    sections: [
      {
        title: 'Gather three numbers',
        paragraphs: [
          'Write down last month’s order count, the number of people who need CRM access and the number of products in the catalogue. Include individual variants if you manage them as separate products. Repeat the exercise for the busiest month of the year.',
          'Imagine a shop with 250 orders, three users and 1,600 products. In the holiday rush, orders rise to 420 and a fourth person joins the team.',
        ],
      },
      {
        title: 'Divide the monthly fee by actual orders',
        paragraphs: [
          'Using Sales AITO monthly prices on 31 December 2026, the regular month fits Start. Its limits are 300 orders, three users and 2,000 products. Divide UAH 350 by 250 to get UAH 1.40 per order.',
          'Growth covers the holiday example. At 420 orders, the UAH 1,000 subscription costs about UAH 2.38 per order. Check current terms on the pricing page before choosing a plan.',
        ],
      },
      {
        title: 'Find the first limit you will reach',
        paragraphs: [
          'Suppose the promotion is postponed and volume stays at 250 orders. If four people still need access, the user limit remains the deciding factor. The UAH 1,000 fee now works out to UAH 4 per order.',
        ],
        example: 'Budget for three situations side by side. Include a regular month with three people, a peak with four and a quiet month with the larger team.',
      },
      {
        title: 'Allow time for setup',
        paragraphs: [
          'If catalogue preparation and training take six hours at an illustrative internal rate of UAH 150 an hour, add UAH 900 to the first month. In the first scenario the total becomes UAH 1,250, or UAH 5 per order. Next month include only work that will actually recur.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Explore order handling in the online store CRM' },
  },
};
