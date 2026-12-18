import { apiFetch } from './api.js';
import { code128Svg } from './code128.js';
import { money, phone } from './format.js';
import logo from '../assets/carne/logo-carne.jpg';
import fonteRegular from '../assets/carne/DejaVuSerifCondensed.ttf';
import fonteBold from '../assets/carne/DejaVuSerifCondensed-Bold.ttf';
import fonteBoldItalic from '../assets/carne/DejaVuSerifCondensed-BoldItalic.ttf';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dataBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const abs = (url) => new URL(url, window.location.href).href;

// Medidas em pt tiradas do PDF de referência (mPDF, A4): caixas de 265,4 x 203,9pt, fonte DejaVu
// Serif Condensed 8,25pt (linha 11pt), endereço 5,25pt (linha 7pt), Cta Dep 6pt.
const css = () => `
@font-face { font-family: CarneSerif; src: url("${abs(fonteRegular)}"); font-weight: normal; font-style: normal; }
@font-face { font-family: CarneSerif; src: url("${abs(fonteBold)}"); font-weight: bold; font-style: normal; }
@font-face { font-family: CarneSerif; src: url("${abs(fonteBoldItalic)}"); font-weight: bold; font-style: italic; }
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { color: #000; background: #fff; font-family: CarneSerif, "DejaVu Serif", serif; font-size: 8.25pt; line-height: 11pt;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: 595.28pt; height: 841.89pt; padding: 14.8pt 0 0 42.8pt; display: grid; grid-template-columns: 354px 354px; grid-auto-rows: 272px; /* px inteiros: em pt o Chrome arredonda e as linhas encolhem */ align-content: start; break-after: page; page-break-after: always; overflow: hidden; }
.page:last-child { break-after: auto; page-break-after: auto; }
.box { border: .75pt solid #000; padding: 5.2pt 11.2pt 0 10.5pt; overflow: hidden; }
.head { display: flex; align-items: center; height: 37.8pt; font-weight: bold; }
.head img { width: 52.6pt; height: 37.8pt; margin-right: 5pt; }
.l1 { margin-top: 10.95pt; }
.tiny { font-size: 5.25pt; line-height: 7pt; font-weight: bold; margin: -.7pt 0 .7pt; }
.cta { font-size: 6pt; line-height: 8pt; font-weight: bold; margin: -1pt 0 1pt; }
.cta i { font-style: italic; }
.valor { display: inline-block; width: 113.2pt; }
.bar { height: 22.5pt; line-height: 0; }
.bar svg { display: block; }
.sig { margin-top: 11pt; white-space: pre; }
.sig span, .cap span { display: inline-block; }
.sig span { width: 75.9pt; }
.cap span { width: 93.3pt; }
`;

function caixa(c, p, ctaDep, logoUrl) {
  const fone = c.telefone ? phone(c.telefone).replace(') ', ')') : '';
  const partesEnd = [[c.logradouro, c.numero].filter(Boolean).join(', '), c.bairro].filter(Boolean).join(' - ');
  const endereco = `${partesEnd} - ${c.cidade || ''}- ${c.cep || ''} - ${fone ? `${fone} ` : ''}-`;
  const linha2 = p.pagoEm ? `Mensalidade Paga em: ${dataBr(p.pagoEm)}` : `Comprovante - Vencimento: ${dataBr(p.vencimento)}`;
  return `<div class="box">
  <div class="head"><img src="${esc(logoUrl)}" alt=""><span>**CARNÊ DE PGTO/Parc Nº: ${p.numero}/${c.totalParcelas}</span></div>
  <div class="l1"><b>${esc(linha2)}</b></div>
  <div>&nbsp;<b>Cliente:</b> ${esc(String(c.clienteNome).toUpperCase())}</div>
  <div class="tiny">Endereço: ${esc(endereco.toUpperCase())}</div>
  <div><b>Contrato ${esc(c.contratoNumero)} - Nº Plano: ${esc(String(c.plano).toUpperCase().replace(/\s+/g, '-'))} - ${c.ano}/${esc(String(c.cidade || '').toUpperCase())}</b></div>
  <div><span class="valor"><b>Valor:</b> ${esc(money(c.valor))}</span>- <b>ID do Carnê: ${c.carneNumero}</b></div>
  ${ctaDep ? `<div class="cta">Cta Dep: <i>${esc(ctaDep)}</i></div>` : ''}
  <div class="bar">${code128Svg(p.codigo, { modulePt: 1.5, heightPt: 22.5 })}</div>
  <div><b>${esc(p.codigo)} -</b></div>
  <div class="sig"><span>____/_____/_____</span>______________________________________</div>
  <div class="cap"><span>Data</span>Assinatura</div>
</div>`;
}

// Cada parcela sai duas vezes lado a lado (via do cliente e via da empresa): 4 parcelas por A4.
export function carnesHtml({ ctaDep, carnes }) {
  const logoUrl = abs(logo);
  const paginas = [];
  carnes.forEach((c) => {
    for (let i = 0; i < c.parcelas.length; i += 4) {
      const caixas = c.parcelas.slice(i, i + 4).map((p) => { const b = caixa(c, p, ctaDep, logoUrl); return b + b; });
      paginas.push(`<div class="page">${caixas.join('')}</div>`);
    }
  });
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Carnê</title><style>${css()}</style></head><body>${paginas.join('')}</body></html>`;
}

// Abre a janela de impressão. Precisa ser chamada direto do clique (antes de qualquer await),
// senão o navegador bloqueia o pop-up; o conteúdo chega depois, via `imprimirCarnes`.
export function abrirJanelaCarne() {
  const win = window.open('', '_blank');
  if (win) win.document.write('<p style="font-family:sans-serif">Preparando carnê…</p>');
  return win;
}

// `query`: "id=CAR-2026-1001" ou "lote=LOTE-…". Fecha a janela se der erro.
export async function imprimirCarnes(win, query) {
  try {
    const dados = await apiFetch(`/carnes/impressao.php?${query}`);
    if (!win) throw new Error('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.');
    const semParcelas = dados.carnes.every((c) => c.parcelas.length === 0);
    if (semParcelas) throw new Error('Este carnê não tem parcelas para imprimir.');
    win.document.open();
    win.document.write(carnesHtml(dados));
    win.document.close();
    // Espera imagens (load) e a fonte do carnê antes de imprimir.
    win.addEventListener('load', () => { win.document.fonts.ready.then(() => { win.focus(); win.print(); }); });
  } catch (e) {
    win?.close();
    throw e;
  }
}
