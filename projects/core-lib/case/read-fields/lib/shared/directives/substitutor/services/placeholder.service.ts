import { Injectable } from '@angular/core';

import { FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FormValueService } from '../../../services/form/form-value.service';
// This class implements ccd Field Interpolation

// The PCS event-start builder emits this one same-origin document-link fragment. Keep
// every other interpolated form value on the normal Markdown-escaping path.
const EXISTING_APPLICATION_DOCUMENT_LINKS = 'lrDocUpload_ExistingApplicationDocumentLinks';
const DOCUMENT_LINK_PATH = /^\/documents\/[a-zA-Z0-9-]{1,64}\/binary$/;
const DOCUMENT_LINK_ATTRIBUTES = new Set(['href', 'target', 'rel', 'class']);
const DOCUMENT_LINK_WRAPPER_ATTRIBUTES = new Set(['class']);

function meaningfulChildren(parent: ParentNode): Node[] | null {
    const children: Node[] = [];
    for (const child of Array.from(parent.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE && !child.textContent?.trim()) {
            continue;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) {
            return null;
        }
        children.push(child);
    }
    return children;
}

function hasOnlyAttributes(element: Element, allowed: Set<string>): boolean {
    return Array.from(element.attributes).every(attribute => allowed.has(attribute.name.toLowerCase()));
}

function serializeSafeApplicationDocumentAnchor(node: Node): string | null {
    if (!(node instanceof Element) || node.tagName !== 'A' || !hasOnlyAttributes(node, DOCUMENT_LINK_ATTRIBUTES)) {
        return null;
    }

    const href = node.getAttribute('href') || '';
    const target = node.getAttribute('target');
    const rel = node.getAttribute('rel');
    const className = node.getAttribute('class');
    const text = node.textContent || '';

    const isSafe = DOCUMENT_LINK_PATH.test(href)
        && target === '_blank'
        && (rel === null || rel === 'noopener noreferrer')
        && (className === null || className === 'govuk-link')
        && text.trim().length > 0
        && text.length <= 512
        && !text.includes('${')
        && Array.from(node.childNodes).every(child => child.nodeType === Node.TEXT_NODE);

    if (!isSafe) {
        return null;
    }

    // Entity-encode punctuation before Marked sees this raw HTML so data-derived
    // labels cannot become Markdown links, images, emphasis or block syntax.
    const markdownSafeText = Array.from(text, character => /[a-zA-Z0-9 ]/.test(character)
        ? character
        : `&#${character.codePointAt(0)};`).join('');
    return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="govuk-link">${markdownSafeText}</a>`;
}

function safeApplicationDocumentLinkFragment(value: string): string | null {
    const fragment = value.trim();
    if (fragment.length > 50_000 || !/^<(?:a|div)(?:\s|>)/i.test(fragment) || typeof DOMParser === 'undefined') {
        return null;
    }

    let documentElement: Document;
    try {
        documentElement = new DOMParser().parseFromString(fragment, 'text/html');
    } catch {
        return null;
    }

    const rootNodes = meaningfulChildren(documentElement.body);
    if (!rootNodes || rootNodes.length !== 1) {
        return null;
    }

    const root = rootNodes[0];
    if (root instanceof Element && root.tagName === 'A') {
        return serializeSafeApplicationDocumentAnchor(root);
    }
    if (!(root instanceof Element) || root.tagName !== 'DIV'
        || !hasOnlyAttributes(root, DOCUMENT_LINK_WRAPPER_ATTRIBUTES)
        || root.getAttribute('class') !== 'govuk-inset-text') {
        return null;
    }

    const listNodes = meaningfulChildren(root);
    if (!listNodes || listNodes.length !== 1
        || !(listNodes[0] instanceof Element)
        || listNodes[0].tagName !== 'UL'
        || !hasOnlyAttributes(listNodes[0], DOCUMENT_LINK_WRAPPER_ATTRIBUTES)
        || listNodes[0].getAttribute('class') !== 'govuk-list') {
        return null;
    }

    const listItems = meaningfulChildren(listNodes[0] as Element);
    if (!listItems || listItems.length === 0 || listItems.length > 100) {
        return null;
    }

    const anchors = listItems.map(item => {
        if (!(item instanceof Element) || item.tagName !== 'LI'
            || !hasOnlyAttributes(item, DOCUMENT_LINK_WRAPPER_ATTRIBUTES)
            || item.getAttribute('class') !== 'govuk-!-margin-bottom-1') {
            return null;
        }
        const children = meaningfulChildren(item);
        return children?.length === 1 ? serializeSafeApplicationDocumentAnchor(children[0]) : null;
    });
    if (anchors.some(anchor => anchor === null)) {
        return null;
    }

    const serializedItems = anchors.map(anchor => `<li class="govuk-!-margin-bottom-1">${anchor}</li>`).join('');
    return `<div class="govuk-inset-text"><ul class="govuk-list">${serializedItems}</ul></div>`;
}

// @dynamic
@Injectable()
export class PlaceholderService {

    public resolvePlaceholders(pageFormFields: object, stringToResolve: string, escapeMarkdownValues = false): string {
        const ps = new PlaceholderService.PlaceholderSubstitutor({pageFormFields, stringToResolve, escapeMarkdownValues});
        return ps.resolvePlaceholders();
    }

}

// Preserve the Toolkit class/namespace merge used by callers.
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace PlaceholderService {
    export class PlaceholderSubstitutor {
        private static readonly MAX_WORK_UNITS = 64_000_000;
        private static readonly MAX_ROOT_FIELD_VISITS = 1_000_000;
        private static readonly MAX_INTERMEDIATE_TEXT_UNITS = 4_000_000;
        private static readonly MAX_RESOLUTION_PASSES = 10_000;

        private static readonly PLACEHOLDER_CONTENT_PATTERN = /^[a-zA-Z0-9_.\]\[]+$/;
        private static readonly PLACEHOLDER_PATTERN = /\$\{[a-zA-Z0-9_.\]\[]+\}/;
        private static readonly STARTING_PLACEHOLDER = '$';
        private static readonly CLOSING_PLACEHOLDER = '}';
        private static readonly OPENING_PLACEHOLDER = '{';
        private static readonly NEW_LINE = `
___
`;

        private static readonly PLACEHOLDER_START =
            PlaceholderSubstitutor.STARTING_PLACEHOLDER + PlaceholderSubstitutor.OPENING_PLACEHOLDER;
        private static readonly PLACEHOLDER_END = PlaceholderSubstitutor.CLOSING_PLACEHOLDER;

        private stringToResolve: string;
        private scanIndex: number;
        private numberCollectionItemsAsPlaceholder: number;
        private collectionItemIndex: number;
        private fieldIdToSubstitute: string;
        private startSubstitutionIndex: number;
        private isCollecting: boolean;
        private readonly resolvedFormValues: Record<string, unknown>[] = [];
        private readonly pageFormFields: object;
        private readonly originalStringToResolve: string;
        private readonly escapeMarkdownValues: boolean;
        private workUnits = 0;
        private rootFieldVisits = 0;
        private limitReached = false;
        private pageFormFieldsClone: object | undefined;
        private hasPageFormFieldsClone = false;

        private static wrapPlaceholder(str: string): string {
            return `${this.PLACEHOLDER_START}${str}${this.PLACEHOLDER_END}`;
        }

        constructor(values: { stringToResolve: string, pageFormFields: object, escapeMarkdownValues?: boolean }) {
            this.stringToResolve = values.stringToResolve;
            this.originalStringToResolve = values.stringToResolve;
            this.pageFormFields = values.pageFormFields;
            this.escapeMarkdownValues = values.escapeMarkdownValues ?? false;
        }

        public resolvePlaceholders(): string {
            this.workUnits = 0;
            this.rootFieldVisits = 0;
            this.limitReached = false;
            this.pageFormFieldsClone = undefined;
            this.hasPageFormFieldsClone = false;

            if (typeof this.stringToResolve === 'string'
                && this.stringToResolve.length > PlaceholderSubstitutor.MAX_INTERMEDIATE_TEXT_UNITS) {
                this.limitReached = true;
            }

            let priorString: string | undefined;
            let twoPassesAgo: string | undefined;
            let resolutionPasses = 0;
            while (!this.limitReached && this.hasUnresolvedPlaceholder()) {
                if (++resolutionPasses > PlaceholderSubstitutor.MAX_RESOLUTION_PASSES) {
                    this.limitReached = true;
                    break;
                }
                const currentString = this.stringToResolve;
                this.resetPlaceholderSubstitutor();
                while (!this.limitReached && this.doesPlaceholderContainCollectionItems()) {
                    while (!this.limitReached && this.isScanningStringToResolve()) {
                        if (this.isStartPlaceholderAndNotCollecting()) {
                            this.setStartCollecting();
                        } else if (this.isCollecting) {
                            if (this.isClosingPlaceholder()) {
                                this.substitute();
                            } else if (!this.isOpeningPlaceholder()) {
                                this.appendCharacter();
                            }
                        }
                        this.scanIndex++;
                    }
                    if (!this.limitReached) {
                        this.appendOriginalStringIfCollectionItemAsPlaceholder();
                    }
                }
                if (this.stringToResolve === currentString || this.stringToResolve === twoPassesAgo) {
                    this.limitReached = true;
                    break;
                }
                twoPassesAgo = priorString;
                priorString = currentString;
            }
            if (this.limitReached) {
                this.stringToResolve = this.originalStringToResolve;
            }
            return this.stringToResolve;
        }

        private consumeWork(units: number): boolean {
            if (!Number.isSafeInteger(units) || units < 0
                || units > PlaceholderSubstitutor.MAX_WORK_UNITS - this.workUnits) {
                this.limitReached = true;
                return false;
            }
            this.workUnits += units;
            return true;
        }

        private consumeRootFieldVisits(visits: number): boolean {
            if (!Number.isSafeInteger(visits) || visits < 0
                || visits > PlaceholderSubstitutor.MAX_ROOT_FIELD_VISITS - this.rootFieldVisits) {
                this.limitReached = true;
                return false;
            }
            this.rootFieldVisits += visits;
            return true;
        }

        private canAddTextUnits(currentLength: number, addedLength: number): boolean {
            if (addedLength < 0 || addedLength > PlaceholderSubstitutor.MAX_INTERMEDIATE_TEXT_UNITS - currentLength) {
                this.limitReached = true;
                return false;
            }
            return true;
        }

        private isScanningStringToResolve(): boolean {
            if (this.scanIndex >= this.stringToResolve.length) {
                return false;
            }
            return this.consumeWork(1);
        }

        private doesPlaceholderContainCollectionItems(): boolean {
            if (!this.consumeWork(1)) {
                return false;
            }
            return this.numberCollectionItemsAsPlaceholder-- > 0;
        }

        private hasUnresolvedPlaceholder(): boolean {
            if (!this.stringToResolve || typeof this.stringToResolve !== 'string') {
                return false;
            }
            if (!this.consumeWork(this.stringToResolve.length)) {
                return false;
            }
            return !!this.stringToResolve.match(PlaceholderSubstitutor.PLACEHOLDER_PATTERN);
        }

        private isStartPlaceholderAndNotCollecting(): boolean {
            return this.isStartingPlaceholder() && !this.isCollecting;
        }

        private isOpeningPlaceholder(): boolean {
            return this.stringToResolve.charAt(this.scanIndex) === PlaceholderSubstitutor.OPENING_PLACEHOLDER;
        }

        private isClosingPlaceholder(): boolean {
            return this.stringToResolve.charAt(this.scanIndex) === PlaceholderSubstitutor.CLOSING_PLACEHOLDER;
        }

        private resetPlaceholderSubstitutor(): void {
            this.scanIndex = 0;
            this.numberCollectionItemsAsPlaceholder = 1;
            this.collectionItemIndex = 0;
            this.fieldIdToSubstitute = '';
            this.startSubstitutionIndex = -1;
            this.isCollecting = false;
            this.resolvedFormValues[this.collectionItemIndex] = {};
        }

        private substitute(): void {
            if (this.limitReached) {
                return;
            }

            if (!this.isMatchingPlaceholderPattern()) {
                if (!this.limitReached) {
                    this.substituteWithEmptyString();
                }
            } else if (!this.limitReached && this.consumeWork(this.fieldIdToSubstitute.length)) {
                if (this.isFieldIdInFormFields()) {
                    if (this.limitReached) {
                        return;
                    }
                    this.updateNumberOfCollectionItemsAsPlaceholder();
                    if (this.limitReached) {
                        return;
                    }
                    if (this.isFieldIdToSubstituteReferringItself()) {
                        this.substituteWithEmptyString();
                    } else {
                        this.substituteFromFormFields();
                    }
                } else if (!this.limitReached) {
                    this.substituteWithEmptyString();
                }
            }

            if (this.limitReached) {
                return;
            }
            this.isCollecting = false;
            this.fieldIdToSubstitute = '';
        }

        private appendOriginalStringIfCollectionItemAsPlaceholder(): void {
            if (this.collectionItemIndex < this.numberCollectionItemsAsPlaceholder - 1) {
                const addedLength = PlaceholderSubstitutor.NEW_LINE.length + this.originalStringToResolve.length;
                if (!this.consumeWork(addedLength)
                    || !this.canAddTextUnits(this.stringToResolve.length, addedLength)) {
                    return;
                }
                this.stringToResolve += PlaceholderSubstitutor.NEW_LINE + this.originalStringToResolve;
                this.collectionItemIndex += 1;
                this.resolvedFormValues[this.collectionItemIndex] = {};
            }
        }

        private setStartCollecting(): void {
            this.isCollecting = true;
            this.startSubstitutionIndex = this.scanIndex;
        }

        private appendCharacter(): void {
            this.fieldIdToSubstitute += this.stringToResolve.charAt(this.scanIndex);
        }

        private isMatchingPlaceholderPattern(): boolean {
            if (!this.consumeWork(this.fieldIdToSubstitute.length)) {
                return false;
            }
            return !!this.fieldIdToSubstitute.match(PlaceholderSubstitutor.PLACEHOLDER_CONTENT_PATTERN);
        }

        private isFieldIdInFormFields(): boolean {
            return this.getFieldValue() !== undefined;
        }

        private isFieldIdToSubstituteReferringItself(): boolean {
            const placeholder = PlaceholderSubstitutor.wrapPlaceholder(this.fieldIdToSubstitute);
            const value = this.getSubstitutionValueOrEmpty();
            return placeholder === value;
        }

        private getSubstitutionValueLengthOrZero(): number {
            return (this.pageFormFields as Record<string, unknown>)[this.fieldIdToSubstitute] ? this.getSubstitutionValueOrEmpty().toString().length : 0;
        }

        /**
         * Gets the value from `this` field, which could be any of a number of different types:
         *   string | number | object | string[] | object[] | maybe others...
         * @returns The value associated with `this` field.
         */
        private getFieldValue(): unknown {
            if (this.resolvedFormValues[this.collectionItemIndex][this.fieldIdToSubstitute]) {
                return this.resolvedFormValues[this.collectionItemIndex][this.fieldIdToSubstitute];
            } else {
                const fieldValue = FormValueService.getFieldValue(this.pageFormFields, this.fieldIdToSubstitute, this.collectionItemIndex);
                this.resolvedFormValues[this.collectionItemIndex][this.fieldIdToSubstitute] = fieldValue;
                return this.resolvedFormValues[this.collectionItemIndex][this.fieldIdToSubstitute];
            }
        }

        private getSubstitutionValueOrEmpty(): string {
            const fieldValue = this.getFieldValue();
            return fieldValue ? fieldValue as string : '';
        }

        private chargePageFormFieldsClone(): boolean {
            if (!this.pageFormFields || (typeof this.pageFormFields !== 'object' && typeof this.pageFormFields !== 'function')) {
                return true;
            }
            const form = this.pageFormFields as Record<string, unknown>;
            let enumerableFieldCount = 0;
            // Charge once for each key enumerated here and reserve one visit for the upcoming shallow clone.
            for (const fieldId in form) {
                if (Object.prototype.hasOwnProperty.call(form, fieldId)) {
                    if (!this.consumeWork(1) || !this.consumeRootFieldVisits(1)) {
                        return false;
                    }
                    enumerableFieldCount++;
                }
            }
            return this.consumeWork(enumerableFieldCount) && this.consumeRootFieldVisits(enumerableFieldCount);
        }

        private getNumberOfCollectionItemsIfAny(): number {
            const fieldIds = this.fieldIdToSubstitute.split('.');
            if (!this.hasPageFormFieldsClone) {
                if (!this.chargePageFormFieldsClone()) {
                    return 1;
                }
                this.pageFormFieldsClone = FieldsUtils.cloneObject(this.pageFormFields);
                this.hasPageFormFieldsClone = true;
            }
            let pageFormFieldsClone = this.pageFormFieldsClone as Record<string, unknown>;
            let numberCollectionItemsAsPlaceholder = 1;

            // tslint:disable-next-line
            for (let index = 0; index < fieldIds.length; index++) {
                if (Array.isArray(pageFormFieldsClone)) {
                    numberCollectionItemsAsPlaceholder = pageFormFieldsClone.length;
                    break;
                } else if (pageFormFieldsClone[fieldIds[index]] === undefined) {
                    break;
                } else {
                    const child = pageFormFieldsClone[fieldIds[index]];
                    if (typeof child !== 'object' || child === null) {
                        break;
                    }
                    pageFormFieldsClone = child as Record<string, unknown>;
                }
            }
            return numberCollectionItemsAsPlaceholder;
        }

        private isStartingPlaceholder(): boolean {
            return this.stringToResolve.charAt(this.scanIndex) === PlaceholderSubstitutor.STARTING_PLACEHOLDER;
        }

        private updateNumberOfCollectionItemsAsPlaceholder(): void {
            if (this.fieldIdToSubstitute.split('.').length > 1) {
                const newNumber = this.getNumberOfCollectionItemsIfAny();
                if (!this.limitReached) {
                    this.numberCollectionItemsAsPlaceholder = Math.max(newNumber, this.numberCollectionItemsAsPlaceholder);
                }
            }
        }

        private substituteFromFormFields(): void {
            const value = `${this.getSubstitutionValueOrEmpty()}`;
            const safeApplicationDocumentLinks = this.escapeMarkdownValues
                && this.fieldIdToSubstitute === EXISTING_APPLICATION_DOCUMENT_LINKS
                ? safeApplicationDocumentLinkFragment(value)
                : null;
            this.doSubstitution(this.escapeMarkdownValues
                ? safeApplicationDocumentLinks ?? value.replace(/[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/g, match => `\\${match}`)
                : value);
            if (!this.limitReached) {
                this.resetScanIndexAfterSubstitution();
            }
        }

        private substituteWithEmptyString(): void {
            this.doSubstitution('');
            if (!this.limitReached) {
                this.scanIndex = this.startSubstitutionIndex;
            }
        }

        private doSubstitution(value: string): void {
            if (this.limitReached) {
                return;
            }
            const replacementValue = `${value}`;
            const suffixStart = this.startSubstitutionIndex;
            const sourceLength = this.stringToResolve.length;
            const suffixLength = sourceLength - suffixStart;
            const placeholder = PlaceholderSubstitutor.wrapPlaceholder(this.fieldIdToSubstitute);

            if (!this.consumeWork(replacementValue.length)) {
                return;
            }
            if (!this.consumeWork(placeholder.length)) {
                return;
            }
            let matchIndex: number;
            if (this.stringToResolve.startsWith(placeholder, suffixStart)) {
                matchIndex = suffixStart;
            } else {
                if (!this.consumeWork(suffixLength)) {
                    return;
                }
                matchIndex = this.stringToResolve.indexOf(placeholder, suffixStart);
            }

            let replacementOutputLength = 0;
            if (matchIndex !== -1) {
                const matchOffset = matchIndex - suffixStart;
                const nativeSearchUnits = matchOffset + placeholder.length;
                if (!this.consumeWork(nativeSearchUnits)) {
                    return;
                }
                replacementOutputLength = replacementValue.length;
                if (!this.canAddTextUnits(sourceLength - placeholder.length, replacementOutputLength)) {
                    return;
                }
            }

            if (!this.consumeWork(suffixLength)
                || !this.consumeWork(suffixStart)
                || !this.consumeWork(replacementOutputLength)) {
                return;
            }

            const replacedString = this.stringToResolve.substring(suffixStart).replace(placeholder, () => replacementValue);
            this.stringToResolve = this.stringToResolve.substring(0, suffixStart).concat(replacedString);
        }

        private resetScanIndexAfterSubstitution(): void {
            this.scanIndex = this.startSubstitutionIndex + this.getSubstitutionValueLengthOrZero();
        }
    }
}
