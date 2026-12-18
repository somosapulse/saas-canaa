import { apiFetch } from './api.js';
import { code128Svg } from './code128.js';
import { money, phone } from './format.js';
import logo from '../assets/logo-canaa.png';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dataBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

const CSS = `
@page { size: A4; margin: 8mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #000; background: #fff; font-family: "DejaVu Serif", "Times New Roman", Times, serif; font-size: 8.2pt; line-height: 1.25; }
.page { display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 70mm; border-top: .3mm solid #000; border-left: .3mm solid #000; break-after: page; page-break-after: always; }
.page:last-child { break-after: auto; page-break-after: auto; }
.box { border-right: .3mm solid #000; border-bottom: .3mm solid #000; padding: 1.6mm 2.4mm; overflow: hidden; break-inside: avoid; page-break-inside: avoid; display: flex; flex-direction: column; justify-content: space-between; }
.head { display: flex; align-items: center; gap: 2mm; font-weight: bold; }
/* A logo é branca sobre transparente: invertida para aparecer no papel branco. */
.head img { height: 7mm; width: auto; filter: invert(1); }
.tiny { font-size: 6.3pt; font-weight: bold; }
.tiny.cta { font-style: italic; }
.bar { height: 9mm; margin: 0 auto; width: 62mm; }
.bar svg { width: 100%; height: 100%; display: block; }
.num { text-align: center; font-weight: bold; letter-spacing: .3mm; }
.sig { white-space: pre; margin-top: 1mm; }
.cap { display: flex; font-size: 6.3pt; }
.cap span:first-child { width: 30mm; padding-left: 4mm; }
`;

function caixa(c, p, ctaDep, logoUrl) {
  const fone = c.telefone ? phone(c.telefone) : '';
  const partesEnd = [[c.logradouro, c.numero].filter(Boolean).join(', '), c.bairro].filter(Boolean).join(' - ');
  const endereco = `${partesEnd} - ${c.cidade || ''}- ${c.cep || ''} - ${fone ? `${fone} ` : ''}-`;
  const linha2 = p.pagoEm ? `Mensalidade Paga em: ${dataBr(p.pagoEm)}` : `Comprovante - Vencimento: ${dataBr(p.vencimento)}`;
  return `<div class="box">
  <div class="head"><img src="${esc(logoUrl)}" alt=""><span>**CARNÊ DE PGTO/Parc Nº: ${p.numero}/${c.totalParcelas}</span></div>
  <div><b>${esc(linha2)}</b></div>
  <div><b>Cliente:</b> ${esc(String(c.clienteNome).toUpperCase())}</div>
  <div class="tiny">Endereço: ${esc(endereco.toUpperCase())}</div>
  <div><b>Contrato ${esc(c.contratoNumero)} - Nº Plano: ${esc(String(c.plano).toUpperCase().replace(/\s+/g, '-'))} - ${c.ano}/${esc(String(c.cidade || '').toUpperCase())}</b></div>
  <div><b>Valor:</b> ${esc(money(c.valor))} <b>- ID do Carnê: ${c.carneNumero}</b></div>
  ${ctaDep ? `<div class="tiny cta">Cta Dep: ${esc(ctaDep)}</div>` : ''}
  <div class="bar">${code128Svg(p.codigo)}</div>
  <div class="num">${esc(p.codigo)} -</div>
  <div class="sig">____/_____/_____     ______________________________</div>
  <div class="cap"><span>Data</span><span>Assinatura</span></div>
</div>`;
}

// Cada parcela sai duas vezes lado a lado (via do cliente e via da empresa): 4 parcelas por A4.
export function carnesHtml({ ctaDep, carnes }) {
  const logoUrl = new URL(logo, window.location.href).href;
  const paginas = [];
  carnes.forEach((c) => {
    for (let i = 0; i < c.parcelas.length; i += 4) {
      const caixas = c.parcelas.slice(i, i + 4).map((p) => { const b = caixa(c, p, ctaDep, logoUrl); return b + b; });
      paginas.push(`<div class="page">${caixas.join('')}</div>`);
    }
  });
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Carnê</title><style>${CSS}</style></head><body>${paginas.join('')}</body></html>`;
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
    win.addEventListener('load', () => { win.focus(); win.print(); });
  } catch (e) {
    win?.close();
    throw e;
  }
}
