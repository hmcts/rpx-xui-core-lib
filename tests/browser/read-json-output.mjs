export async function readJsonOutput(locator) {
  return JSON.parse(await locator.innerText());
}
