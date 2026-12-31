import { expect, it } from 'vitest';
import { suggestFields } from './order-column-mapping.js';

it('fills reliable contact numbers and repeated product identifiers when AI abstains', () => {
  expect(suggestFields(["Номер для зв’язку","Як звертатись до отримувача","Номер замовлення","Місто одержувача","Код товару (SKU)","Скільки штук","Загальна сума","Канал продажу"],
    [null,'customer_name','order_id','delivery_city',null,'quantity',null,'channel']))
    .toEqual(['customer_phone','customer_name','order_id','delivery_city','sku','quantity','total_amount','channel']);
});

it('recognises equivalent labels but leaves conflicting labels for manual review', () => {
  expect(suggestFields(["Номер для зв'язку", 'Артикул / SKU', 'Кількість (шт.)', 'Телефон (одержувача)']))
    .toEqual(['customer_phone','sku','quantity',null]);
  expect(suggestFields(['Телефон (ПІБ)', 'Ціна (SKU)', 'Номер ТТН', 'Сума з ПДВ'])).toEqual([null,null,'tracking_number',null]);
  expect(suggestFields(['Резерв', 'Номер для зв’язку', 'Артикул (SKU)'], ['customer_phone',null,'order_id']))
    .toEqual([null,'customer_phone','sku']);
});

it('recognises product color and size locally and accepts custom AI headings', () => {
  expect(suggestFields(['Колір товару / Color', 'Розмір (Size)', 'Колір', 'Розмір упаковки'])).toEqual(['color','size',null,null]);
  expect(suggestFields(['Colour', 'Item size'])).toEqual(['color','size']);
  expect(suggestFields(['Обраний тон', 'Що на бірці'], ['color','size'])).toEqual(['color','size']);
  expect(suggestFields(['Колір / Розмір', 'Колір коробки'])).toEqual([null,null]);
});

it('distinguishes the price, total, payment and waybill from order status', () => {
  const fields = ['unit_price','total_amount','currency','payment_method','payment_status','tracking_number'];
  expect(suggestFields(['Ціна за одиницю','Сума замовлення','Валюта','Метод оплати','Статус оплати','№ ТТН'])).toEqual(fields);
  expect(suggestFields(['Unit price','Order total','Currency','Payment method','Payment status','Tracking number'])).toEqual(fields);
  expect(suggestFields(['Сума позиції', 'Загальна сума'])).toEqual(['line_total', 'total_amount']);
  expect(suggestFields(['Як розрахувався покупець'], ['payment_method'])).toEqual(['payment_method']);
});
