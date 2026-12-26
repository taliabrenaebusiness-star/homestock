export type DateKind = 'use-by' | 'best-by' | 'estimate';
export interface Row { id: string; createdAt: number; updatedAt: number }

export interface Location extends Row { name: string; icon: string; order: number }

/** One product profile. Physical stock lives in Lots, so every batch keeps its own dates. */
export interface Product extends Row {
  name: string; brand: string; category: string; size: string; barcode: string;
  photo: string; locationId: string; minStock: number; notes: string;
  /** Set when the user removes an automatic grocery line; cleared once restocked. */
  autoSnoozed?: boolean;
}
export interface Lot extends Row {
  productId: string; locationId: string; qty: number;
  purchaseDate: string; openedDate: string; preparedDate: string;
  expDate: string; expKind: DateKind; price: number | null;
  /** Days-before reminders for this batch only; null = use the app default. */
  remind: number[] | null;
}
/** What a barcode was last time: makes the second scan instant and offline. */
export interface CatalogEntry extends Row {
  barcode: string; name: string; brand: string; size: string; category: string;
  photo: string; locationId: string; minStock: number; price: number | null;
}
export interface GroceryItem extends Row {
  name: string; category: string; qty: number; checked: boolean;
  productId: string; source: 'auto' | 'manual' | 'recipe'; price: number | null;
}
export type EventType = 'purchase' | 'used' | 'wasted' | 'adjust';
export interface HistoryEvent extends Row {
  type: EventType; productId: string; name: string; category: string; qty: number; price: number | null; at: number;
}
export type LookupStatus = 'looking' | 'found' | 'known' | 'notfound' | 'offline';
/** A scanned item waiting to be saved. Stored, so a closed app never loses a haul. */
export interface TrayItem extends Row {
  barcode: string; status: LookupStatus; name: string; brand: string; size: string; category: string;
  photo: string; locationId: string; qty: number; expDate: string; expKind: DateKind; price: number | null;
}
export interface Ingredient { name: string; optional?: boolean }
export interface Recipe extends Row { name: string; minutes: number; ingredients: Ingredient[]; steps: string[]; custom: boolean }
export interface Tombstone { id: string; table: string; rowId: string; at: number }
export interface Backup { id?: number; at: number; json: string; items: number }
export interface Settings {
  name: string; onboarded: boolean; theme: 'system' | 'light' | 'dark'; remindDays: number[];
  dateOrder: 'mdy' | 'dmy'; sound: boolean; notify: boolean; currency: string;
  favorites: string[]; lastExport: number; notified: Record<string, string>;
}
