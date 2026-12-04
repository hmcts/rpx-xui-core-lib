import Dexie, { Table } from 'dexie';
import { DateTime } from 'luxon';
import { RpxLanguage } from './rpx-language.enum';
import { TranslatedData } from './models/translated-data.model';

export class Translation {
  id?: number;
  phrase!: string;
  lang!: RpxLanguage;
  translation!: TranslatedData;
  validity!: string;

  public static create(phrase: string, lang: RpxLanguage, translation: TranslatedData, validity: string): Translation {
    const t = new Translation();
    t.phrase = phrase;
    t.lang = lang;
    t.translation = translation;
    t.validity = validity;
    return t;
  }

  isExpired(): boolean {
    return DateTime.fromISO(this.validity) < DateTime.now();
  }
}

export class TranslationDB extends Dexie {
  translations!: Table<Translation, number>;

  constructor() {
    super('RpxTranslations');
    this.version(1).stores({
      translations: '++id, [phrase+lang]'
    });
    this.translations.mapToClass(Translation);
    this.on('ready', async () => {
      const now = DateTime.now();
      await this.translations.filter((row) => {
        if (typeof row.validity !== 'string') return true;
        const expiry = DateTime.fromISO(row.validity);
        return !expiry.isValid || expiry <= now;
      }).delete();
    }, true);
  }
}

export const db = new TranslationDB();
