import qrcode from './qrcode.cjs';
// Returns an SVG string for the text (a ticket code). Works on the server and in the browser.
/** @param {unknown} text @param {string} [title] @returns {string} */
export function qrSvg(text, title = 'Ticket QR code') {
  const q = qrcode(0, 'M');
  q.addData(String(text));
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true, title });
}
