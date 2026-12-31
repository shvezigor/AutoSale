import type { Article } from '../articles';

export const stock: Article = {
  slug: 'inventory-reorder-point',
  topic: 'orders',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як вести облік залишків і коли дозамовляти товар',
    seoTitle: 'Облік залишків і точка замовлення товару',
    description: 'Скільки одиниць можна продати сьогодні та коли поповнювати запас? Розрахунок для одного артикулу з резервами й поставкою в дорозі.',
    sections: [
      {
        title: 'Розділіть фізичний залишок і доступну кількість',
        paragraphs: [
          'На полиці лежить 18 термочашок. Чотири вже відклали під підтверджені замовлення, ще дві повернули на перевірку. Якщо всі шість входять у фізичний підрахунок і групи не перетинаються, для нових покупців доступні 18 − 4 − 2 = 12 чашок.',
          'У таблиці заведіть для кожного артикулу окремі колонки «На полиці», «У резерві», «На перевірці» та «Доступно». Коли відправляєте відкладену чашку, зменшіть фізичний залишок і резерв одночасно. Доступна кількість при цьому залишається 12.',
        ],
      },
      {
        title: 'Розрахуйте точку замовлення',
        paragraphs: [
          'Для товару зі стабільним попитом візьміть середню кількість продажів за день і помножте на строк поставки в днях. Додайте страховий запас. Це орієнтир, за якого час перевірити потребу в новій партії.',
        ],
        example: 'За 14 днів продали 42 чашки, отже середній попит — 3 на день. Постачання займає 4 дні. Магазин залишає ще 5 чашок на затримки. Точка замовлення дорівнює 3 × 4 + 5 = 17.',
      },
      {
        title: 'Врахуйте товар у дорозі один раз',
        paragraphs: [
          'Доступно 12 чашок, а поріг становить 17. Якщо поставки немає, варто перевірити можливість поповнення. Якщо завтра очікуєте підтверджену партію з 10 чашок, для планування матимете 22. Порівняйте дату прибуття з тим, на скільки днів вистачить поточних 12 одиниць.',
          'Не обіцяйте покупцям усі 22 чашки до приймання. Коли партія приїде, заберіть 10 з колонки «У дорозі» й додайте фактично отримані придатні одиниці до залишку.',
        ],
      },
      {
        title: 'Коли формула підводить',
        paragraphs: [
          'Якщо артикул половину місяця був відсутній, продажі за календарний день занижують попит. Позначайте дні без запасу й дати акцій. Окремо переглядайте строки останніх поставок, щоб вчасно змінити поріг. Для різних кольорів однієї моделі рахуйте попит окремо.',
        ],
      },
    ],
    next: { path: '/solutions', label: 'Робота магазину з каталогом і замовленнями' },
  },
  en: {
    title: 'How to track available stock and calculate a reorder point',
    seoTitle: 'Stock tracking and reorder point example',
    description: 'Calculate how many units you can promise today and when to replenish. A worked example covers reservations, returned goods and incoming stock.',
    sections: [
      {
        title: 'Separate physical stock from available units',
        paragraphs: [
          'There are 18 travel mugs on a shelf. Four are reserved for confirmed orders and two returns await inspection. If all six count towards the physical total and the groups do not overlap, you can sell 18 − 4 − 2 = 12 mugs to new shoppers.',
          'Give each SKU separate columns for physical stock, reservations, items under inspection and available units. When shipping one reserved mug, reduce physical stock and reservations together. Availability stays at 12.',
        ],
      },
      {
        title: 'Calculate the reorder point',
        paragraphs: [
          'For a product with steady demand, multiply average daily sales by the delivery lead time in days. Add a safety buffer. Use this threshold to decide when to review the need for a new purchase.',
        ],
        example: 'The shop sold 42 mugs in 14 days, or three per day. Replenishment takes four days. The shop keeps five extra mugs for delays. The reorder point is 3 × 4 + 5 = 17.',
      },
      {
        title: 'Count incoming stock once',
        paragraphs: [
          'You have 12 available and a threshold of 17. With no delivery due, review replenishment now. If a confirmed shipment of ten arrives tomorrow, you have 22 for planning purposes. Check the arrival date against how long the current 12 will last.',
          'Wait until receipt before promising all 22 mugs to shoppers. Once the shipment arrives, remove ten from the incoming column and add the actual number of usable mugs received to physical stock.',
        ],
      },
      {
        title: 'Know when to revisit the calculation',
        paragraphs: [
          'If a SKU was unavailable for half the month, sales per calendar day will understate demand. Mark stockout dates and promotions in your sheet. Review lead times from recent deliveries and adjust the threshold when those change. Track different colours separately even when they belong to one style.',
        ],
      },
    ],
    next: { path: '/solutions', label: 'Explore catalogue and order workflows' },
  },
};
