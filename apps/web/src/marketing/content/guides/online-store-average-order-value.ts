import type { Article } from '../articles';

export const basket: Article = {
  slug: 'online-store-average-order-value',
  topic: 'store-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як порахувати середній чек інтернет-магазину за даними CRM',
    seoTitle: 'Середній чек інтернет-магазину за даними CRM',
    description: 'Приклад розрахунку середнього чека з даних CRM. Перевірте знижки, скасовані покупки та замовлення з кількома товарами перед порівнянням двох тижнів.',
    sections: [
      {
        title: 'Визначте, що входить у чек',
        paragraphs: [
          'Щоб оцінити продаж товарів, візьміть завершені покупки за тиждень. Для кожної використайте суму за товари після знижок, без доставки. Скасовані покупки вилучіть і з суми, і з кількості замовлень. Для обох тижнів використовуйте однаковий критерій відбору за датою, наприклад день завершення покупки.',
          'Якщо ви працюєте з експортом підтверджених замовлень у Google Таблиці, додатково перевірте, які з них справді завершено. Статус міг змінитися після експорту.',
        ],
      },
      {
        title: 'Розберіть чотири покупки вручну',
        paragraphs: [
          'В умовному звіті з CRM замовлення А містить товари за 600 і 400 грн зі спільною знижкою 100 грн. Замовлення Б на 700 грн скасували. Замовлення В на 1 200 грн і Г на 600 грн виконали, як і А.',
          'У вибірці залишилося чотири товарні рядки. Якщо поділити суму на чотири, вийде 675 грн. Перевірте кількість унікальних номерів і врахуйте загальну знижку лише раз.',
        ],
        example: 'За товари отримали 900 + 1 200 + 600 = 2 700 грн. Завершених покупок три. Середній чек дорівнює 2 700 ÷ 3 = 900 грн.',
      },
      {
        title: 'З’ясуйте, чому змінився показник',
        paragraphs: [
          'Наступного тижня магазин отримав 3 600 грн за п’ять покупок. Середній чек знизився до 720 грн, хоча загальна сума зросла на 900 грн. Чи потрібно змінювати пропозицію?',
          'Розділіть обидва тижні на покупки з одним товаром і з кількома. Якщо додалося багато окремих недорогих аксесуарів, перевірте, як продаються основні товари в комплекті. Порівняйте частку покупок із комплектом до та після зміни пропозиції за однаковий проміжок часу.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Як організувати облік замовлень магазину' },
  },
  en: {
    title: 'How to calculate average order value from store CRM data',
    seoTitle: 'Average order value from online store CRM data',
    description: 'Calculate average order value from CRM records. Check shared discounts, cancellations and multi-item orders before comparing two weeks of online sales.',
    sections: [
      {
        title: 'Decide what to include',
        paragraphs: [
          'To measure merchandise sales, take purchases completed during the week. Use the price of the goods after discounts and exclude delivery charges. Remove cancelled purchases from both revenue and order count. Use the same date rule for both weeks, such as the day the purchase was completed.',
          'If you start with confirmed orders exported to Google Sheets, check which ones actually reached completion. Their status may have changed since export.',
        ],
      },
      {
        title: 'Work through four purchases by hand',
        paragraphs: [
          'In a sample CRM report, order A contains items priced at UAH 600 and UAH 400 with a shared UAH 100 discount. Order B for UAH 700 was cancelled. Orders C for UAH 1,200 and D for UAH 600 were completed, as was A.',
          'Four product rows remain. Dividing by four would give UAH 675. Check the number of distinct order IDs and apply the order-level discount only once.',
        ],
        example: 'Merchandise sales total 900 + 1,200 + 600 = UAH 2,700. Three purchases were completed. Average order value is 2,700 ÷ 3 = UAH 900.',
      },
      {
        title: 'Investigate the change',
        paragraphs: [
          'The following week the shop took UAH 3,600 across five purchases. Average order value fell to UAH 720 while merchandise sales rose by UAH 900. Should you change the offer?',
          'Split each week into single-item and multi-item purchases. If many more shoppers bought an inexpensive accessory on its own, look at how often it sold alongside a main product. Compare the share of purchases containing the bundle over equal periods before and after changing the offer.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Explore online store order tracking' },
  },
};
