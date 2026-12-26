import Dexie, { type EntityTable } from 'dexie';
import type { Backup, CatalogEntry, GroceryItem, HistoryEvent, Location, Lot, Product, Recipe, Tombstone, TrayItem } from './types';

export class HomeStockDB extends Dexie {
  locations!: EntityTable<Location, 'id'>;
  products!: EntityTable<Product, 'id'>;
  lots!: EntityTable<Lot, 'id'>;
  catalog!: EntityTable<CatalogEntry, 'id'>;
  grocery!: EntityTable<GroceryItem, 'id'>;
  events!: EntityTable<HistoryEvent, 'id'>;
  tray!: EntityTable<TrayItem, 'id'>;
  recipes!: EntityTable<Recipe, 'id'>;
  tombstones!: EntityTable<Tombstone, 'id'>;
  backups!: EntityTable<Backup, 'id'>;
  settings!: Dexie.Table<{ key: string; value: unknown }, string>;
  constructor() {
    super('homestock');
    this.version(1).stores({
      locations: 'id, order', products: 'id, barcode, updatedAt', lots: 'id, productId, expDate, locationId',
      catalog: 'id, &barcode', grocery: 'id, productId', events: 'id, at, type, productId',
      tray: 'id, createdAt', recipes: 'id', tombstones: 'id, at', backups: '++id, at', settings: 'key'
    });
  }
}
export const db = new HomeStockDB();
/** Tables that hold the user's data: exported, imported, and what a future sync would replicate. */
export const DATA_TABLES = ['locations', 'products', 'lots', 'catalog', 'grocery', 'events', 'recipes'] as const;
export type DataTable = (typeof DATA_TABLES)[number];

export const DEFAULT_LOCATIONS: [string, string, string][] = [
  ['loc-fridge', 'Refrigerator', 'fridge'], ['loc-freezer', 'Freezer', 'freezer'], ['loc-pantry', 'Pantry', 'pantry'],
  ['loc-cabinets', 'Kitchen cabinets', 'cabinet'], ['loc-cleaning', 'Cleaning supplies', 'cleaning'],
  ['loc-household', 'Household essentials', 'home'], ['loc-baby', 'Baby supplies', 'baby']
];
export async function seed() {
  if (await db.settings.get('seeded')) return;
  await db.transaction('rw', db.locations, db.settings, async () => {
    if (await db.settings.get('seeded')) return;
    // updatedAt 0: a default must never win over a real edit in a merge.
    await db.locations.bulkPut(DEFAULT_LOCATIONS.map(([id, name, icon], order) => ({ id, name, icon, order, createdAt: 0, updatedAt: 0 })));
    await db.settings.put({ key: 'seeded', value: true });
  });
}
