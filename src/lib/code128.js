// Codificador Code 128 em SVG inline — sem dependências. Só dígitos: subconjunto C (pares),
// com troca para B no último dígito se a quantidade for ímpar (igual ao carnê do sistema antigo).
// Cada padrão: larguras alternadas barra/espaço/barra/espaço/barra/espaço (soma 11 módulos).
const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const START_B = 104;
const START_C = 105;
const CODE_B = 100;
const STOP = 106;

export function code128Values(text) {
  const str = String(text);
  let vals;
  if (/^\d{2,}$/.test(str)) {
    vals = [START_C];
    for (let i = 0; i + 1 < str.length; i += 2) vals.push(Number(str.slice(i, i + 2)));
    if (str.length % 2) vals.push(CODE_B, str.charCodeAt(str.length - 1) - 32);
    const somaC = vals.reduce((s, v, i) => s + v * (i === 0 ? 1 : i), 0);
    vals.push(somaC % 103, STOP);
    return vals;
  }
  // Valores do conjunto B: ASCII 32..127 -> 0..95.
  vals = [START_B];
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code > 127) throw new Error(`Caractere fora do Code 128-B: "${ch}"`);
    vals.push(code - 32);
  }
  const soma = vals.reduce((s, v, i) => s + v * (i === 0 ? 1 : i), 0);
  vals.push(soma % 103, STOP);
  return vals;
}

// Módulos (0/1) do código completo, sem zona de silêncio.
export function code128Modules(text) {
  const bits = [];
  code128Values(text).forEach((v) => {
    [...PATTERNS[v]].forEach((w, i) => {
      for (let k = 0; k < Number(w); k += 1) bits.push(i % 2 === 0 ? 1 : 0);
    });
  });
  return bits;
}

// SVG inline. Sem `modulePt`: viewBox em módulos (tamanho vem do CSS do chamador), com 10 de
// silêncio. Com `modulePt`: tamanho fixo em pt, sem zona de silêncio (layout do carnê).
export function code128Svg(text, { height = 40, modulePt, heightPt, quiet = modulePt ? 0 : 10 } = {}) {
  const bits = code128Modules(text);
  let rects = '';
  for (let i = 0; i < bits.length;) {
    if (!bits[i]) { i += 1; continue; }
    let j = i;
    while (bits[j]) j += 1;
    rects += `<rect x="${i + quiet}" y="0" width="${j - i}" height="${height}"/>`;
    i = j;
  }
  const w = bits.length + quiet * 2;
  const size = modulePt ? ` width="${w * modulePt}pt" height="${heightPt}pt"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg"${size} viewBox="0 0 ${w} ${height}" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#000">${rects}</svg>`;
}

// Autoverificação: tabela íntegra (soma 11 por símbolo, 13 no stop, sem repetidos) e checksum
// conhecido — "PJJ123C" em Code B: (104 + 48 + 42*2 + 42*3 + 17*4 + 18*5 + 19*6 + 35*7) % 103 = 55.
export function code128SelfCheck() {
  const assert = (ok, msg) => { if (!ok) throw new Error(`Code128: ${msg}`); };
  assert(PATTERNS.length === 107, 'tabela deve ter 107 símbolos');
  assert(new Set(PATTERNS).size === 107, 'símbolos repetidos');
  PATTERNS.forEach((p, i) => assert([...p].reduce((s, d) => s + Number(d), 0) === (i === STOP ? 13 : 11), `símbolo ${i} com largura errada`));
  const vals = code128Values('PJJ123C');
  assert(vals[vals.length - 2] === 55, 'checksum de "PJJ123C" deveria ser 55');
  assert(code128Modules('PJJ123C').length === (vals.length - 1) * 11 + 13, 'tamanho do código');
  // Código de barras do carnê de referência (parcela 9855421): Start C, 98 55 42, Code B, "1", checksum 100.
  assert(code128Values('9855421').join() === '105,98,55,42,100,17,100,106', 'Code C de "9855421"');
  return true;
}

if (import.meta.env?.DEV) code128SelfCheck();
