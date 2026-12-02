import { describe, expect, it } from 'vitest';
import {
  cssLengthToPixels, cssMarginLeftLength, cssStyleLength, firstTextNode, normaliseAlign,
  normaliseBlockFormatting, normaliseDataIndent, normaliseOrderedListStyles,
  normaliseSupportedInlineFormatting, orderedListTypeFromStyle, removeLeadingIndentWhitespace,
  transformTextNodes
} from '../../projects/core-lib/case/read-fields/lib/shared/components/palette/rich-text-area/rich-text-formatting';

export const registered = true;

describe('Rich text formatting boundary contracts', () => {
  it('normalizes only supported alignments and recognises Word and CSS ordered-list styles', () => {
    expect(normaliseAlign('')).toBeNull();
    expect(normaliseAlign('left')).toBeNull();
    expect(normaliseAlign(' CENTER ')).toBeNull();
    expect(normaliseAlign('RIGHT')).toBe('right');
    expect(orderedListTypeFromStyle('list-style-type: lower-alpha')).toBe('a');
    expect(orderedListTypeFromStyle('list-style-type: lower-latin')).toBe('a');
    expect(orderedListTypeFromStyle('mso-level-number-format: alpha-lower')).toBe('a');
    expect(orderedListTypeFromStyle('list-style-type: lower-roman')).toBe('i');
    expect(orderedListTypeFromStyle('mso-level-number-format: roman-lower')).toBe('i');
    expect(orderedListTypeFromStyle('list-style-type: disc')).toBeNull();

    const root = document.createElement('div');
    root.innerHTML = '<ol style="list-style-type: lower-latin"><li>Alpha</li></ol>' +
      '<ol style="mso-level-number-format: roman-lower"><li>Roman</li></ol>' +
      '<ol style="list-style-type: decimal"><li>Number</li></ol>';
    normaliseOrderedListStyles(root);
    expect(Array.from(root.querySelectorAll('ol')).map((list) => list.getAttribute('type'))).toEqual(['a', 'i', null]);
  });

  it('converts supported inline styles while preserving explicit normal, semantic and Word-layout boundaries', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span style="font-weight:700">Bold <span style="font-weight:400">normal</span> still bold</span>' +
      '<h2 style="font-weight:bold">Heading</h2>' +
      '<div class="styled" style="font-style:italic;text-decoration:underline">before<p>Block</p>after</div>' +
      '<table style="font-style:italic"><tbody><tr><td style="font-weight:bold">Cell</td></tr></tbody></table>';

    normaliseSupportedInlineFormatting(root);

    expect(root.textContent).toBe('Bold normal still boldHeadingbeforeBlockafterCell');
    expect(root.querySelector('span')?.innerHTML).toBe('<strong>Bold </strong><span style="font-weight:400">normal</span><strong> still bold</strong>');
    expect(root.querySelector('h2')?.innerHTML).toBe('Heading');
    expect(root.querySelector('div.styled')?.innerHTML).toBe('<u><em>before</em></u><p>Block</p><u><em>after</em></u>');
    expect(root.querySelector('td')?.innerHTML).toBe('Cell');
  });

  it('formats bordered text blocks and removes empty Word border paragraphs without losing the heading', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>Section title</p><p style="mso-border-bottom-alt: solid">&#8203;</p>' +
      '<p style="border-bottom: 1px solid black">Named section</p><p style="border-bottom: 0">No rule</p>';

    normaliseBlockFormatting(root);

    expect(root.querySelectorAll('hr')).toHaveLength(2);
    expect(root.querySelector('strong')?.textContent).toBe('Section title');
    expect(Array.from(root.querySelectorAll('p')).map((paragraph) => paragraph.textContent)).toEqual(['Section title', 'Named section', 'No rule']);
    expect(root.querySelector('strong')?.parentElement).toBe(root.querySelector('p'));
  });

  it('applies the greatest valid indent, normalizes text case and falls back to supported CSS alignment', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p data-indent="3" align="left" style="margin-left: 40px; text-align: RIGHT; text-transform: uppercase">  mixed case</p>';
    const paragraph = root.querySelector('p') as HTMLElement;

    normaliseBlockFormatting(root, () => '5');

    expect(paragraph.textContent).toBe('MIXED CASE');
    expect(paragraph.dataset.indent).toBe('5');
    expect(paragraph.getAttribute('align')).toBe('right');
    expect(normaliseDataIndent('0')).toBeNull();
    expect(normaliseDataIndent('not-an-indent')).toBeNull();
    expect(normaliseDataIndent('8')).toBe('6');
  });

  it('converts supported CSS length units and rejects malformed or non-positive values', () => {
    expect(cssLengthToPixels('12')).toBe(12);
    expect(cssLengthToPixels('12px')).toBe(12);
    expect(cssLengthToPixels('72pt')).toBe(96);
    expect(cssLengthToPixels('1in')).toBe(96);
    expect(cssLengthToPixels('2.54cm')).toBeCloseTo(96);
    expect(cssLengthToPixels('25.4mm')).toBeCloseTo(96);
    expect(cssLengthToPixels('2em')).toBe(32);
    expect(cssLengthToPixels('2rem')).toBe(32);
    expect(cssLengthToPixels('0px')).toBe(0);
    expect(cssLengthToPixels('-2px')).toBe(0);
    expect(cssLengthToPixels('1..2px')).toBe(0);
    expect(cssLengthToPixels('12vh')).toBe(0);
    expect(cssLengthToPixels('')).toBe(0);
  });

  it('reads CSS declarations case-insensitively and selects the left margin from each shorthand shape', () => {
    expect(cssStyleLength('MARGIN-LEFT: 24px; text-indent: 2em', ' margin-left ')).toBe('24px');
    expect(cssStyleLength('margin-left: invalid', 'margin-left')).toBeNull();
    expect(cssStyleLength('malformed declaration', 'margin-left')).toBeNull();
    expect(cssMarginLeftLength('color:red')).toBeNull();
    expect(cssMarginLeftLength('margin: 1px')).toBe('1px');
    expect(cssMarginLeftLength('margin: 1px 2px')).toBe('2px');
    expect(cssMarginLeftLength('margin: 1px 2px 3px')).toBe('2px');
    expect(cssMarginLeftLength('margin: 1px 2px 3px 4px')).toBe('4px');
  });

  it('removes only leading Word tabs and whitespace and finds or transforms nested text nodes', () => {
    const root = document.createElement('div');
    root.innerHTML = '  <span style="mso-tab-count:1">&#9;&nbsp;</span> &nbsp;first <strong>inner</strong>';
    const first = firstTextNode(root);
    expect(first?.textContent).toBe('  ');

    removeLeadingIndentWhitespace(root);
    expect(root.textContent).toBe('first inner');
    expect(firstTextNode(root)?.textContent).toBe('first ');

    transformTextNodes(root, (value) => value.toUpperCase());
    expect(root.textContent).toBe('FIRST INNER');

    const empty = document.createElement('div');
    expect(firstTextNode(empty)).toBeNull();
    removeLeadingIndentWhitespace(empty);
  });
});
