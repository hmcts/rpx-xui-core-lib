export async function pageLinkLabels(navigation) {
  await navigation.waitFor({ state: 'visible' });
  return navigation.locator('li').evaluateAll(items => items
    .filter(item => !item.classList.contains('small-screen')
      && !item.classList.contains('pagination-previous')
      && !item.classList.contains('pagination-next'))
    .map(item => item.innerText.match(/\d[\d,.]*|\.\.\./)?.[0])
    .filter(Boolean));
}
