import type { Article } from '../articles';

export const sheetOrCrm: Article = {
  slug: 'crm-vs-google-sheets',
  topic: 'crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'CRM чи Google Таблиці для обліку продажів в Instagram',
    seoTitle: 'CRM чи Google Таблиці для магазину',
    description: 'Коли вистачить таблиці, а коли варто перейти на CRM? Проведіть тижневий облік ручних дій і виберіть, де зберігати дані про продажі.',
    sections: [
      {
        title: 'Чого бракує вашій таблиці',
        paragraphs: [
          'Якщо одна людина приймає замовлення, а інша раз на день друкує список на пакування, спільного аркуша може вистачати. Перевірте, чи можна за номером покупки знайти її склад, статус і останню зміну. Якщо доводиться шукати потрібну вкладку за кольором, почніть з єдиної нумерації.',
          'Коли двоє менеджерів одночасно відповідають у Direct, з’являється інше питання. Як зрозуміти, хто вже пообіцяв покупцеві заміну і яка версія замовлення чинна? Тут варто випробувати CRM, що пов’язує листування і замовлення.',
        ],
      },
      {
        title: 'Порахуйте ручні дії за тиждень',
        paragraphs: [
          'На окремому аркуші заведіть чотири колонки. Записуйте номер покупки, тип дії, витрачений час і причину. Відокремте копіювання від пошуку повідомлень і виправлення помилок. Одне й те саме виправлення врахуйте лише раз.',
        ],
        example: 'Умовний тиждень. Перенесли 60 замовлень по 2 хвилини, 12 разів шукали деталі по 3 хвилини й виправили 4 записи по 6 хвилин. Разом 120 + 36 + 24 = 180 хвилин.',
      },
      {
        title: 'Проведіть короткий тест',
        paragraphs: [
          'За прикладом найбільше часу займає перенесення. Спробуйте передати кілька підтверджених замовлень у таблицю через експорт. Порівняйте час разом із перевіркою результату. Три години з прикладу — це вся виміряна робота, а фактична економія буде відома після тесту.',
          'Якщо більшість часу пішла на виправлення різних назв одного товару, спочатку впорядкуйте артикули. Перехід на CRM зі старим каталогом перенесе цю саму проблему.',
        ],
      },
      {
        title: 'Де залишити остаточну версію',
        paragraphs: [
          'Можна поєднати обидва інструменти. Менеджер виправляє замовлення в системі продажів, а команда використовує Google Таблиці для звітів. У Sales AITO можна експортувати підтверджені замовлення з Instagram. Перед переходом визначте, хто звіряє виправлення в таблиці й де колеги мають змінювати дані.',
        ],
      },
    ],
    next: { path: '/pricing', label: 'Порівняти тарифи за обсягом замовлень' },
  },
  en: {
    title: 'CRM or Google Sheets for Instagram orders?',
    seoTitle: 'CRM vs Google Sheets for Instagram orders',
    description: 'Compare a spreadsheet with a CRM using a one-week log of data entry, searches and corrections. Decide where your team should edit an order.',
    sections: [
      {
        title: 'What is missing from your spreadsheet?',
        paragraphs: [
          'A shared sheet can work when one person takes orders and another prints a packing list each morning. Try finding the contents, status and latest change for one order by number. If everyone looks for a tab by colour, start by giving each purchase a unique number.',
          'Two people answering DMs at once face a different problem. Who already promised the customer an exchange, and which version should the packer use? That is a useful test for a CRM that links conversations to orders.',
        ],
      },
      {
        title: 'Log manual work for one week',
        paragraphs: [
          'Create four columns on a separate tab. Record the order number, type of work, minutes spent and cause. Separate copying from looking up messages and correcting errors. Count each correction once.',
        ],
        example: 'Sample week. Copying 60 orders at two minutes each took 120 minutes. Twelve three-minute searches took 36 minutes. Four six-minute fixes added 24 minutes. Total time was 180 minutes.',
      },
      {
        title: 'Run a small trial',
        paragraphs: [
          'In this example, copying takes the most time. Export a few approved orders into a spreadsheet and time the process, including the review. Three hours is the total work measured in the example. Only the trial will tell you how much of it you can save.',
          'If most corrections involve different names for the same product, clean up your SKUs first. Moving the same catalogue into a CRM will carry those inconsistencies over.',
        ],
      },
      {
        title: 'Pick one place for edits',
        paragraphs: [
          'You can use both tools. Let the sales team correct the order in the sales system and use Google Sheets for reporting. Sales AITO can export confirmed Instagram orders to a sheet. Before switching, agree on who checks the exported changes and where colleagues should make corrections.',
        ],
      },
    ],
    next: { path: '/pricing', label: 'Compare plans by order volume' },
  },
};
