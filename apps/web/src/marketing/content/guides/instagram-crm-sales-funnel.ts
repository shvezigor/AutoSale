import type { Article } from '../articles';

export const pipeline: Article = {
  slug: 'instagram-crm-sales-funnel',
  topic: 'instagram-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Воронка продажів у CRM для Instagram. Де зупинився діалог?',
    seoTitle: 'Воронка продажів у CRM для Instagram',
    description: 'Як розібрати 12 діалогів у Direct за етапами продажу. Приклад для магазину взуття з конкретною наступною дією для менеджера на кожному етапі.',
    sections: [
      {
        title: 'Виберіть одну пропозицію для розбору',
        paragraphs: [
          'Після публікації про нові кросівки магазин отримав запитання в Direct. Власник хоче зрозуміти, що заважає людям зробити замовлення. Візьміть діалоги про цю модель за вчорашній день і зафіксуйте в CRM, на чому зупинилася кожна розмова станом на сьогоднішній полудень.',
          'Відкладіть повідомлення про доставку попередніх покупок і реакції без запиту. В умовному прикладі залишилося 12 потенційних покупців. Кожного врахуйте один раз за останньою досягнутою домовленістю.',
        ],
      },
      {
        title: 'Розкладіть розмови за чотирма етапами',
        paragraphs: [
          'Троє запитали про умови, але ще не обрали колір. П’ятеро визначилися з кольором, проте сумніваються в розмірі. Двоє обрали пару та чекають на підсумкову суму. Ще двоє підтвердили замовлення.',
        ],
        example: 'Для перевірки складіть 3 + 5 + 2 + 2. Має вийти 12. Якщо вийшло більше, знайдіть людину, яку записали на кількох етапах одночасно.',
      },
      {
        title: 'Призначте дію для кожної групи',
        paragraphs: [
          'Першій групі дайте відповідь на запитання й покажіть доступні кольори. Для другої підготуйте фактичну довжину устілки конкретної пари. Третій надішліть загальну суму з поясненням умов доставки. У двох підтверджених покупках звірте артикул перед комплектацією.',
          'Почніть із тих, хто вже чекає на обіцяний розрахунок. Потім перегляньте п’ять розмов про розмір. Чи був у менеджера потрібний замір?',
        ],
      },
      {
        title: 'Змініть одну річ у наступній публікації',
        paragraphs: [
          'Якщо запити повторюються, додайте до фото таблицю замірів саме цієї моделі. Через такий самий час після публікації порівняйте частку діалогів, у яких питання розміру лишилося відкритим. Мала вибірка дасть підказку для перевірки на інших моделях взуття.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Переглянути роботу менеджера в CRM для Instagram' },
  },
  en: {
    title: 'An Instagram CRM sales funnel. Where did the conversation stall?',
    seoTitle: 'Instagram CRM sales funnel for DM orders',
    description: 'Review 12 Instagram DMs by sales stage. See how a shoe shop decides which buyers need measurements, a final total or a check before packing.',
    sections: [
      {
        title: 'Pick one offer to review',
        paragraphs: [
          'A shoe shop receives DMs after a post about new trainers. The owner wants to understand what keeps people from ordering. Take yesterday’s conversations about this style and review them in the CRM at a fixed point, say noon today.',
          'Set aside delivery questions about earlier purchases and reactions without an enquiry. In this example 12 prospective buyers remain. Count each one once according to the last decision they reached.',
        ],
      },
      {
        title: 'Sort the conversations into four stages',
        paragraphs: [
          'Three people asked about terms but have yet to choose a colour. Five picked a colour and are unsure about size. Two chose a pair and are waiting for a final total. Two others confirmed their orders.',
        ],
        example: 'Add 3 + 5 + 2 + 2. You should get 12. If the total is higher, look for a buyer recorded at several stages at once.',
      },
      {
        title: 'Give each group a next step',
        paragraphs: [
          'Answer the first group’s questions and show available colours. For the second, get the actual insole length of the pair in question. Send the third group a total with delivery terms. For the two confirmed purchases, match the SKU before packing.',
          'Start with buyers already waiting for a promised quote. Then review the five sizing conversations. Did the rep have the measurements they needed?',
        ],
      },
      {
        title: 'Change one thing in the next post',
        paragraphs: [
          'If the same question keeps coming up, add a measurement chart for this specific style to the photos. After the same interval, compare the proportion of conversations where size is still unresolved. Use the small sample as a clue to test with the next few styles.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'See how a sales rep works in the Instagram CRM' },
  },
};
