/** @param {{ status?: number, json: { translations: Record<string, string> } | { error: string } }} [reply] */
export async function holdWelshTranslation(page, reply = { json: { translations: { 'Hello world': 'Helo byd' } } }) {
  /** @type {() => void} */
  let release;
  const response = new Promise((resolve) => { release = () => resolve(undefined); });
  const requests = [];
  await page.route('**/translations/cy', async (route) => {
    requests.push(route.request().postDataJSON());
    await response;
    await route.fulfill(reply);
  });
  return { requests, release };
}
