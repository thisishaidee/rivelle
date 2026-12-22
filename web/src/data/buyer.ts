/** Placeholder data. Replace with API responses. */
import type { PurchaseState } from '../api/contract';
export interface Row { item: string; merchant: string; price: string; date: string; state: PurchaseState; left: string }
export const purchases: Row[] = [
  { item: 'Ankara tote bag', merchant: 'Adire & Co', price: '45.00', date: '22 Dec', state: 'Protected', left: '7 days' },
  { item: 'Desk lamp', merchant: 'Lumen Shop', price: '80.00', date: '18 Dec', state: 'Waiting for merchant', left: '—' },
  { item: 'Sneakers', merchant: 'Kicks Hub', price: '95.00', date: '9 Dec', state: 'Completed', left: '—' }];
export const months = ['July','August','September','October','November','December'];
/** [day, label, amount]; positive is money in */
export const entries: [number, string, number][][] = [
  [[2,'Received',100],[8,'Phone case',-60]], [[3,'Received',100],[11,'Blender',-110]], [[9,'Received',50],[20,'Books',-45]],
  [[1,'Received',200],[17,'Shoes',-150]], [[5,'Received',100],[24,'Backpack',-90]],
  [[9,'Sneakers',-95],[12,'Received',200],[15,'Deposit returned',1],[18,'Desk lamp',-80],[22,'Ankara tote bag',-45]]];
export const blocks = { expired: 'This order has expired. Ask the merchant for a new link.', paid: 'This order is already paid.', cover: 'There isn’t enough cover for this order right now. Nothing has been taken.', suspended: 'This merchant is suspended and can’t take payments.', paused: 'New payments are paused. Disputes and refunds still work.', balance: 'Your balance is 12.00 USDC. Add 33.00 USDC to pay.' };
