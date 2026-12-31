import { expect, it } from 'vitest';
import { suggestFields } from './order-column-mapping.js';

it('fills reliable contact numbers and repeated product identifiers when AI abstains', () => {
  expect(suggestFields(["Номер для зв’язку","Як звертатись до отримувача","Номер замовлення","Місто одержувача","Код товару (SKU)","Скільки штук","Загальна сума","Канал продажу"],
    [null,'customer_name','order_id','delivery_city',null,'quantity',null,'channel']))
    .toEqual(['customer_phone','customer_name','order_id','delivery_city','sku','quantity',null,'channel']);
});

it('recognises equivalent labels but leaves conflicting labels for manual review', () => {
  expect(suggestFields(["Номер для зв'язку", 'Артикул / SKU', 'Кількість (шт.)', 'Телефон (одержувача)']))
    .toEqual(['customer_phone','sku','quantity',null]);
  expect(suggestFields(['Телефон (ПІБ)', 'Ціна (SKU)', 'Номер ТТН', 'Сума з ПДВ'])).toEqual([null,null,null,null]);
  expect(suggestFields(['Резерв', 'Номер для зв’язку', 'Артикул (SKU)'], ['customer_phone',null,'order_id']))
    .toEqual([null,'customer_phone','sku']);
});
