import 'dotenv/config';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// --- Built-in Sample PDF & Scanned PNG Generators (real binary documents) ---
async function buildFreightInvoiceSamplePdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdf.embedFont(StandardFonts.Courier);

  // Page 1: Header & Line Items Part 1
  const p1 = pdf.addPage([612, 792]);
  p1.drawText('MERIDIAN LOGISTICS & FREIGHT CORP.', {
    x: 48,
    y: 740,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.12, 0.2),
  });
  p1.drawText('COMMERCIAL INVOICE & MULTI-PAGE MANIFEST', {
    x: 48,
    y: 720,
    size: 10,
    font: fontBold,
    color: rgb(0.25, 0.35, 0.55),
  });

  const metaLines = [
    'Invoice Number: INV-2026-88412',
    'Invoice Date: 2026-11-18',
    'Purchase Order: PO-99204-SG',
    'Due Date: 2026-12-18',
    'Vendor Tax ID: US-EIN-94-3382190',
    'Currency: USD',
    'Consignee: Pacific Coast Fulfillment LLC, Oakland Terminal 4',
  ];
  metaLines.forEach((line, idx) => {
    p1.drawText(line, { x: 48, y: 690 - idx * 14, size: 9.5, font: fontMono });
  });

  p1.drawText('Table 1: Freight Line Items (Continued on Page 2)', {
    x: 48,
    y: 580,
    size: 11,
    font: fontBold,
  });

  const headers = ['SKU', 'Description', 'Qty', 'Unit Price', 'Line Total'];
  const colX = [48, 125, 345, 405, 490];
  headers.forEach((h, i) => {
    p1.drawText(h, { x: colX[i], y: 558, size: 9.5, font: fontBold });
  });
  p1.drawLine({ start: { x: 48, y: 552 }, end: { x: 564, y: 552 }, thickness: 1 });

  const page1Rows = [
    ['FRT-104', 'Industrial Servo Actuator Pack', '12', '$420.00', '$5,040.00'],
    ['FRT-209', 'Shielded Control Harness 15m', '40', '$38.50', '$1,540.00'],
    ['FRT-315', 'Palletized Steel Enclosure 4U', '6', '$690.00', '$4,140.00'],
    ['FRT-422', 'Optical Line Sensor Module', '25', '$112.00', '$2,800.00'],
    ['FRT-510', 'Thermal Interface Pad Roll', '18', '$64.00', '$1,152.00'],
    ['FRT-608', 'DIN Rail Power Supply 480W', '15', '$195.00', '$2,925.00'],
  ];
  page1Rows.forEach((row, rIdx) => {
    const y = 532 - rIdx * 24;
    row.forEach((cell, cIdx) => {
      p1.drawText(cell, { x: colX[cIdx], y, size: 9, font: fontRegular });
    });
  });
  p1.drawText('Page 1 of 3', { x: 510, y: 36, size: 8.5, font: fontRegular });

  // Page 2: Continuation of Freight Line Items
  const p2 = pdf.addPage([612, 792]);
  p2.drawText('MERIDIAN LOGISTICS — INV-2026-88412 (Continued)', {
    x: 48,
    y: 740,
    size: 12,
    font: fontBold,
  });
  headers.forEach((h, i) => {
    p2.drawText(h, { x: colX[i], y: 706, size: 9.5, font: fontBold });
  });
  p2.drawLine({ start: { x: 48, y: 700 }, end: { x: 564, y: 700 }, thickness: 1 });
  const page2Rows = [
    ['FRT-714', 'Stainless Mounting Bracket Kit', '50', '$24.00', '$1,200.00'],
    ['FRT-820', 'Pneumatic Manifold Block 8-Port', '10', '$310.00', '$3,100.00'],
    ['FRT-901', 'Air Freight Priority Handling Fee', '1', '$850.00', '$850.00'],
    ['FRT-905', 'Export Crate Fumigation Cert', '3', '$145.00', '$435.00'],
  ];
  page2Rows.forEach((row, rIdx) => {
    const y = 680 - rIdx * 24;
    row.forEach((cell, cIdx) => {
      p2.drawText(cell, { x: colX[cIdx], y, size: 9, font: fontRegular });
    });
  });
  p2.drawText('Subtotal: $23,182.00', { x: 48, y: 556, size: 10, font: fontBold });
  p2.drawText('Tax (8.25%): $1,912.52', { x: 48, y: 540, size: 10, font: fontBold });
  p2.drawText('Total Due: $25,094.52', { x: 48, y: 524, size: 10, font: fontBold });
  p2.drawText('Page 2 of 3', { x: 510, y: 36, size: 8.5, font: fontRegular });

  // Page 3: Customs & Port Tariff Schedule
  const p3 = pdf.addPage([612, 792]);
  p3.drawText('CUSTOMS & PORT TARIFF BREAKDOWN (PAGE 3)', {
    x: 48,
    y: 740,
    size: 12,
    font: fontBold,
  });
  const cHeaders = ['HS Code', 'Category', 'Declared Value', 'Duty Rate', 'Duty Amount'];
  const cColX = [48, 140, 310, 415, 495];
  cHeaders.forEach((h, i) => {
    p3.drawText(h, { x: cColX[i], y: 704, size: 9.5, font: fontBold });
  });
  p3.drawLine({ start: { x: 48, y: 698 }, end: { x: 564, y: 698 }, thickness: 1 });
  const customsRows = [
    ['8501.52', 'AC Servo Motors & Actuators', '$5,040.00', '2.5%', '$126.00'],
    ['8544.42', 'Insulated Control Harnesses', '$1,540.00', '3.0%', '$46.20'],
    ['8538.10', 'Control Panels & Enclosures', '$4,140.00', '1.8%', '$74.52'],
    ['9031.80', 'Optical Inspection Instruments', '$2,800.00', '0.0%', '$0.00'],
  ];
  customsRows.forEach((row, rIdx) => {
    const y = 678 - rIdx * 24;
    row.forEach((cell, cIdx) => {
      p3.drawText(cell, { x: cColX[cIdx], y, size: 9, font: fontRegular });
    });
  });
  p3.drawText('Approved by: Elena Vance, Customs Compliance Officer', {
    x: 48,
    y: 540,
    size: 9.5,
    font: fontRegular,
  });
  p3.drawText('Page 3 of 3', { x: 510, y: 36, size: 8.5, font: fontRegular });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

async function buildQuarterlyLedgerSamplePdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdf.embedFont(StandardFonts.Courier);

  const p1 = pdf.addPage([612, 792]);
  p1.drawText('NORTHSTAR CLOUD INFRASTRUCTURE — Q3 OPERATING LEDGER', {
    x: 48,
    y: 740,
    size: 13,
    font: fontBold,
  });
  p1.drawText('Account Name: Core Operations (Acct #4091-OP)', {
    x: 48,
    y: 716,
    size: 9,
    font: fontMono,
  });
  p1.drawText('Period: 2026-07-01 to 2026-09-30', {
    x: 48,
    y: 702,
    size: 9,
    font: fontMono,
  });
  p1.drawText('Opening Balance: $184,250.00', {
    x: 48,
    y: 688,
    size: 9,
    font: fontMono,
  });
  p1.drawText('Closing Balance: $219,840.00', {
    x: 240,
    y: 688,
    size: 9,
    font: fontMono,
  });
  p1.drawText('Currency: USD', {
    x: 430,
    y: 688,
    size: 9,
    font: fontMono,
  });

  p1.drawText('Borderless Transaction Ledger', { x: 48, y: 656, size: 10.5, font: fontBold });
  const rows = [
    'Date         Ref Code    Cost Center      Category           Amount',
    '2026-07-04   TX-7012     US-WEST-2        Compute Cluster    -$14,220.00',
    '2026-07-15   TX-7048     ENTERPRISE       Annual Renewal     +$48,500.00',
    '2026-07-29   TX-7091     SHARED-OPS       Security Audit     -$6,800.00',
    '2026-08-03   TX-7114     US-WEST-2        Compute Cluster    -$14,890.00',
    '2026-08-19   TX-7150     EMEA-SALES       Enterprise Seat    +$32,000.00',
    '2026-09-02   TX-7201     SHARED-OPS       Bandwidth Transit  -$8,999.00',
  ];
  rows.forEach((line, idx) => {
    p1.drawText(line, {
      x: 48,
      y: 632 - idx * 20,
      size: 9,
      font: fontMono,
    });
  });

  const p2 = pdf.addPage([612, 792]);
  p2.drawText('REGIONAL COST CENTER ALLOCATION (PAGE 2)', {
    x: 48,
    y: 740,
    size: 12,
    font: fontBold,
  });
  const deptRows = [
    'Department         Budget USD    Actual USD    Variance %',
    'Platform Infra     $42,000.00    $38,109.00    -9.26%',
    'Applied Security   $12,000.00    $6,800.00     -43.33%',
    'Enterprise Ops     $18,500.00    $17,920.00    -3.14%',
  ];
  deptRows.forEach((line, idx) => {
    p2.drawText(line, { x: 48, y: 700 - idx * 22, size: 9.5, font: fontMono });
  });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

const GLYPHS: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  '3': [0x1e, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ':': [0x00, 0x04, 0x04, 0x00, 0x04, 0x04, 0x00],
  '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  ',': [0x00, 0x00, 0x00, 0x00, 0x00, 0x04, 0x08],
  '-': [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
  '$': [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  '#': [0x0a, 0x1f, 0x0a, 0x0a, 0x1f, 0x0a, 0x00],
  '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
};

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function buildScannedReceiptPng(): Buffer {
  const width = 760;
  const height = 560;
  const raw = Buffer.alloc((width + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const grain = ((x * 37 + y * 91) % 11) - 5;
      raw[rowStart + 1 + x] = Math.min(255, Math.max(230, 245 + grain));
    }
  }

  const drawText = (text: string, startX: number, startY: number, scale: number, shade = 24) => {
    const upper = text.toUpperCase();
    for (let idx = 0; idx < upper.length; idx++) {
      const glyph = GLYPHS[upper[idx]] ?? GLYPHS[' '];
      const gx = startX + idx * 6 * scale;
      for (let gy = 0; gy < 7; gy++) {
        const bits = glyph[gy];
        for (let bit = 0; bit < 5; bit++) {
          if ((bits >> (4 - bit)) & 1) {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                const px = gx + bit * scale + sx;
                const py = startY + gy * scale + sy;
                if (px >= 0 && px < width && py >= 0 && py < height) {
                  raw[py * (width + 1) + 1 + px] = shade;
                }
              }
            }
          }
        }
      }
    }
  };

  const drawHLine = (x1: number, x2: number, y: number) => {
    for (let x = x1; x <= x2; x++) {
      raw[y * (width + 1) + 1 + x] = 45;
      raw[(y + 1) * (width + 1) + 1 + x] = 45;
    }
  };

  drawText('APEX LAB SUPPLY - SCANNED RECEIPT', 36, 34, 2);
  drawText('RECEIPT #RCP-44109    DATE: 2026-11-12', 36, 68, 2, 40);
  drawText('VENDOR TAX ID: CA-8821045', 36, 94, 2, 40);
  drawHLine(36, 720, 124);

  drawText('ITEM CODE    DESCRIPTION             QTY    TOTAL', 36, 144, 2, 20);
  drawHLine(36, 720, 168);

  const lines = [
    'LAB-102      GLASS BEAKER 500ML       12     $144.00',
    'LAB-214      NITRILE GLOVES BOX       20     $260.00',
    'LAB-330      DIGITAL PIPETTE SET       4     $680.00',
    'LAB-419      CALIBRATION BUFFER 1L     6     $132.00',
  ];
  lines.forEach((line, i) => {
    drawText(line, 36, 190 + i * 32, 2, 28);
  });

  drawHLine(36, 720, 338);
  drawText('SUBTOTAL: $1216.00', 36, 366, 2, 24);
  drawText('TAX 8.50: $103.36', 36, 396, 2, 24);
  drawText('TOTAL PAID USD: $1319.36', 36, 434, 2, 10);
  drawText('PAYMENT METHOD: CORP VISA 4812', 36, 476, 2, 55);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', mode: 'offline-key-free' });
  });

  app.get('/api/samples/:sampleId', async (req, res) => {
    try {
      const { sampleId } = req.params;
      if (sampleId === 'freight-invoice-3p') {
        const buf = await buildFreightInvoiceSamplePdf();
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="Meridian_Freight_Invoice_3Pages.pdf"'
        );
        res.send(buf);
        return;
      }
      if (sampleId === 'quarterly-ledger-2p') {
        const buf = await buildQuarterlyLedgerSamplePdf();
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="Northstar_Q3_Operating_Ledger.pdf"'
        );
        res.send(buf);
        return;
      }
      if (sampleId === 'scanned-receipt-ocr') {
        const buf = buildScannedReceiptPng();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="Apex_Lab_Scanned_Receipt.png"'
        );
        res.send(buf);
        return;
      }
      res.status(404).json({ error: 'Unknown sample document ID.' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to generate sample.';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioParse server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FolioParse server:', err);
  process.exit(1);
});
