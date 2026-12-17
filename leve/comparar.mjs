// Confere que a otimização não mudou o visual da loja (skill /leve).
// Compara, pixel a pixel, as fotos de tela de "antes" e "depois" tiradas por leve/medir.mjs com LEVE_FOTOS=1.
// Uso: node leve/comparar.mjs <pasta-antes> <pasta-depois>
//   Ex.: node leve/comparar.mjs leve-antes/fotos leve-depois/fotos
// Sai com código 1 se alguma página mudou mais que o limite (LEVE_LIMITE, padrão 0,1% dos pixels).
// As diferenças ficam marcadas em vermelho em <pasta-depois>/diferencas/.
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [antes, depois] = process.argv.slice(2);
if (!antes || !depois) { console.error('Uso: node leve/comparar.mjs <pasta-antes> <pasta-depois>'); process.exit(2); }
const LIMITE = Number(process.env.LEVE_LIMITE ?? 0.1); // em % dos pixels
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage();
const saida = join(depois, 'diferencas');
mkdirSync(saida, { recursive: true });

let falhou = false;
const linhas = [];
for (const arq of readdirSync(antes).filter((f) => f.endsWith('.png')).sort()) {
  if (!existsSync(join(depois, arq))) { linhas.push(`- ${arq}: falta a foto de depois`); falhou = true; continue; }
  const a = readFileSync(join(antes, arq)).toString('base64');
  const b = readFileSync(join(depois, arq)).toString('base64');
  // O próprio navegador abre as duas imagens e conta os pixels diferentes (sem pacotes extras).
  const r = await page.evaluate(async ([a, b]) => {
    const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + src; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = Math.max(ia.width, ib.width), h = Math.max(ia.height, ib.height);
    const px = (img) => { const c = new OffscreenCanvas(w, h); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h); };
    const da = px(ia), db = px(ib);
    const out = new OffscreenCanvas(w, h); const ox = out.getContext('2d'); const od = ox.createImageData(w, h);
    let dif = 0;
    for (let i = 0; i < da.data.length; i += 4) {
      const d = Math.abs(da.data[i] - db.data[i]) + Math.abs(da.data[i + 1] - db.data[i + 1]) + Math.abs(da.data[i + 2] - db.data[i + 2]);
      if (d > 30) { dif++; od.data[i] = 255; od.data[i + 3] = 255; } else { od.data[i] = od.data[i + 1] = od.data[i + 2] = da.data[i] / 2 + 127; od.data[i + 3] = 255; }
    }
    ox.putImageData(od, 0, 0);
    const blob = await out.convertToBlob({ type: 'image/png' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768));
    return { pct: (dif / (w * h)) * 100, mesmaAltura: ia.height === ib.height, alturas: [ia.height, ib.height], png: dif ? btoa(bin) : '' };
  }, [a, b]);
  const mudou = r.pct > LIMITE || !r.mesmaAltura;
  if (r.png) writeFileSync(join(saida, arq), Buffer.from(r.png, 'base64'));
  linhas.push(`- ${arq}: ${mudou ? 'MUDOU' : 'igual'} (${r.pct.toFixed(3)}% dos pixels${r.mesmaAltura ? '' : `, altura ${r.alturas[0]} -> ${r.alturas[1]} px`})`);
  if (mudou) falhou = true;
}
await browser.close();
const texto = `# Comparação visual antes/depois\n\nLimite: ${LIMITE}% dos pixels.\n\n${linhas.join('\n')}\n\n${falhou ? 'Resultado: o visual MUDOU. Ver as fotos em ' + saida : 'Resultado: visual igual.'}\n`;
writeFileSync(join(depois, 'comparacao.md'), texto);
console.log(texto);
process.exit(falhou ? 1 : 0);
