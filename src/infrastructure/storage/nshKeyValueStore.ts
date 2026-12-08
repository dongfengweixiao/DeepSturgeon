import { Storage } from "nsh";
import type { KeyValueStorePort } from "../../domain/services/ports";

export class NshKeyValueStore implements KeyValueStorePort {
  async getItem(key: string): Promise<string | null> {
    try {
      return await Storage.getItem(key);
    } catch {
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    await Storage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    await Storage.removeItem(key);
  }
}
