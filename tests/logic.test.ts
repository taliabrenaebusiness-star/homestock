import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { kindFrom, parseDates } from '../src/lib/dateParser';
import { normalizeBarcode } from '../src/lib/barcode';
import { guessCategory, parseQuick, sameName } from '../src/lib/categories';
import { mapProduct } from '../src/lib/lookup';
import { addDays, bucketOf, daysUntil, today } from '../src/lib/dates';
import { db, seed } from '../src/lib/db';
import { addGrocery, addStock, bump, consume, deleteLocation, deleteProduct, mutate, openOne, removeGrocery, stockOf, saveProduct } from '../src/lib/repo';
import { BUILT_IN, matches, suggest } from '../src/lib/recipes';
import { exportCsv, exportJson, parseBackup, restore } from '../src/lib/backup';
import { dueReminders, toIcs } from '../src/lib/reminders';

const now = new Date(2026, 11, 26);
const first = (t: string, o: 'mdy' | 'dmy' = 'mdy') => parseDates(t, o, now)[0]?.date;
describe('package date reading', () => {
  it.each([
    ['BEST BY 01/31/2027', '2027-01-31'], ['USE BY 01-31-27', '2027-01-31'], ['EXP 2027-01-31', '2027-01-31'], ['BB 31 JAN 2027', '2027-01-31'],
    ['31JAN27 L4021', '2027-01-31'], ['JAN 31 2027', '2027-01-31'], ['JAN 31, 27', '2027-01-31'], ['BEST BEFORE FEB 2027', '2027-02-28'], ['EXP 03/2027', '2027-03-31'],
    ['BEST BY JAN 15', '2027-01-15'], ['BEST BY O1/3I/2O27', '2027-01-31'], ['EXP 013127', '2027-01-31'], ['SEPT 04 2027', '2027-09-04'],
    ['MFG 01/10/2026\nEXP 01/10/2027', '2027-01-10'], ['USE BY\nMAR 05 2027 14:32', '2027-03-05']
  ])('%s', (t, d) => expect(first(t)).toBe(d));
  it('offers both readings of an ambiguous date and follows the preferred order', () => {
    expect(parseDates('03/04/2027', 'mdy', now).map(c => c.date)).toEqual(['2027-03-04', '2027-04-03']);
    expect(first('03/04/2027', 'dmy')).toBe('2027-04-03');
  });
  it('ignores non-dates', () => { expect(parseDates('NET WT 12 OZ 340g', 'mdy', now)).toEqual([]); expect(parseDates('99/99/9999', 'mdy', now)).toEqual([]); });
  it('tells best-by from use-by', () => {
    expect(kindFrom('Best if used by')).toBe('best-by'); expect(kindFrom('USE BY')).toBe('use-by'); expect(kindFrom('Use or freeze by')).toBe('use-by');
    expect(kindFrom('EXP')).toBe('use-by'); expect(kindFrom('BBE')).toBe('best-by'); expect(kindFrom('LOT 4')).toBe(null);
  });
});
describe('barcodes', () => {
  it('normalises', () => {
    expect(normalizeBarcode('036000291452')).toBe('0036000291452'); expect(normalizeBarcode('3017620422003')).toBe('3017620422003');
    expect(normalizeBarcode('04252614', 'UPCE')).toBe('0042100005264'); expect(normalizeBarcode('96385074')).toBe('96385074'); expect(normalizeBarcode('3017620422004')).toBe(null);
  });
});
describe('text helpers', () => {
  it('parses quick add', () => {
    expect(parseQuick('2 milk')).toEqual({ name: 'Milk', qty: 2 }); expect(parseQuick('milk x3')).toEqual({ name: 'Milk', qty: 3 });
    expect(parseQuick('12 oz coffee')).toEqual({ name: '12 oz coffee', qty: 1 }); expect(parseQuick('2% milk')).toEqual({ name: '2% milk', qty: 1 }); expect(parseQuick('7up')).toEqual({ name: '7up', qty: 1 });
  });
  it('categorises', () => {
    for (const [n, c] of [['Whole milk', 'Dairy & Eggs'], ['Baby spinach', 'Produce'], ['Hot dog buns', 'Bakery'], ['Dish soap', 'Cleaning'], ['Bell pepper', 'Produce'], ['Orange juice', 'Beverages'], ['Diapers', 'Baby'], ['Chicken broth', 'Canned Goods'], ['Paper towels', 'Household'], ['Frozen peas', 'Frozen'], ['Canned green beans', 'Canned Goods'], ['Honey ham', 'Meat & Seafood'], ['Four cheese Rice-A-Roni', 'Pantry'], ['Fruit Loops', 'Breakfast']]) expect([n, guessCategory(n)]).toEqual([n, c]);
  });
  it('matches names loosely but not wrongly', () => { expect(sameName('Eggs', 'egg')).toBe(true); expect(sameName('Milk', 'Oat milk')).toBe(false); });
  it('maps an Open Food Facts product', () => {
    expect(mapProduct({ product_name: 'Nutella', brands: 'Ferrero, Nutella', quantity: '400 g', image_front_small_url: 'https://images.openfoodfacts.org/x.jpg', categories_tags: ['en:breakfasts', 'en:spreads'] }, 'x')).toMatchObject({ name: 'Nutella', brand: 'Ferrero', size: '400 g', category: 'Condiments' });
    // shapes seen in the live database
    expect(mapProduct({ lang: 'la', brands: 'Cheerios', product_name: 'Cheerios', product_name_en: 'My Bff', quantity: '18 oz (510 g)' }, 'x')).toMatchObject({ name: 'Cheerios', size: '18 oz (510 g)' });
    expect(mapProduct({ lang: 'en', product_name: 'mac & cheese', quantity: '400 g e' }, 'x')).toMatchObject({ name: 'Mac & cheese', category: 'Pantry', size: '400 g' });
    expect(mapProduct({ code: '1' }, 'x')).toBe(null);
  });
});
describe('inventory', () => {
  beforeEach(async () => { await db.delete(); await db.open(); await seed(); });
  const add = (s: Parameters<typeof addStock>[1]) => mutate(w => addStock(w, s));
  it('keeps separate dates for duplicate products and uses the earliest first', async () => {
    const a = (await add({ name: 'Milk', barcode: '1', qty: 1, expDate: '2027-02-01' })).result;
    const b = (await add({ name: 'Milk', barcode: '1', qty: 2, expDate: '2027-01-10' })).result;
    expect(b.id).toBe(a.id); expect(await db.products.count()).toBe(1); expect(await db.lots.count()).toBe(2);
    await mutate(w => consume(w, a.id, 1));
    expect((await db.lots.where('expDate').equals('2027-01-10').first())!.qty).toBe(1);
    await add({ name: 'Milk', barcode: '1', qty: 1, expDate: '2027-02-01' });
    expect(await db.lots.count()).toBe(2); // identical dates merge
  });
  it('adds to and clears the grocery list automatically, respecting removal', async () => {
    const p = (await add({ name: 'Eggs', qty: 2, minStock: 2 })).result;
    expect(await db.grocery.count()).toBe(0);
    await mutate(w => consume(w, p.id, 1));
    expect(await db.grocery.toArray()).toMatchObject([{ name: 'Eggs', qty: 1, source: 'auto' }]);
    await mutate(async w => await removeGrocery(w, (await db.grocery.toArray())[0].id));
    await mutate(w => consume(w, p.id, 1)); expect(await db.grocery.count()).toBe(0);
    await mutate(w => bump(w, p.id)); await mutate(w => bump(w, p.id)); await mutate(w => consume(w, p.id, 1));
    expect(await db.grocery.count()).toBe(1);
    await add({ name: 'Eggs', qty: 3 }); expect(await db.grocery.count()).toBe(0);
  });
  it('undoes everything a change touched', async () => {
    const p = (await add({ name: 'Rice', qty: 1, minStock: 1 })).result;
    const c = await mutate(w => consume(w, p.id, 1, { type: 'wasted' }));
    expect(await stockOf(p.id)).toBe(0); expect(await db.grocery.count()).toBe(1);
    await c.undo();
    expect(await stockOf(p.id)).toBe(1); expect(await db.grocery.count()).toBe(0); expect(await db.events.where('type').equals('wasted').count()).toBe(0);
    const d = await mutate(w => deleteProduct(w, p.id)); expect(await db.lots.count()).toBe(0); await d.undo(); expect(await stockOf(p.id)).toBe(1);
  });
  it('never takes more than exists and opens one unit at a time', async () => {
    const p = (await add({ name: 'Yogurt', qty: 3, expDate: '2027-01-10' })).result;
    await mutate(async w => await openOne(w, (await db.lots.toArray())[0].id));
    expect((await db.lots.toArray()).map(l => [l.qty, !!l.openedDate]).sort()).toEqual([[1, true], [2, false]]);
    expect((await mutate(w => consume(w, p.id, 9))).result).toBe(3); expect(await db.lots.count()).toBe(0);
  });
  it('remembers products after deletion and moves items out of deleted locations', async () => {
    const p = (await add({ name: 'Peas', barcode: '9', qty: 1, locationId: 'loc-freezer' })).result;
    await mutate(w => deleteLocation(w, 'loc-freezer', 'loc-fridge'));
    expect((await db.lots.toArray())[0].locationId).toBe('loc-fridge');
    await mutate(w => deleteProduct(w, p.id));
    expect(await db.catalog.where('barcode').equals('9').first()).toMatchObject({ name: 'Peas', locationId: 'loc-fridge' });
  });
  it('reacts when the threshold is edited', async () => {
    const p = (await add({ name: 'Soap', qty: 1 })).result;
    await mutate(w => saveProduct(w, { ...p, minStock: 3 })); expect((await db.grocery.toArray())[0].qty).toBe(2);
    await mutate(w => saveProduct(w, { ...p, minStock: 0 })); expect(await db.grocery.count()).toBe(0);
  });
  it('merges repeated grocery entries', async () => { await mutate(w => addGrocery(w, 'Bananas')); await mutate(w => addGrocery(w, 'banana', 2)); expect((await db.grocery.toArray()).map(g => g.qty)).toEqual([3]); });
  it('round-trips a backup and rejects bad ones', async () => {
    await add({ name: 'Beans', barcode: '5', qty: 4, expDate: '2027-05-01', price: 1.25 });
    const json = await exportJson(); await db.delete(); await db.open(); await seed();
    await restore(parseBackup(json), 'replace');
    expect(await db.lots.toArray()).toMatchObject([{ qty: 4, expDate: '2027-05-01', price: 1.25 }]); expect(await db.catalog.count()).toBe(1);
    await restore(parseBackup(json), 'merge'); expect(await db.lots.count()).toBe(1);
    expect(() => parseBackup('{}')).toThrow(); expect(() => parseBackup('nope')).toThrow();
    const bad = JSON.parse(json); bad.data.lots[0].expDate = '2027-99-01'; expect(parseBackup(JSON.stringify(bad)).skipped).toBe(1);
    await add({ name: '=SUM(1)', qty: 1 }); expect(await exportCsv()).toContain("'=SUM(1)");
  });
  it('raises reminders once and writes calendar alarms', async () => {
    await add({ name: 'Ham, sliced', qty: 1, expDate: addDays(today(), 1), expKind: 'use-by' }); await add({ name: 'Rice', qty: 1, expDate: addDays(today(), 60) });
    const [lots, ps] = [await db.lots.toArray(), await db.products.toArray()], due = dueReminders(lots, ps, { remindDays: [0, 1, 3], notified: {} });
    expect(due.map(d => d.product.name)).toEqual(['Ham, sliced']);
    expect(dueReminders(lots, ps, { remindDays: [0, 1, 3], notified: { [due[0].lot.id]: due[0].key } })).toEqual([]);
    const { text, count } = toIcs(lots, ps, [0, 1, 3]);
    expect(count).toBe(2); expect(text).toContain('SUMMARY:Use first: Ham\\, sliced'); expect(text).toContain('TRIGGER:-PT15H'); expect(text).toContain('TRIGGER:PT9H'); expect(text).toContain('TRIGGER:-PT63H');
  });
  it('suggests meals that use soon-due food and skips anything past its use-by date', async () => {
    await add({ name: 'Large Eggs', qty: 6, expDate: addDays(today(), 1) }); await add({ name: 'Cheddar', qty: 1 }); await add({ name: 'Chicken thighs', qty: 1, expDate: addDays(today(), -1), expKind: 'use-by' });
    const ideas = suggest(BUILT_IN, await db.products.toArray(), await db.lots.toArray());
    expect(ideas[0].recipe.id).toBe('r-omelet'); expect(ideas[0].soon.map(p => p.name)).toEqual(['Large Eggs']);
    expect(ideas.every(i => i.have.every(h => !/Chicken/.test(h.product.name)))).toBe(true);
    const m = (i: string, n: string) => matches(i, { name: n, category: 'Pantry' });
    expect([m('chicken', 'Chicken broth'), m('butter', 'Peanut butter'), m('milk', 'Milk chocolate'), m('pasta', 'Barilla Penne'), m('peanut butter', 'Creamy peanut butter'), m('tomato', 'Tomatoes')]).toEqual([false, false, false, true, true, true]);
  });
  it('has well-formed recipes and matches common grocery names', () => {
    expect(new Set(BUILT_IN.map(r => r.id)).size).toBe(BUILT_IN.length); expect(new Set(BUILT_IN.map(r => r.name)).size).toBe(BUILT_IN.length);
    expect(BUILT_IN.every(r => r.steps.length && r.steps.every(Boolean) && r.ingredients.some(i => !i.optional))).toBe(true);
    const m = (i: string, n: string) => matches(i, { name: n, category: 'Pantry' });
    for (const [i, n] of [['tortillas', 'Corn tortillas'], ['mac and cheese', 'Kraft mac & cheese'], ['rice a roni', 'Four cheese Rice-A-Roni'], ['ham', 'Honey ham'], ['ham', 'Honey Smoked Ham Lunch Meat'], ['mac and cheese', 'Original Flavor Macaroni & Cheese Dinner'], ['biscuits', 'Butter Flavored Biscuits'], ['corn', 'Whole Kernel Corn'], ['tortillas', 'Yellow Corn Tortillas'], ['parmesan', 'Kraft 100% Grated Parmesan Cheese'], ['ground turkey', '93% Lean / 7% Fat Fresh Ground Turkey'], ['oats', 'Brown sugar cinnamon oatmeal'], ['cream', 'Heavy whipping cream'], ['ground turkey', 'Ground Turkey 93% Lean'], ['fish', 'Tilapia fillets'], ['buns', 'Hamburger Buns'], ['bbq sauce', 'Sweet Baby Ray’s Barbecue Sauce'], ['sour cream', 'Sour Cream'], ['pasta sauce', 'Marinara Sauce'], ['steak', 'Ribeye steak'], ['rolls', 'Hawaiian rolls'], ['crackers', 'Ritz Crackers'], ['noodles', 'Egg noodles'], ['pork', 'Pork chops'], ['sweet potato', 'Sweet Potatoes'], ['waffles', 'Frozen waffles'], ['bell pepper', 'Red bell peppers'], ['black beans', 'Black Beans']]) expect([i, n, m(i, n)]).toEqual([i, n, true]);
    const roni = { name: 'Four Cheese Flavored Rice', brand: 'Rice-A-Roni', category: 'Pantry' }; expect([matches('rice a roni', roni), matches('rice', roni)]).toEqual([true, false]);
    for (const [i, n] of [['pasta', 'Macaroni & Cheese Dinner'], ['cheese', 'Macaroni & Cheese Dinner'], ['corn', 'Corn tortillas'], ['honey', 'Honey ham'], ['sugar', 'Brown sugar cinnamon oatmeal'], ['cheese', 'Kraft mac & cheese'], ['cheese', 'Four cheese Rice-A-Roni'], ['rice', 'Four cheese Rice-A-Roni'], ['cream', 'Vanilla ice cream'], ['cream', 'Sour cream'], ['bread', 'Bread crumbs'], ['beans', 'Green beans'], ['fish', 'Goldfish crackers'], ['beef', 'Hamburger buns'], ['bread', 'Hot dog buns']]) expect([i, n, m(i, n)]).toEqual([i, n, false]);
  });
  it('buckets dates', () => { expect([-1, 0, 1, 3, 4, 7, 8, 30, 31].map(n => bucketOf(addDays(today(), n)))).toEqual(['past', 'today', 'd3', 'd3', 'd7', 'd7', 'd30', 'd30', 'later']); expect(daysUntil('2027-03-15', '2027-03-13')).toBe(2); });
});
