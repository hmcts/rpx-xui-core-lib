// Safari on macOS uses Option+Tab to include native buttons and checkboxes.
export function tabKey(browserName, reverse = false, platform = process.platform) {
  const keys = [];
  if (platform === 'darwin' && browserName === 'webkit') keys.push('Alt');
  if (reverse) keys.push('Shift');
  keys.push('Tab');
  return keys.join('+');
}
