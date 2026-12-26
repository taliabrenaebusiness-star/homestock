import { addStock, mutate, addGrocery } from './repo';
import { addDays, today } from './dates';
export const addSample = () => mutate(async w => {
  const d = (n: number) => addDays(today(), n);
  const rows: Parameters<typeof addStock>[1][] = [
    { name: 'Whole milk', qty: 1, size: '1 gal', expDate: d(2), expKind: 'best-by', minStock: 1, price: 3.89 }, { name: 'Large eggs', qty: 8, size: '12 ct', expDate: d(9), expKind: 'best-by', minStock: 6, price: 0.35 },
    { name: 'Baby spinach', qty: 1, size: '5 oz', expDate: d(0), expKind: 'best-by', price: 3.49 }, { name: 'Chicken breast', qty: 2, expDate: d(1), expKind: 'use-by', price: 5.5 }, { name: 'Greek yogurt', qty: 3, expDate: d(6), expKind: 'best-by', price: 1.29 }, { name: 'Greek yogurt', qty: 2, expDate: d(18), expKind: 'best-by', price: 1.29 },
    { name: 'Cheddar cheese', qty: 1, expDate: d(24), expKind: 'best-by', price: 4.25 }, { name: 'Leftover chili', category: 'Prepared', qty: 2, preparedDate: d(-2), expDate: d(1), expKind: 'estimate' }, { name: 'Frozen peas', qty: 2, expDate: d(200), expKind: 'best-by', price: 1.79 },
    { name: 'Spaghetti', qty: 3, minStock: 2, price: 1.49 }, { name: 'Rice', qty: 1, size: '5 lb', price: 6.99 }, { name: 'Black beans', qty: 4, minStock: 2, price: 0.99 }, { name: 'Diced tomatoes', category: 'Canned Goods', qty: 1, minStock: 3, price: 1.19 }, { name: 'Garlic', qty: 1 }, { name: 'Bananas', qty: 5, expDate: d(3), expKind: 'estimate', price: 0.25 },
    { name: 'Dish soap', qty: 1, minStock: 1, price: 3.29 }, { name: 'Paper towels', qty: 2, minStock: 4, price: 1.99 }, { name: 'Diapers', qty: 24, minStock: 20, price: 0.31 }
  ];
  for (const r of rows) await addStock(w, r);
  await addGrocery(w, 'Tortillas'); await addGrocery(w, 'Avocados', 2);
});
