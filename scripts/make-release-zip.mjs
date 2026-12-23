#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const [, , sourceDir, outputPath] = process.argv;

if (!sourceDir || !outputPath) {
  console.error('Usage: node scripts/make-release-zip.mjs <source-dir> <output.zip>');
  process.exit(1);
}

const sourceRoot = fs.realpathSync(sourceDir);

function collectFiles(dir, relative = '') {
  const files = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relativePath = relative ? `${relative}/${entry.name}` : entry.name;
    const absolutePath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectFiles(absolutePath, relativePath));
    } else if (entry.isFile()) {
      files.push({ absolutePath, relativePath });
    } else {
      throw new Error(`Unsupported entry type in extension tree: ${relativePath}`);
    }
  }

  return files;
}

const files = collectFiles(sourceRoot).sort((a, b) =>
  a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0,
);

if (files.length === 0) {
  throw new Error(`No files found in ${sourceDir}`);
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let value = n;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  crcTable[n] = value >>> 0;
}

function crc32(buffer) {
  let value = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    value = crcTable[(value ^ buffer[i]) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

// Fixed DOS timestamp keeps repeated builds byte-for-byte identical.
const DOS_TIME = 0;
const DOS_DATE = (1 << 5) | 1;

const localParts = [];
const centralParts = [];
let offset = 0;

for (const file of files) {
  const name = Buffer.from(file.relativePath, 'utf8');
  const data = fs.readFileSync(file.absolutePath);
  const deflated = zlib.deflateRawSync(data, { level: 9 });
  const useDeflate = deflated.length < data.length;
  const payload = useDeflate ? deflated : data;
  const method = useDeflate ? 8 : 0;
  const checksum = crc32(data);

  if (data.length > 0xffffffff || payload.length > 0xffffffff) {
    throw new Error(`File is too large for a non-ZIP64 archive: ${file.relativePath}`);
  }

  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0x0800, 6);
  localHeader.writeUInt16LE(method, 8);
  localHeader.writeUInt16LE(DOS_TIME, 10);
  localHeader.writeUInt16LE(DOS_DATE, 12);
  localHeader.writeUInt32LE(checksum, 14);
  localHeader.writeUInt32LE(payload.length, 18);
  localHeader.writeUInt32LE(data.length, 22);
  localHeader.writeUInt16LE(name.length, 26);
  localHeader.writeUInt16LE(0, 28);

  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(0x031e, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(0x0800, 8);
  centralHeader.writeUInt16LE(method, 10);
  centralHeader.writeUInt16LE(DOS_TIME, 12);
  centralHeader.writeUInt16LE(DOS_DATE, 14);
  centralHeader.writeUInt32LE(checksum, 16);
  centralHeader.writeUInt32LE(payload.length, 20);
  centralHeader.writeUInt32LE(data.length, 24);
  centralHeader.writeUInt16LE(name.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
  centralHeader.writeUInt32LE(offset, 42);

  localParts.push(localHeader, name, payload);
  centralParts.push(centralHeader, name);
  offset += localHeader.length + name.length + payload.length;
}

if (files.length > 0xffff || offset > 0xffffffff) {
  throw new Error('Extension tree is too large for a non-ZIP64 archive');
}

const centralDirectory = Buffer.concat(centralParts);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(0, 4);
eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(centralDirectory.length, 12);
eocd.writeUInt32LE(offset, 16);
eocd.writeUInt16LE(0, 20);

const archive = Buffer.concat([...localParts, centralDirectory, eocd]);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, archive);

const digest = crypto.createHash('sha256').update(archive).digest('hex');
const checksumPath = `${outputPath}.sha256`;
fs.writeFileSync(checksumPath, `${digest}  ${path.basename(outputPath)}\n`);

console.log(`Created ${outputPath} (${files.length} files, ${archive.length} bytes)`);
console.log(`SHA-256 ${digest}`);
