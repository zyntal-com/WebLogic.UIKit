/**
 * Text to the clipboard. Browsers give navigator.clipboard to HTTPS and localhost only; elsewhere the older copy command
 * still works from a press, and hands over the text without a selection or a field of its own. Throws when neither does.
 */
export async function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  let given = false;
  const give = (event) => {
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
    given = true;
  };
  document.addEventListener('copy', give, true);
  try {
    if (!document.execCommand('copy') || !given) throw new Error('wui: not copied.');
  } finally {
    document.removeEventListener('copy', give, true);
  }
}
