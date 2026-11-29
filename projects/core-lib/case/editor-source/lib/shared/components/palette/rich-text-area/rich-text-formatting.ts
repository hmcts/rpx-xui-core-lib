const CSS_LENGTH_UNITS = ['rem', 'px', 'pt', 'in', 'cm', 'mm', 'em'];
const BLOCK_NODE_NAMES = new Set([
  'address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul'
]);

export function normaliseAlign(value: string): string {
  if (!value || !/^(center|right|justify)$/i.test(value)) {
    return null;
  }

  return value.toLowerCase();
}

export function orderedListTypeFromStyle(style: string): string | null {
  const listStyle = (cssStyleValue(style, 'list-style-type') || '').toLowerCase();
  const wordListStyle = (cssStyleValue(style, 'mso-level-number-format') || '').toLowerCase();

  if (listStyle === 'lower-alpha' || listStyle === 'lower-latin' || wordListStyle === 'alpha-lower') {
    return 'a';
  }
  if (listStyle === 'lower-roman' || wordListStyle === 'roman-lower') {
    return 'i';
  }
  return null;
}

export function hasBoldStyle(style: string): boolean {
  const fontWeightMatch = /(?:mso-bidi-)?font-weight\s*:\s*([^;]+)/i.exec(style);
  if (!fontWeightMatch) {
    return /(?:^|;)\s*font\s*:[^;]*\bbold\b/i.test(style);
  }

  const fontWeight = fontWeightMatch[1].trim().toLowerCase();
  return fontWeight === 'bold' || fontWeight === 'bolder' || Number(fontWeight) >= 600;
}

export function wrapBoldInlineContents(documentElement: Document, element: HTMLElement): void {
  const walker = documentElement.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const textNodes: Node[] = [];
  let textNode = walker.nextNode();

  while (textNode) {
    textNodes.push(textNode);
    textNode = walker.nextNode();
  }

  textNodes.forEach((node) => {
    if (!node.parentNode || hasFormattingBoundary(node, element)) {
      return;
    }

    const wrapper = documentElement.createElement('strong');
    node.parentNode.insertBefore(wrapper, node);
    wrapper.appendChild(node);
  });
}

function hasFormattingBoundary(node: Node, root: HTMLElement): boolean {
  let parent = node.parentElement;

  while (parent && parent !== root) {
    if (hasNormalFontWeight(parent) || isBlockNode(parent) || /^(b|strong)$/i.test(parent.tagName)) {
      return true;
    }
    parent = parent.parentElement;
  }

  return false;
}

function hasNormalFontWeight(element: HTMLElement): boolean {
  const fontWeight = cssStyleValue(element.getAttribute('style') || '', 'font-weight');
  if (!fontWeight) {
    return false;
  }

  const normalisedWeight = fontWeight.toLowerCase();
  return normalisedWeight === 'normal' || Number(normalisedWeight) < 600;
}

function isBlockNode(node: Node): boolean {
  if (!(node instanceof HTMLElement)) {
    return false;
  }

  return BLOCK_NODE_NAMES.has(node.tagName.toLowerCase());
}

function cssStyleValue(style: string, property: string): string {
  const normalisedProperty = property.trim().toLowerCase();

  for (const declaration of style.split(';')) {
    const separatorIndex = declaration.indexOf(':');
    if (separatorIndex < 0) {
      continue;
    }

    const declarationProperty = declaration.slice(0, separatorIndex).trim().toLowerCase();
    if (declarationProperty === normalisedProperty) {
      return declaration.slice(separatorIndex + 1).trim() || null;
    }
  }

  return null;
}

export function normaliseOrderedListStyles(root: ParentNode): void {
  const orderedLists = root.querySelectorAll('ol');

  orderedLists.forEach((list: HTMLOListElement) => {
    const listType = orderedListTypeFromStyle(list.getAttribute('style') || '');
    if (listType) {
      list.setAttribute('type', listType);
    }
  });
}

export function normaliseSupportedInlineFormatting(root: ParentNode): void {
  const elements = root.querySelectorAll('*');

  elements.forEach((element) => {
    const htmlElement = element as HTMLElement;
    const documentElement = htmlElement.ownerDocument;
    const style = htmlElement.getAttribute('style') || '';
    if (!style || isWordLayoutContainer(htmlElement)) {
      return;
    }

    // Heading elements provide their own bold presentation. Do not turn that
    // semantic heading weight into an independently selected Bold mark.
    const isHeading = /^h[1-3]$/i.test(htmlElement.tagName);
    if (hasBoldStyle(style) && !isHeading) {
      wrapBoldInlineContents(documentElement, htmlElement);
    }
    if (hasItalicStyle(style)) {
      wrapInlineContents(documentElement, htmlElement, 'em');
    }
    if (hasUnderlineStyle(style)) {
      wrapInlineContents(documentElement, htmlElement, 'u');
    }
  });
}

function isWordLayoutContainer(element: HTMLElement): boolean {
  return /^(col|colgroup|table|tbody|td|tfoot|th|thead|tr)$/i.test(element.tagName);
}

function hasItalicStyle(style: string): boolean {
  return /(?:mso-bidi-)?font-style\s*:\s*italic/i.test(style);
}

function hasUnderlineStyle(style: string): boolean {
  return /text-decoration(?:-line)?[^;]*underline/i.test(style);
}

function wrapInlineContents(documentElement: Document, element: HTMLElement, tagName: string): void {
  let wrapper: HTMLElement = null;
  let childNode = element.firstChild;

  while (childNode) {
    const nextChildNode = childNode.nextSibling;

    if (isBlockNode(childNode)) {
      wrapper = null;
    } else if (childNode.nodeType === Node.TEXT_NODE || childNode instanceof HTMLElement) {
      if (!wrapper) {
        wrapper = documentElement.createElement(tagName);
        (childNode as ChildNode).before(wrapper);
      }
      wrapper.appendChild(childNode);
    }

    childNode = nextChildNode;
  }
}

export function normaliseBlockFormatting(root: ParentNode, wordIndent?: (element: HTMLElement) => string): void {
  const blockElements = Array.prototype.slice.call(root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, blockquote'));

  blockElements.forEach((element: HTMLElement, index: number) => {
    const documentElement = element.ownerDocument;
    const style = element.getAttribute('style') || '';
    const existingIndent = normaliseDataIndent(element.dataset.indent);
    const styleIndent = indentLevelFromStyle(style);
    const tabIndent = wordIndent?.(element);
    const indent = maximumIndent(existingIndent, styleIndent, tabIndent);
    const align = normaliseAlign(element.getAttribute('align')) || normaliseAlign(cssStyleValue(style, 'text-align'));

    if (/text-transform\s*:\s*uppercase/i.test(style)) {
      transformTextNodes(element, (value) => value.toUpperCase());
    }
    if (hasVisibleBottomBorder(style)) {
      const hasText = !!(element.textContent || '').replace(/[\u200b-\u200d\ufeff\u00a0]/g, ' ').trim();
      const heading = hasText ? element : previousTextBlock(blockElements, index);
      if (heading) {
        wrapInlineContents(documentElement, heading, 'strong');
      }
      const horizontalRule = documentElement.createElement('hr');
      element.parentNode.insertBefore(horizontalRule, hasText ? element.nextSibling : element);
      if (!hasText) {
        element.remove();
        return;
      }
    }
    if (indent) {
      element.dataset.indent = indent;
      removeLeadingIndentWhitespace(element);
    }
    if (align) {
      element.setAttribute('align', align);
    }
  });
}

function previousTextBlock(blockElements: HTMLElement[], index: number): HTMLElement {
  for (let blockIndex = index - 1; blockIndex >= 0; blockIndex--) {
    const block = blockElements[blockIndex];
    if (block.parentNode && (block.textContent || '').replace(/[\u200b-\u200d\ufeff\u00a0]/g, ' ').trim()) {
      return block;
    }
  }
  return null;
}

function hasVisibleBottomBorder(style: string): boolean {
  const border = cssStyleValue(style, 'border-bottom') || cssStyleValue(style, 'mso-border-bottom-alt');
  return !!border && !/^(?:none|0(?:px|pt)?)(?:\s|$)/i.test(border) && !/transparent/i.test(border);
}

function indentLevelFromStyle(style: string): string {
  if (!style) {
    return null;
  }

  const indentLength = Math.max(
    cssLengthToPixels(cssStyleLength(style, 'margin-left')),
    cssLengthToPixels(cssStyleLength(style, 'margin-inline-start')),
    cssLengthToPixels(cssStyleLength(style, 'mso-para-margin-left')),
    cssLengthToPixels(cssStyleLength(style, 'mso-margin-left-alt')),
    cssLengthToPixels(cssMarginLeftLength(style)),
    cssLengthToPixels(cssStyleLength(style, 'text-indent'))
  );

  if (indentLength < 20) {
    return null;
  }

  return `${Math.min(6, Math.max(1, Math.round(indentLength / 40)))}`;
}

export function cssStyleLength(style: string, property: string): string {
  const value = cssStyleValue(style, property);
  return parseCssLength(value) ? value : null;
}

export function cssMarginLeftLength(style: string): string {
  const margin = /(?:^|;)\s*margin\s*:\s*([^;]+)/i.exec(style);
  if (!margin) {
    return null;
  }

  const marginValues = margin[1].trim().split(/\s+/);
  return marginValues[3] || marginValues[1] || marginValues[0] || null;
}

export function cssLengthToPixels(value: string): number {
  if (!value) {
    return 0;
  }

  const parsedLength = parseCssLength(value);
  if (!parsedLength) {
    return 0;
  }

  const { amount, unit } = parsedLength;
  if (amount <= 0) {
    return 0;
  }

  switch (unit) {
    case 'pt':
      return amount * (96 / 72);
    case 'in':
      return amount * 96;
    case 'cm':
      return amount * (96 / 2.54);
    case 'mm':
      return amount * (96 / 25.4);
    case 'em':
    case 'rem':
      return amount * 16;
    case 'px':
    default:
      return amount;
  }
}

function parseCssLength(value: string): { amount: number; unit: string } {
  if (!value) {
    return null;
  }

  const normalisedValue = value.trim().toLowerCase();
  const unit = CSS_LENGTH_UNITS.find((candidate) => normalisedValue.endsWith(candidate)) || 'px';
  const numericValue = unit === 'px' && !normalisedValue.endsWith('px')
    ? normalisedValue
    : normalisedValue.slice(0, -unit.length).trim();

  if (!isCssDecimal(numericValue)) {
    return null;
  }

  return { amount: Number(numericValue), unit };
}

function isCssDecimal(value: string): boolean {
  let digitCount = 0;
  let decimalPointSeen = false;

  for (let index = value.startsWith('-') ? 1 : 0; index < value.length; index++) {
    const character = value[index];
    if (character === '.') {
      if (decimalPointSeen || index === value.length - 1) {
        return false;
      }
      decimalPointSeen = true;
    } else if (character >= '0' && character <= '9') {
      digitCount++;
    } else {
      return false;
    }
  }

  return digitCount > 0;
}

function maximumIndent(...indentValues: string[]): string {
  const indents = indentValues
    .map((indent) => Number(normaliseDataIndent(indent)))
    .filter((indent) => indent > 0);

  return indents.length ? `${Math.max.apply(null, indents)}` : null;
}

export function normaliseDataIndent(value: string): string {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }

  const indentValue = Number(value);
  if (indentValue <= 0) {
    return null;
  }

  const indent = Math.min(6, indentValue);
  return `${indent}`;
}

export function removeLeadingIndentWhitespace(element: HTMLElement): void {
  while (element.firstChild && isLeadingIndentNode(element.firstChild)) {
    (element.firstChild as ChildNode).remove();
  }

  const textNode = firstTextNode(element);
  if (textNode?.textContent) {
    textNode.textContent = textNode.textContent.replace(/^[\s\u00a0]+/, '');
  }
}

function isLeadingIndentNode(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    return /^[\s\u00a0]*$/.test(node.textContent || '');
  }
  if (!(node instanceof HTMLElement)) {
    return false;
  }

  const style = node.getAttribute('style') || '';
  return /mso-tab-count/i.test(style) && !((node.textContent || '').replace(/[\t\u00a0 ]/g, '').trim());
}

export function firstTextNode(node: Node): Text {
  if (node.nodeType === Node.TEXT_NODE) {
    return node as Text;
  }

  for (const childNode of Array.from(node.childNodes)) {
    const textNode = firstTextNode(childNode);
    if (textNode) {
      return textNode;
    }
  }

  return null;
}

export function transformTextNodes(element: HTMLElement, transform: (value: string) => string): void {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode();
  while (textNode) {
    textNode.textContent = transform(textNode.textContent || '');
    textNode = walker.nextNode();
  }
}
