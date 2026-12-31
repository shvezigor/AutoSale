import type { Article } from '../articles';

export const chooseCrm: Article = {
  slug: 'choose-instagram-crm',
  topic: 'crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як вибрати CRM для Instagram-магазину за одне демо',
    seoTitle: 'CRM для Instagram-магазину — як вибрати',
    description: 'Чотири перевірки на демо CRM для Instagram. Дізнайтеся, як оцінити роботу з Direct, зміни в замовленні, передачу діалогу й експорт.',
    sections: [
      {
        title: 'Візьміть на демо одну складну покупку',
        paragraphs: [
          'Попросіть консультанта показати весь шлях однієї покупки. Для тесту достатньо двох схожих товарів і вигаданого листування. Домовтеся, що частину дій ви виконаєте самостійно. Так ви побачите, де менеджеру щодня доведеться перемикатися між вікнами.',
          'Підготуйте два артикули однакових на вигляд чашок на 300 і 450 мл. Першу покупець бачив у дописі, другу обирає після уточнення.',
        ],
        example: '«Хочу пару таких, як на фото. А які більші? Тоді візьму дві по 450 мл. Одну запакуйте окремо».',
      },
      {
        title: 'Перевірки 1 і 2. Діалог і склад замовлення',
        paragraphs: [
          'Спочатку попросіть знайти вихідне повідомлення з картки замовлення. Засічіть, скільки часу займає пошук прохання про окреме пакування. Чи бачить його людина, яка збирає посилку? Якщо ні, з’ясуйте, куди менеджер має його перенести.',
          'Далі змініть одну чашку на меншу. Перевірте, чи можна отримати дві позиції різного об’єму, зберегти загальну кількість дві та перерахувати вартість. Запишіть, які поля довелося вводити повторно.',
        ],
      },
      {
        title: 'Перевірки 3 і 4. Зміна менеджера й експорт',
        solution: 'crm-instagram',
        paragraphs: [
          'Попросіть другого співробітника відкрити замовлення без усних підказок. Нехай назве остаточний склад, умову пакування й наступну дію. Якщо він знову запитує про об’єм, знайдіть, де загубилося останнє уточнення.',
          'Потім відкрийте результат експорту. У таблиці мають збігатися номер покупки, кількість і сума. Якщо вивантаження потрібне бухгалтеру, покажіть йому зразок до вибору тарифу.',
        ],
      },
      {
        title: 'Як порівняти дві системи',
        paragraphs: [
          'Оцініть кожну перевірку від 0 до 2. Нуль означає, що завдання не виконали, одиниця — знадобився обхідний шлях, двійка — менеджер упорався сам. Поруч із балом запишіть час і конкретну перешкоду.',
          'Заздалегідь визначте обов’язкову умову. Наприклад, для майстерні подарунків втрата побажання про пакування критична. Навіть високий загальний бал не компенсує цей ризик.',
        ],
      },
    ],
    next: { path: '/demo', label: 'Замовити демонстрацію Sales AITO' },
  },
  en: {
    title: 'How to choose an Instagram CRM in one demo',
    seoTitle: 'How to choose a CRM for Instagram sales',
    description: 'Use four practical tests to compare Instagram CRM tools. Follow a DM through an order change, a shift handover and a spreadsheet export.',
    sections: [
      {
        title: 'Bring one difficult order to the demo',
        paragraphs: [
          'Ask the presenter to follow a single purchase from start to finish. Bring two similar products and a fictional exchange. Take the controls for part of the demo so you can see when a sales rep would have to switch windows.',
          'Give two similar mugs different SKUs. One holds 300 ml and the other 450 ml. The shopper saw the smaller one in a post but asks about capacity before deciding.',
        ],
        example: '“I’d like a pair like the ones in the photo. Which ones are bigger? I’ll take two 450 ml mugs then. Please wrap one separately.”',
      },
      {
        title: 'Tests 1 and 2. Conversation and order details',
        paragraphs: [
          'Start at the order and find the original gift wrap request. Time the search. Can the person packing the parcel see that request? If they cannot, find out where the rep needs to copy it.',
          'Now swap one mug for a smaller one. Check that the order shows two distinct sizes, still contains two mugs and has the correct revised total. Note any information you had to enter twice.',
        ],
      },
      {
        title: 'Tests 3 and 4. Handover and export',
        solution: 'crm-instagram',
        paragraphs: [
          'Ask a second person to open the order without a verbal briefing. Have them tell you what to pack, which instructions apply and what to do next. If they ask the customer about capacity again, look for the point where the latest decision got lost.',
          'Open the exported record. Compare the order number, total units and amount with the order on screen. If a bookkeeper uses the file, show them a sample before choosing a plan.',
        ],
      },
      {
        title: 'Compare the results',
        paragraphs: [
          'Give each test a score from zero to two. Zero means the task failed, one means a workaround was needed and two means the rep finished unaided. Record elapsed time and the exact hurdle alongside each score.',
          'Decide in advance which failure would rule a system out. A gift shop may reject a tool that loses wrapping instructions even if it scores well on everything else.',
        ],
      },
    ],
    next: { path: '/demo', label: 'Book a Sales AITO demo' },
  },
};
