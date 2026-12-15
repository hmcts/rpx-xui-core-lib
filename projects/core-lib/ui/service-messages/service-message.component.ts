import { DOCUMENT } from '@angular/common';
import { Component, EventEmitter, Inject, Input, Output, SecurityContext } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ServiceMessages } from './service-message.model';

const TEXT_NODE_TYPE = 3;
const ELEMENT_NODE_TYPE = 1;

@Component({
    selector: 'xuilib-service-message',
    templateUrl: './service-message.component.html',
    styleUrls: ['./service-message.component.scss'],
    standalone: false
})
export class ServiceMessageComponent {
  private readonly allowedAttributes = ['aria-label', 'class', 'href', 'rel', 'target', 'title'];
  private readonly allowedTags = [
    'a', 'b', 'br', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'li', 'ol', 'p', 'span', 'strong', 'u', 'ul'
  ];

  @Input() public message_en: string;
  @Input() public message_cy?: string;
  @Input() public key: ServiceMessages;
  @Output() public hideMessage = new EventEmitter<ServiceMessages>();
  constructor(
    private sanitizer: DomSanitizer,
    @Inject(DOCUMENT) private document: Document
  ) { }

  public onHideMessageEvent(key: ServiceMessages) {
    this.hideMessage.emit(key);
  }

  // ensure no dangerous HTML is rendered in the service message banner
  public sanitizeHtml(content: string | null | undefined): string {
    const sanitized = this.sanitizer.sanitize(SecurityContext.HTML, content ?? '') ?? '';
    const parsed = this.document.createElement('div');
    parsed.innerHTML = sanitized;
    const output = this.document.createElement('div');

    Array.from(parsed.childNodes).forEach(node => output.appendChild(this.createSafeNode(node)));

    return output.innerHTML;
  }

  private createSafeNode(node: Node): Node {
    if (node.nodeType === TEXT_NODE_TYPE) {
      return this.document.createTextNode(node.textContent ?? '');
    }

    if (node.nodeType !== ELEMENT_NODE_TYPE) {
      return this.document.createTextNode('');
    }

    const sourceElement = node as HTMLElement;
    const tagName = sourceElement.tagName.toLowerCase();
    if (!this.allowedTags.includes(tagName)) {
      const fragment = this.document.createDocumentFragment();
      Array.from(sourceElement.childNodes).forEach(child => fragment.appendChild(this.createSafeNode(child)));
      return fragment;
    }

    const safeElement = this.document.createElement(tagName);
    Array.from(sourceElement.attributes).forEach(attribute => {
      const attributeName = attribute.name.toLowerCase();
      if (!this.allowedAttributes.includes(attributeName)) {
        return;
      }

      if (attributeName === 'href' && /^unsafe:/i.test(attribute.value)) {
        return;
      }

      safeElement.setAttribute(attribute.name, attribute.value);
    });

    if (tagName === 'a' && safeElement.getAttribute('target')?.toLowerCase() === '_blank') {
      safeElement.setAttribute('rel', 'noopener noreferrer');
    }

    Array.from(sourceElement.childNodes).forEach(child => safeElement.appendChild(this.createSafeNode(child)));
    return safeElement;
  }
}
