// Cópia de segurança baixada pelo painel: um .zip com o banco (loja.db) e as fotos enviadas.
// O plano Hobby da Railway não faz backup do disco; o Ruben baixa este arquivo e guarda no computador.
import { readFile, readdir, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { db, UPLOAD_DIR, saveSettings } from './db.js';

// Hora e data no formato do ZIP (MS-DOS).
function dosTime(d) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

// Monta um .zip simples (sem pacotes de terceiros). Cada arquivo: [nome, conteúdo].
export function zip(files, when = new Date()) {
  const { time, date } = dosTime(when);
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data);
    const stored = packed.length >= data.length;
    const body = stored ? data : packed;
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(stored ? 0 : 8, 8); head.writeUInt16LE(time, 10); head.writeUInt16LE(date, 12);
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(nameBuf.length, 26); head.writeUInt16LE(0, 28);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(stored ? 0 : 8, 10); entry.writeUInt16LE(time, 12); entry.writeUInt16LE(date, 14);
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28); entry.writeUInt32LE(offset, 42);
    parts.push(head, nameBuf, body);
    central.push(entry, nameBuf);
    offset += head.length + nameBuf.length + body.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

// Retrato do banco num instante só (VACUUM INTO), mesmo com a loja recebendo pedidos.
export async function backupZip() {
  const tmp = await mkdtemp(join(tmpdir(), 'lp-backup-'));
  try {
    const file = join(tmp, 'loja.db');
    db.prepare('VACUUM INTO ?').run(file);
    const files = [['loja.db', await readFile(file)]];
    for (const name of (await readdir(UPLOAD_DIR).catch(() => [])).sort()) {
      if (/^[a-f0-9]{32}\.(webp|jpg|png)$/.test(name)) files.push([`fotos/${name}`, await readFile(join(UPLOAD_DIR, name))]);
    }
    files.push(['LEIA-ME.txt', Buffer.from(
      'Cópia de segurança da LiquidaPrime.\r\n\r\nloja.db: produtos, preços, estoque, pedidos, clientes, cupons e configurações.\r\n'
      + 'fotos: fotos enviadas pelo painel.\r\n\r\nGuarde em lugar seguro: tem dados de clientes.\r\n'
      + 'Para restaurar, veja "Cópia de segurança" no LEIA-ME.md do projeto.\r\n')]);
    const now = new Date();
    const out = zip(files, now);
    saveSettings({ last_backup: now.getTime() });
    return out;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
