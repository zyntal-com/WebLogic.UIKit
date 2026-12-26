/**
 * Code 128 and EAN-13 as a string of modules, 1 for a bar and 0 for a space, without quiet zones.
 *
 *   code128('AB-1234')       // { value: 'AB-1234', modules: '11010010000…' }      printable ASCII, null otherwise
 *   ean13('570123456789')    // { value: '5701234567899', modules: '101…101' }    12 digits, or 13 with the right check digit
 */

// Code 128: the widths of bar, space, bar, space, bar, space for the values 0 to 105, and the stop with one bar more.
const WIDTHS = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 '
  + '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 '
  + '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '
  + '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 '
  + '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 '
  + '114131 311141 411131 211412 211214 211232 2331112').split(' ');

const draw = (widths) => [...widths].map((width, i) => (i % 2 ? '0' : '1').repeat(Number(width))).join('');

export function code128(value) {
  if (!/^[ -~]+$/.test(value) || value.length > 80) return null;
  const digits = (at) => /^\d*/.exec(value.slice(at))[0].length;
  const values = [];
  let set = '';
  const use = (next) => {
    if (set === next) return;
    values.push(set ? (next === 'C' ? 99 : 100) : next === 'C' ? 105 : 104);
    set = next;
  };
  for (let at = 0; at < value.length; ) {
    const run = digits(at);
    // Pairs of digits (set C) are half as wide, but changing over costs a symbol: worth it from 4 at an end, 6 inside.
    const worth = set === 'C' ? run >= 2 : run >= 6 || (run >= 4 && (at === 0 || at + run === value.length)) || (run === 2 && value.length === 2);
    if (worth && run % 2 === 0) {
      use('C');
      values.push(Number(value.slice(at, at + 2)));
      at += 2;
    } else {
      use('B');
      values.push(value.charCodeAt(at) - 32);
      at++;
    }
  }
  const check = values.reduce((sum, one, i) => sum + one * Math.max(1, i), 0) % 103;
  return { value, modules: [...values, check, 106].map((one) => draw(WIDTHS[one])).join('') };
}

const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const inverse = (bits) => [...bits].map((bit) => 1 - bit).join('');

export const checkDigit = (twelve) => (10 - ([...twelve].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10)) % 10;

export function ean13(text) {
  const given = text.replace(/[\s-]/g, '');
  if (!/^\d{12,13}$/.test(given)) return null;
  const value = given.slice(0, 12) + checkDigit(given.slice(0, 12));
  if (given.length === 13 && given !== value) return null; // a wrong check digit is a wrong number, not one to mend
  const [first, ...rest] = [...value].map(Number);
  const left = rest.slice(0, 6).map((digit, i) => (PARITY[first][i] === 'L' ? LEFT[digit] : [...inverse(LEFT[digit])].reverse().join(''))).join('');
  const right = rest.slice(6).map((digit) => inverse(LEFT[digit])).join('');
  return { value, modules: `101${left}01010${right}101` };
}
