import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy } from '@angular/core';
import { liveQuery } from 'dexie';
import { DateTime } from 'luxon';
import { BehaviorSubject, combineLatest, from, Observable, of, Subscription, timer } from 'rxjs';
import { catchError, finalize, map, take, tap } from 'rxjs/operators';
import { db, Translation } from './db';
import { matchCase } from './helpers/match-case/match-case.helper';
import { splitPhraseIntoComponents, splitWithLiterals } from './helpers/replace-placeholders/replace-placeholders.helper';
import { TranslatedData } from './models/translated-data.model';
import { RpxLanguage, YesOrNoValue } from './rpx-language.enum';
import { RpxTranslationConfig } from './rpx-translation.config';

function translationData(value: unknown): TranslatedData | undefined {
  if (typeof value === 'string') return { translation: value };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const data = value as Record<string, unknown>;
  if (!Object.hasOwn(data, 'translation') || typeof data['translation'] !== 'string') return undefined;
  if (Object.hasOwn(data, 'yes') && typeof data['yes'] !== 'string') return undefined;
  if (Object.hasOwn(data, 'no') && typeof data['no'] !== 'string') return undefined;
  if (Object.hasOwn(data, 'yesOrNoField') && typeof data['yesOrNoField'] !== 'boolean') return undefined;
  return data as unknown as TranslatedData;
}

export type Replacements = { [key: string]: string };

@Injectable()
export class RpxTranslationService implements OnDestroy {
  private readonly lifetime = new Subscription();
  private currentLanguage: RpxLanguage = 'en';
  private languageKey = 'exui-preferred-language';

  private phrases: { [phrase: string]: BehaviorSubject<TranslatedData> } = Object.create(null);
  private observables: { [phrase: string]: Observable<TranslatedData> } = Object.create(null);
  private cacheGeneration = 0;
  private requestSubscriptions = new Subscription();
  private retryAfter: Record<string, number> = Object.create(null);
  private subscribers: Record<string, number> = Object.create(null);
  private cacheSubscriptions: { [phrase: string]: Subscription } = Object.create(null);
  private requesting: { [lang: string]: string[] } = {};
  private inFlight: { [lang: string]: Set<string> } = {};
  private requestTimerSubscription: Subscription | null = null;
  private languageSource: BehaviorSubject<RpxLanguage> = new BehaviorSubject<RpxLanguage>(this.currentLanguage);
  public language$: Observable<RpxLanguage>;

  public get language(): RpxLanguage {
    return this.currentLanguage;
  }

  public set language(lang: RpxLanguage) {
    if ((lang === 'en' || lang === 'cy') && lang !== this.currentLanguage) {
      this.currentLanguage = lang;
      this.persistLanguage();
      this.languageSource.next(lang);
      Object.keys(this.phrases).forEach((phrase) => {
        if (!this.lifetime.closed && Object.hasOwn(this.phrases, phrase)) this.translate(phrase);
      });
    }
  }

  constructor(
    private config: RpxTranslationConfig,
    private http: HttpClient
  ) {
    this.lifetime.add(this.requestSubscriptions);
    const persistedLanguage = this.getPersistedLanguage();
    if (persistedLanguage) {
      this.language = persistedLanguage;
    } else {
      // no language persisted yet, save default
      this.persistLanguage();
    }
    this.language$ = this.languageSource.asObservable();
  }

  ngOnDestroy(): void {
    this.lifetime.unsubscribe();
  }

  public clearCache(): Promise<void> {
    ++this.cacheGeneration;
    this.requestTimerSubscription?.unsubscribe();
    this.requestTimerSubscription = null;
    this.requestSubscriptions.unsubscribe();
    this.requestSubscriptions = new Subscription();
    this.lifetime.add(this.requestSubscriptions);
    const observers = Object.values(this.cacheSubscriptions);
    const phrases = Object.values(this.phrases);
    this.cacheSubscriptions = Object.create(null);
    this.phrases = Object.create(null);
    this.observables = Object.create(null);
    this.subscribers = Object.create(null);
    this.retryAfter = Object.create(null);
    this.requesting = {};
    this.inFlight = {};
    observers.forEach(observer => observer.unsubscribe());
    phrases.forEach(phrase => phrase.complete());
    return db.translations.clear();
  }

  public getTranslation$(phrase: string): Observable<string> {
    return this.getTranslatedData((phrase || '').trim()).pipe(
      map((t) => t.translation)
    );
  }

  public getTranslationWithReplacements$(phrase: string, replacements: Replacements, literals?: Replacements): Observable<string> {
    if (literals) {
      const components = splitWithLiterals(phrase, replacements, literals);
      if (!components.length) return of('');
      const translated = components.map(({ value, literal }) => literal
        ? of(value)
        : this.getTranslatedData(value).pipe(map((data) => data.translation)));
      return combineLatest(translated).pipe(
        map((values) => values.join(''))
      );
    }
    // Split the phrase into components first based on replacements
    const components = splitPhraseIntoComponents(phrase, replacements);
    if (!components.length) return of('');

    // Translate each component individually using getTranslatedData and then combine them
    const translatedComponents$ = components.map((component) => this.getTranslatedData(component).pipe(
      map((translatedData) => translatedData.translation) // Extract the translated string
    ));

    return combineLatest(translatedComponents$).pipe(
      map((values: string[]) => values.join('')) // Join the strings without any separator
    );
  }

  public getTranslationWithYesOrNo$(phrase: string, yesOrNoValue: string): Observable<string> {
    const isYes = yesOrNoValue?.toLowerCase() === YesOrNoValue.YES.toLowerCase();

    return this.getTranslatedData(phrase).pipe(map((translatedData: TranslatedData) => {
      const yesOrNoTranslated = isYes ? (translatedData.yes || yesOrNoValue)
        : (translatedData.no || yesOrNoValue);
      return matchCase(yesOrNoValue!, yesOrNoTranslated);
    }
    ));
  }

  private getTranslatedData(phrase: string): Observable<TranslatedData> {
    if (!Object.hasOwn(this.observables, phrase)) {
      const observable = new Observable<TranslatedData>((subscriber) => {
        if (this.lifetime.closed) {
          subscriber.next({ translation: phrase });
          subscriber.complete();
          return;
        }
        const generation = this.cacheGeneration;
        this.observables[phrase] ??= observable;
        this.subscribers[phrase] = (this.subscribers[phrase] ?? 0) + 1;
        if (!Object.hasOwn(this.phrases, phrase)) this.translate(phrase);
        const subscription = this.phrases[phrase].subscribe(subscriber);
        return () => {
          subscription.unsubscribe();
          if (generation !== this.cacheGeneration) return;
          if (--this.subscribers[phrase] !== 0) return;
          this.cacheSubscriptions[phrase]?.unsubscribe();
          delete this.cacheSubscriptions[phrase];
          delete this.subscribers[phrase];
          delete this.phrases[phrase];
          delete this.observables[phrase];
          const lookup = this.normalisePhraseSpacing(phrase);
          if (!Object.keys(this.phrases).some(key => this.normalisePhraseSpacing(key) === lookup)) {
            delete this.retryAfter[lookup];
            for (const lang of Object.keys(this.requesting)) {
              this.requesting[lang] = this.requesting[lang].filter(value => value !== lookup);
            }
          }
        };
      });
      this.observables[phrase] = observable;
    }
    const lookup = this.normalisePhraseSpacing(phrase);
    if (this.language === 'cy' && this.retryAfter[lookup] !== undefined && Date.now() >= this.retryAfter[lookup]) {
      delete this.retryAfter[lookup];
      this.load(phrase, this.language);
    }
    return this.observables[phrase];
  }

  private normalisePhraseSpacing(phrase: string): string {
    const safePhrase = phrase || '';
    if (safePhrase.trim().length === 0) {
      return phrase || '';
    }

    return safePhrase.trim().replace(/[^\S\r\n]+/g, ' ');
  }

  private translate(phrase: string): Observable<TranslatedData> {
    const lang = this.language;
    const lookupPhrase = this.normalisePhraseSpacing(phrase);
    // A phrase has one cache observer, belonging to its currently selected language.
    this.cacheSubscriptions[phrase]?.unsubscribe();
    delete this.cacheSubscriptions[phrase];
    if (!Object.hasOwn(this.phrases, phrase)) {
      this.phrases[phrase] = new BehaviorSubject<TranslatedData>({ translation: phrase });
    }

    if (lang === 'en' || !this.shouldTranslate(lookupPhrase)) {
      this.phrases[phrase].next({ translation: phrase });
    } else {
      // A newer replacement must not be shadowed by a row whose deletion failed.
      this.cacheSubscriptions[phrase] = from(liveQuery(() => db.translations.where('[phrase+lang]').equals([lookupPhrase, lang]).last())).pipe(
        catchError(() => {
          if (!this.lifetime.closed) console.warn('Translation cache read failed');
          return of(undefined);
        }),
        tap((t) => {
          if (this.lifetime.closed || this.language !== lang) return;
          const cached = t && typeof t.translation === 'object' ? translationData(t.translation) : undefined;
          if (t && !t.isExpired() && cached) {
            this.phrases[phrase].next(cached);
          } else {
            if (t) {
              // Remove expired or invalid cache entries.
              void Promise.resolve(db.translations.delete(t.id!)).catch((): void => {
                if (!this.lifetime.closed) console.warn('Translation cache delete failed');
              });
            }
            this.phrases[phrase].next({
              translation: `${phrase} [Translation in progress]`,
              yes: 'Yes [Translation in progress]',
              no: 'No [Translation in progress]'
            });
            if (!this.lifetime.closed && this.language === lang && Object.hasOwn(this.phrases, phrase)) this.load(phrase, lang);
          }
        })
      ).subscribe(() => ({}));
      this.lifetime.add(this.cacheSubscriptions[phrase]);
    }

    return this.phrases[phrase].asObservable();
  }

  private shouldTranslate(phrase: string): boolean {
    if (!phrase || !/[a-zA-Z]/.test(phrase)) {
      return false;
    }

    if (phrase.includes('[Translation in progress]')) {
      return false;
    }

    // check if phrase consists of a placeholder only (eg ${key})
    if (/^\$\{[^}]+\}$/.test(phrase.trim())) {
      return false;
    }

    return true;
  }

  private load(phrase: string, lang: RpxLanguage): void {
    const lookupPhrase = this.normalisePhraseSpacing(phrase);

    if (lang === 'en' || !this.shouldTranslate(lookupPhrase)) {
      this.phrases[phrase].next({
        translation: phrase,
        yes: 'Yes',
        no: 'No'
      });
      return;
    }

    if (!this.requesting.hasOwnProperty(lang)) {
      this.requesting[lang] = [];
    }

    if (this.requesting[lang].indexOf(lookupPhrase) !== -1 || this.inFlight[lang]?.has(lookupPhrase)) {
      return;
    }

    // Prevent making a API call with empty array of phrase
    if (lookupPhrase.length === 0) {
      return;
    }

    this.requesting[lang].push(lookupPhrase);

    if (this.requestTimerSubscription) {
      this.requestTimerSubscription.unsubscribe();
    }

    this.requestTimerSubscription = timer(this.config.debounceTimeMs).subscribe(() => {
      const phrases = this.requesting[lang];
      this.requesting[lang] = [];
      this.requestTimerSubscription = null;
      if (!phrases.length) return;
      const inFlight = this.inFlight[lang] ??= new Set<string>();
      phrases.forEach((p) => inFlight.add(p));
      const url = this.config.baseUrl + `/${lang}`;
      const fallback = (p: string): TranslatedData => this.config.testMode
        ? { translation: `[Test translation for ${p}]` } : { translation: p };
      const generation = this.cacheGeneration;
      const request = this.http.post<unknown>(url, { phrases }).pipe(
        map((response) => {
          const body = response && typeof response === 'object' && !Array.isArray(response) && Object.hasOwn(response, 'translations')
            ? (response as Record<string, unknown>)['translations'] : undefined;
          const translations = body && typeof body === 'object' && !Array.isArray(body)
            ? body as Record<string, unknown> : undefined;
          return phrases.map((p) => {
            const value = translations && Object.hasOwn(translations, p) ? translationData(translations[p]) : undefined;
            return { phrase: p, data: value ?? fallback(p), cache: value !== undefined };
          });
        }),
        catchError(() => of(phrases.map((p) => ({
          phrase: p,
          data: fallback(p),
          cache: this.config.cacheFailureFallback ?? true
        })))),
        take(1),
        finalize(() => phrases.forEach((p) => inFlight.delete(p)))
      ).subscribe((translations) => {
        const toAdd: Translation[] = [];
        translations.forEach(({ phrase: p, data, cache }) => {
          if (generation !== this.cacheGeneration) return;
          if (cache) delete this.retryAfter[p];
          else this.retryAfter[p] = Date.now() + 30000;
          const now = DateTime.now();
          const expiry = now.plus(this.config.validity);
          if (cache && expiry.isValid && expiry > now) toAdd.push(Translation.create(p, lang, data, expiry.toISO()!));
          Object.keys(this.phrases)
            .filter((phraseKey) => this.language === lang && this.normalisePhraseSpacing(phraseKey) === p)
            .forEach((phraseKey) => {
              if (!this.lifetime.closed && this.language === lang) this.phrases[phraseKey]?.next(data);
            });
        });
        if (!this.lifetime.closed && generation === this.cacheGeneration && toAdd.length) {
          void Promise.resolve(db.translations.bulkAdd(toAdd)).catch((): void => {
            if (!this.lifetime.closed) console.warn('Translation cache write failed');
          });
        }
      });
      this.requestSubscriptions.add(request);
    });
    this.lifetime.add(this.requestTimerSubscription);
  }

  private persistLanguage(): void {
    document.cookie = `${this.languageKey}=${this.currentLanguage}; SameSite=Strict;`;
  }

  private getPersistedLanguage(): RpxLanguage | undefined {
    const prefix = this.languageKey + '=';
    const value = document.cookie.split(';')
      .map(cookie => cookie.trimStart())
      .find(cookie => cookie.startsWith(prefix))
      ?.slice(prefix.length).trim();
    return value === 'en' || value === 'cy' ? value : undefined;
  }
}
