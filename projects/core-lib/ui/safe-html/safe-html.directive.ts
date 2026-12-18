import { DOCUMENT } from '@angular/common';
import { Directive, ElementRef, Inject, Input, OnChanges, Renderer2 } from '@angular/core';
import DOMPurify from 'dompurify';

const ALLOWED_ATTRIBUTES = ['aria-label', 'class', 'href', 'rel', 'target', 'title'];
const ALLOWED_TAGS = [
  'a', 'b', 'br', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'li', 'ol', 'p', 'span', 'strong', 'u', 'ul'
];
const TEXT_NODE_TYPE = 3;
const ELEMENT_NODE_TYPE = 1;

@Directive({ selector: '[xuilibSafeHtml]', standalone: false })
export class SafeHtmlDirective implements OnChanges {
  @Input() public xuilibSafeHtml: string | null | undefined;

  constructor(
    private readonly elementRef: ElementRef<HTMLElement>,
    private readonly renderer: Renderer2,
    @Inject(DOCUMENT) private readonly document: Document
  ) {}

  public ngOnChanges(): void {
    this.clearContent();
    if (!this.xuilibSafeHtml || !DOMPurify.isSupported) {
      return;
    }

    const Parser = this.document.defaultView?.DOMParser;
    if (!Parser) {
      return;
    }

    const sanitizedContent = DOMPurify.sanitize(this.xuilibSafeHtml, {
      ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
      ALLOWED_TAGS
    });
    const parsedDocument = new Parser().parseFromString(sanitizedContent, 'text/html');
    Array.from(parsedDocument.body.childNodes).forEach(node => {
      this.renderer.appendChild(this.elementRef.nativeElement, this.createSafeNode(node));
    });
  }

  private clearContent(): void {
    const element = this.elementRef.nativeElement;
    while (element.firstChild) {
      this.renderer.removeChild(element, element.firstChild);
    }
  }

  private createSafeNode(node: Node): Node {
    if (node.nodeType === TEXT_NODE_TYPE) {
      return this.renderer.createText(node.textContent ?? '');
    }
    if (node.nodeType !== ELEMENT_NODE_TYPE) {
      return this.renderer.createText('');
    }

    const sourceElement = node as HTMLElement;
    const tagName = sourceElement.tagName.toLowerCase();
    if (!ALLOWED_TAGS.includes(tagName)) {
      const fragment = this.document.createDocumentFragment();
      Array.from(sourceElement.childNodes).forEach(child => {
        fragment.appendChild(this.createSafeNode(child));
      });
      return fragment;
    }

    const safeElement = this.renderer.createElement(tagName) as HTMLElement;
    Array.from(sourceElement.attributes).forEach(attribute => {
      if (ALLOWED_ATTRIBUTES.includes(attribute.name.toLowerCase())) {
        this.renderer.setAttribute(safeElement, attribute.name, attribute.value);
      }
    });
    if (tagName === 'a' && safeElement.getAttribute('target')?.toLowerCase() === '_blank') {
      this.renderer.setAttribute(safeElement, 'rel', 'noopener noreferrer');
    }

    Array.from(sourceElement.childNodes).forEach(child => {
      this.renderer.appendChild(safeElement, this.createSafeNode(child));
    });
    return safeElement;
  }
}
