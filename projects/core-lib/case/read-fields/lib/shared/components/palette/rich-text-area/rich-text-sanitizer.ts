import { normaliseBlockFormatting, normaliseOrderedListStyles, normaliseSupportedInlineFormatting } from './rich-text-formatting';

const HTML_DOCUMENT_START = /^(?:[\t\n\f\r ]|<!--(?:(?!-->)[\s\S])*-->)*(?:<!doctype[\t\n\f\r ]+html(?=[\t\n\f\r >])|<(?:html|head)(?=[\t\n\f\r />]))/i;
const LEADING_DOCUMENT_METADATA = new Set(['base', 'link', 'meta', 'style']);
const HTML_WHITESPACE = /^[\t\n\f\r ]*$/;

const SUPPORTED_RICH_TEXT_TAGS = new Set([
  'b',
  'blockquote',
  'br',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'li',
  'ol',
  'p',
  'strong',
  'u',
  'ul'
]);

const UNSAFE_RICH_TEXT_TAGS = new Set([
  'applet',
  'audio',
  'base',
  'button',
  'canvas',
  'embed',
  'form',
  'frame',
  'frameset',
  'iframe',
  'img',
  'input',
  'link',
  'math',
  'meta',
  'noscript',
  'object',
  'option',
  'portal',
  'script',
  'select',
  'source',
  'style',
  'svg',
  'template',
  'textarea',
  'track',
  'video'
]);

// These visible text forms are unambiguously executable or active markup. Other
// angle-bracket phrases are common in legal drafting (for example, <form N244>
// and <date on which the order was made>) and must remain usable as plain text.
const UNSAFE_RICH_TEXT_TEXT_TAGS = new Set([
  'a', 'applet', 'embed', 'frame', 'frameset', 'iframe', 'math', 'noscript',
  'object', 'portal', 'script', 'svg', 'template'
]);

const UNSAFE_RICH_TEXT_URL_ATTRIBUTES = new Set([
  'action',
  'cite',
  'data',
  'formaction',
  'href',
  'poster',
  'src',
  'xlink:href'
]);

const UNSAFE_RICH_TEXT_URL_PATTERN = /^(?:data|javascript|vbscript):/i;

export function containsUnsafeRichTextMarkup(value: string): boolean {
  const inspectableValue = normaliseObfuscatedRichTextMarkup(value || '');
  if (containsObfuscatedUnsafeRichTextTag(inspectableValue)) {
    return true;
  }

  const documentElement = new DOMParser().parseFromString(inspectableValue, 'text/html');
  const elements = Array.prototype.slice.call(documentElement.querySelectorAll('*')) as HTMLElement[];

  return elements.some((element) => {
    if (UNSAFE_RICH_TEXT_TAGS.has(element.tagName.toLowerCase())) {
      return true;
    }

    return Array.prototype.slice.call(element.attributes).some((attribute: Attr) => {
      const attributeName = attribute.name.toLowerCase();
      if (attributeName.startsWith('on') || attributeName === 'srcdoc' || attributeName === 'style') {
        return true;
      }

      if (!UNSAFE_RICH_TEXT_URL_ATTRIBUTES.has(attributeName)) {
        return false;
      }

      const compactValue = attribute.value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
      return UNSAFE_RICH_TEXT_URL_PATTERN.test(compactValue);
    });
  });
}

export function containsUnsafeRichTextText(value: string): boolean {
  const inspectableValue = normaliseObfuscatedRichTextMarkup(value || '');
  if (containsObfuscatedUnsafeRichTextTag(inspectableValue, true)) {
    return true;
  }

  const documentElement = new DOMParser().parseFromString(inspectableValue, 'text/html');
  const elements = Array.prototype.slice.call(documentElement.querySelectorAll('*')) as HTMLElement[];

  return elements.some((element) => {
    if (UNSAFE_RICH_TEXT_TEXT_TAGS.has(element.tagName.toLowerCase())) {
      return true;
    }

    return Array.prototype.slice.call(element.attributes).some((attribute: Attr) => {
      const attributeName = attribute.name.toLowerCase();
      const attributeValue = attribute.value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
      if (attributeName.startsWith('on') && attributeValue) {
        return true;
      }
      if (attributeName === 'srcdoc' && attributeValue) {
        return true;
      }
      if (attributeName === 'style' && attributeValue) {
        return true;
      }
      return UNSAFE_RICH_TEXT_URL_ATTRIBUTES.has(attributeName) && UNSAFE_RICH_TEXT_URL_PATTERN.test(attributeValue);
    });
  });
}

function normaliseObfuscatedRichTextMarkup(value: string): string {
  let normalisedValue = '';

  for (let index = 0; index < value.length; index++) {
    normalisedValue += value[index];
    if (value[index] !== '<') {
      continue;
    }

    while (index + 1 < value.length && isRichTextControlOrWhitespace(value.charCodeAt(index + 1))) {
      index++;
    }
    if (value[index + 1] === '/') {
      normalisedValue += '/';
      index++;
      while (index + 1 < value.length && isRichTextControlOrWhitespace(value.charCodeAt(index + 1))) {
        index++;
      }
    }
  }

  return normalisedValue;
}

function containsObfuscatedUnsafeRichTextTag(value: string, allowSafePlaceholders = false): boolean {
  for (let index = 0; index < value.length; index++) {
    if (value[index] !== '<') {
      continue;
    }

    let cursor = index + 1;
    while (cursor < value.length && isRichTextControlOrWhitespace(value.charCodeAt(cursor))) {
      cursor++;
    }
    if (value[cursor] === '/') {
      cursor++;
      while (cursor < value.length && isRichTextControlOrWhitespace(value.charCodeAt(cursor))) {
        cursor++;
      }
    }

    let tagName = '';
    while (cursor < value.length) {
      const character = value[cursor];
      if (isRichTextControlOrWhitespace(value.charCodeAt(cursor))) {
        if (isRejectedRichTextTextTag(tagName, allowSafePlaceholders)) {
          return true;
        }
        cursor++;
        continue;
      }
      if (character === '>' || character === '/') {
        if (isRejectedRichTextTextTag(tagName, allowSafePlaceholders)) {
          return true;
        }
        break;
      }
      if (!/[a-z0-9:-]/i.test(character)) {
        break;
      }

      tagName += character.toLowerCase();
      cursor++;
    }
  }

  return false;
}

function isRejectedRichTextTextTag(tagName: string, allowSafePlaceholders = false): boolean {
  return allowSafePlaceholders
    ? UNSAFE_RICH_TEXT_TEXT_TAGS.has(tagName)
    : tagName === 'a' || UNSAFE_RICH_TEXT_TAGS.has(tagName);
}

function isRichTextControlOrWhitespace(characterCode: number): boolean {
  return characterCode <= 0x20 ||
    (characterCode >= 0x7f && characterCode <= 0xa0) ||
    characterCode === 0x1680 ||
    (characterCode >= 0x2000 && characterCode <= 0x200a) ||
    characterCode === 0x2028 ||
    characterCode === 0x2029 ||
    characterCode === 0x202f ||
    characterCode === 0x205f ||
    characterCode === 0x3000 ||
    characterCode === 0xfeff;
}

export function removeUnsafeRichTextElements(documentElement: Document): void {
  removeUnsafeRichTextElementsFrom(documentElement.body);
}

function removeUnsafeRichTextElementsFrom(root: ParentNode): void {
  const elements = Array.prototype.slice.call(root.querySelectorAll('*')) as HTMLElement[];

  elements.forEach((element) => {
    if (UNSAFE_RICH_TEXT_TAGS.has(element.tagName.toLowerCase())) {
      element.remove();
    }
  });
}

export function sanitiseRichTextDocument(documentElement: Document): string {
  sanitiseRichTextRoot(documentElement.body);
  return documentElement.body.innerHTML;
}

function startsWithDocumentTitle(fragment: DocumentFragment): boolean {
  for (const node of Array.from(fragment.childNodes)) {
    if (node.nodeType === Node.COMMENT_NODE) {
      continue;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (HTML_WHITESPACE.test(node === fragment.firstChild ? text.replace(/^\uFEFF/, '') : text)) {
        continue;
      }
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return false;
    }
    const tagName = (node as Element).localName;
    if (tagName === 'title') {
      return true;
    }
    if (!LEADING_DOCUMENT_METADATA.has(tagName)) {
      return false;
    }
  }
  return false;
}

export function sanitiseRichTextValue(value: string): string {
  const raw = String(value || '');
  const source = raw.replace(/^\uFEFF/, '');
  const template = document.createElement('template');
  const explicitDocument = HTML_DOCUMENT_START.test(source);
  if (!explicitDocument) {
    template.innerHTML = raw;
  }
  if (explicitDocument || startsWithDocumentTitle(template.content)) {
    // The html context separates head and body. Parsing stays inside the template's inert owner document.
    const documentRoot = template.content.ownerDocument.createElement('html');
    documentRoot.innerHTML = source;
    const body = documentRoot.querySelector('body');
    template.content.replaceChildren();
    while (body?.firstChild) {
      template.content.appendChild(body.firstChild);
    }
  }
  sanitiseRichTextRoot(template.content, true);
  return template.innerHTML;
}

function sanitiseRichTextRoot(root: ParentNode, preserveInlineStyles = false): void {
  removeUnsafeRichTextElementsFrom(root);

  if (preserveInlineStyles) {
    // Convert supported formats while the template is inert, then strip raw attributes.
    normaliseOrderedListStyles(root);
    normaliseSupportedInlineFormatting(root);
    normaliseBlockFormatting(root);
  }

  const elements = Array.prototype.slice.call(root.querySelectorAll('*')) as HTMLElement[];
  elements.forEach((element) => {
    if (!element.parentNode) {
      return;
    }

    const tagName = element.tagName.toLowerCase();
    if (!SUPPORTED_RICH_TEXT_TAGS.has(tagName)) {
      while (element.firstChild) {
        element.parentNode.insertBefore(element.firstChild, element);
      }
      element.remove();
      return;
    }

    const dataIndent = /^[1-6]$/.test(element.dataset.indent || '') ? element.dataset.indent : null;
    const align = /^(left|center|right|justify)$/.test(element.getAttribute('align') || '')
      ? element.getAttribute('align')
      : null;
    const listStart = tagName === 'ol' && /^\d{1,6}$/.test(element.getAttribute('start') || '')
      ? element.getAttribute('start')
      : null;
    const listType = tagName === 'ol' && /^[ai]$/.test(element.getAttribute('type') || '')
      ? element.getAttribute('type')
      : null;

    while (element.attributes.length > 0) {
      element.removeAttribute(element.attributes[0].name);
    }

    if (dataIndent) {
      element.dataset.indent = dataIndent;
    }
    if (align) {
      element.setAttribute('align', align);
    }
    if (listStart) {
      element.setAttribute('start', listStart);
    }
    if (listType) {
      element.setAttribute('type', listType);
    }
  });
}

export function sanitiseRichTextHtml(value: string): string {
  const documentElement = new DOMParser().parseFromString(value || '', 'text/html');
  return sanitiseRichTextDocument(documentElement);
}
