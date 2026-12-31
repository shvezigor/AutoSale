import type { Article } from '../articles';

export const migration: Article = {
  slug: 'online-store-excel-to-crm',
  topic: 'store-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як перевести інтернет-магазин з Excel у CRM за одну зміну',
    seoTitle: 'З Excel у CRM для інтернет-магазину',
    description: 'Підготуйте каталог, звірте тестову партію з 20 замовлень і визначте, де завершити старі продажі. План переходу з Excel у CRM для інтернет-магазину.',
    sections: [
      {
        title: 'Домовтеся, де закінчити відкриті замовлення',
        paragraphs: [
          'Найризикованіший момент переходу настає, коли покупець просить змінити вчорашнє замовлення, а менеджер уже працює в CRM. Для невеликого магазину підійде просте правило з чітким часом переходу.',
        ],
        example: 'У понеділок о 10:00 починаємо оформляти нові покупки в CRM. Усі замовлення, які до 10:00 вже мали номер в Excel, завершуємо там само, навіть якщо клієнт дописав пізніше.',
      },
      {
        title: 'Відокремте каталог від історії покупок',
        paragraphs: [
          'Збережіть копію книги Excel. На робочому аркуші каталогу залиште по одному рядку на кожен варіант товару. Для артикулів із нулями на початку задайте текстовий формат ще до вставлення даних. Порівняйте «0071» і «71» з етикетками на складі.',
          'У Sales AITO можна імпортувати каталог із файлу Excel або CSV. Перевірте на кількох товарах, чи збігаються артикули, назви й ціни. Історію завершених покупок збережіть окремо для довідок.',
        ],
      },
      {
        title: 'Проведіть репетицію на 20 покупках',
        paragraphs: [
          'Візьміть знеособлену вибірку для навчання. У 16 замовленнях є по одній позиції, ще в чотирьох — по дві. Після розподілу за товарами має бути 24 рядки з 20 різними номерами. Якщо одного товару взяли три штуки, а решти по одній, усього вийде 26 одиниць.',
          'Звірте всі три числа. Коли збігаються лише номери, знайдіть покупку з кількома товарами й порівняйте її склад. Для перевірки не запускайте реальну відправку.',
        ],
      },
      {
        title: 'Закрийте першу зміну разом',
        paragraphs: [
          'Попросіть колегу знайти одну стару покупку та одну нову за зверненнями клієнтів. Якщо одну покупку записали двічі, зупиніть комплектацію, визначте чинний запис і повідомте склад. Після завершення останнього старого замовлення закрийте таблицю для редагування.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Як працює каталог у CRM для інтернет-магазину' },
  },
  en: {
    title: 'Moving an online store from Excel to a CRM in one shift',
    seoTitle: 'Excel to CRM migration for online stores',
    description: 'Prepare your product catalogue, reconcile a sample of 20 orders and decide where to finish open sales when switching your online store from Excel to a CRM.',
    sections: [
      {
        title: 'Decide where to finish open orders',
        paragraphs: [
          'The tricky moment comes when a buyer wants to change yesterday’s order and the team is already working in the CRM. For a small shop, a cutover rule with an exact time can settle the question before the first shift starts.',
        ],
        example: 'From 10 am on Monday, enter new purchases in the CRM. Finish any order that already had an Excel number at 10 am in the spreadsheet, even if the customer writes again later.',
      },
      {
        title: 'Separate your catalogue from order history',
        paragraphs: [
          'Save a copy of the workbook. In the working catalogue sheet, keep one row per product variant. Format SKU cells as text before pasting codes with leading zeros. Check “0071” and “71” against the labels on the shelf.',
          'Sales AITO accepts Excel or CSV catalogue imports. Check a few products for matching SKUs, names and prices. Keep a separate archive of completed purchases for reference.',
        ],
      },
      {
        title: 'Rehearse with 20 purchases',
        paragraphs: [
          'Use an anonymised training sample. Suppose 16 orders have one product line each and four have two each. Splitting them into lines should produce 24 rows with 20 distinct order numbers. If one line contains three units and all the others contain one, the total is 26 units.',
          'Check all three counts. If only the order numbers match, pick a multi-item purchase and compare its contents line by line. Keep the exercise separate from live dispatch.',
        ],
      },
      {
        title: 'Close the first shift together',
        paragraphs: [
          'Ask a colleague to locate one old purchase and one new one from customer enquiries. If a purchase appears in both systems, pause packing, identify the correct record and let the warehouse know. Once the last open order in Excel is complete, make the sheet read-only.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Explore the online store CRM catalogue' },
  },
};
