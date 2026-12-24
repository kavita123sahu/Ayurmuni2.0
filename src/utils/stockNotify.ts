import { Utils } from '../common/Utils';

const STOCK_NOTIFY_KEY = 'AYURMUNI_STOCK_NOTIFY';

const readIds = async (): Promise<string[]> => {
  const stored = await Utils.getData(STOCK_NOTIFY_KEY);
  return Array.isArray(stored) ? stored.map(String) : [];
};

export const hasStockNotifyRequest = async (variantId: string) => {
  const id = String(variantId || '').trim();
  if (!id) return false;
  const ids = await readIds();
  return ids.includes(id);
};

export const saveStockNotifyRequest = async (variantId: string) => {
  const id = String(variantId || '').trim();
  if (!id) return false;
  const ids = await readIds();
  if (!ids.includes(id)) {
    ids.push(id);
    await Utils.storeData(STOCK_NOTIFY_KEY, ids);
  }
  return true;
};

export const clearStockNotifyRequest = async (variantId: string) => {
  const id = String(variantId || '').trim();
  if (!id) return false;
  const ids = await readIds();
  await Utils.storeData(
    STOCK_NOTIFY_KEY,
    ids.filter(item => item !== id),
  );
  return true;
};
