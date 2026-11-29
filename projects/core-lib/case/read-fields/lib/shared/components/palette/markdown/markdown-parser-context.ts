/** Match the legacy explicit-link presence language in one scan of UTF-16 units. */
export function hasExplicitMarkdownLink(content: string): boolean {
  let opening = -1;
  let awaitingUrl = false;
  let inUrl = false;
  for (let index = 0; index < content.length; index++) {
    const character = content[index];
    if (character === ')' && inUrl) return true;
    inUrl = (inUrl || awaitingUrl) && character !== ' ' && character !== ')';
    awaitingUrl = character === ']' && opening >= 0 && index > opening + 1;
    if (character === ']') opening = -1;
    else if (character === '[' && opening < 0) opening = index;
  }
  return false;
}

/** Only standard/plain contexts can be copied without losing caller private brands. */
export function parserContext<T extends object>(context: T, standard: new () => T): T {
  const prototype = Object.getPrototypeOf(context);
  if (prototype === standard.prototype) return Object.assign(new standard(), context);
  if (prototype === Object.prototype || prototype === null) return Object.assign(Object.create(prototype), context);
  return context;
}
