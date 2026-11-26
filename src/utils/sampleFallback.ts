import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function generateBrowserSampleFile(
  sampleId: 'freight-invoice-3p' | 'quarterly-ledger-2p' | 'scanned-receipt-ocr'
): Promise<File> {
  if (sampleId === 'freight-invoice-3p') {
    const pdf = await PDFDocument.create();
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
    const fontMono = await pdf.embedFont(StandardFonts.Courier);

    const p1 = pdf.addPage([612, 792]);
    p1.drawText('MERIDIAN LOGISTICS & FREIGHT CORP.', {
      x: 48,
      y: 740,
      size: 16,
      font: fontBold,
      color: rgb(0.08, 0.12, 0.2),
    });
    const metaLines = [
      'Invoice Number: INV-2026-88412',
      'Invoice Date: 2026-11-18',
      'Purchase Order: PO-99204-SG',
      'Due Date: 2026-12-18',
      'Vendor Tax ID: US-EIN-94-3382190',
      'Currency: USD',
    ];
    metaLines.forEach((line, idx) => {
      p1.drawText(line, { x: 48, y: 700 - idx * 14, size: 9.5, font: fontMono });
    });

    const headers = ['SKU', 'Description', 'Qty', 'Unit Price', 'Line Total'];
    const colX = [48, 125, 345, 405, 490];
    headers.forEach((h, i) => p1.drawText(h, { x: colX[i], y: 580, size: 9.5, font: fontBold }));
    const rows1 = [
      ['FRT-104', 'Industrial Servo Actuator Pack', '12', '$420.00', '$5,040.00'],
      ['FRT-209', 'Shielded Control Harness 15m', '40', '$38.50', '$1,540.00'],
      ['FRT-315', 'Palletized Steel Enclosure 4U', '6', '$690.00', '$4,140.00'],
    ];
    rows1.forEach((row, rIdx) => {
      row.forEach((cell, cIdx) => {
        p1.drawText(cell, { x: colX[cIdx], y: 554 - rIdx * 24, size: 9, font: fontRegular });
      });
    });

    const p2 = pdf.addPage([612, 792]);
    headers.forEach((h, i) => p2.drawText(h, { x: colX[i], y: 720, size: 9.5, font: fontBold }));
    const rows2 = [
      ['FRT-714', 'Stainless Mounting Bracket Kit', '50', '$24.00', '$1,200.00'],
      ['FRT-820', 'Pneumatic Manifold Block 8-Port', '10', '$310.00', '$3,100.00'],
    ];
    rows2.forEach((row, rIdx) => {
      row.forEach((cell, cIdx) => {
        p2.drawText(cell, { x: colX[cIdx], y: 694 - rIdx * 24, size: 9, font: fontRegular });
      });
    });
    p2.drawText('Total Due: $25,094.52', { x: 48, y: 580, size: 10, font: fontBold });

    const p3 = pdf.addPage([612, 792]);
    const cHeaders = ['HS Code', 'Category', 'Declared Value', 'Duty Rate', 'Duty Amount'];
    const cColX = [48, 140, 310, 415, 495];
    cHeaders.forEach((h, i) => p3.drawText(h, { x: cColX[i], y: 720, size: 9.5, font: fontBold }));
    const rows3 = [
      ['8501.52', 'AC Servo Motors & Actuators', '$5,040.00', '2.5%', '$126.00'],
      ['8544.42', 'Insulated Control Harnesses', '$1,540.00', '3.0%', '$46.20'],
    ];
    rows3.forEach((row, rIdx) => {
      row.forEach((cell, cIdx) => {
        p3.drawText(cell, { x: cColX[cIdx], y: 694 - rIdx * 24, size: 9, font: fontRegular });
      });
    });

    const bytes = await pdf.save();
    return new File([bytes.slice().buffer], 'Meridian_Freight_Invoice_3Pages.pdf', {
      type: 'application/pdf',
    });
  }

  if (sampleId === 'quarterly-ledger-2p') {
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
    p1.drawText('Account Name: Core Operations (Acct #4091-OP)', { x: 48, y: 716, size: 9, font: fontMono });
    p1.drawText('Period: 2026-07-01 to 2026-09-30', { x: 48, y: 702, size: 9, font: fontMono });
    p1.drawText('Opening Balance: $184,250.00', { x: 48, y: 688, size: 9, font: fontMono });
    p1.drawText('Closing Balance: $219,840.00', { x: 250, y: 688, size: 9, font: fontMono });
    p1.drawText('Currency: USD', { x: 440, y: 688, size: 9, font: fontMono });

    const lines = [
      'Date         Ref Code    Cost Center      Category           Amount',
      '2026-07-04   TX-7012     US-WEST-2        Compute Cluster    -$14,220.00',
      '2026-07-15   TX-7048     ENTERPRISE       Annual Renewal     +$48,500.00',
      '2026-08-03   TX-7114     US-WEST-2        Compute Cluster    -$14,890.00',
      '2026-09-02   TX-7201     SHARED-OPS       Bandwidth Transit  -$8,999.00',
    ];
    lines.forEach((line, idx) => {
      p1.drawText(line, { x: 48, y: 640 - idx * 20, size: 9, font: fontMono });
    });

    const p2 = pdf.addPage([612, 792]);
    const deptRows = [
      'Department         Budget USD    Actual USD    Variance %',
      'Platform Infra     $42,000.00    $38,109.00    -9.26%',
      'Applied Security   $12,000.00    $6,800.00     -43.33%',
    ];
    deptRows.forEach((line, idx) => {
      p2.drawText(line, { x: 48, y: 700 - idx * 22, size: 9.5, font: fontMono });
    });

    const bytes = await pdf.save();
    return new File([bytes.slice().buffer], 'Northstar_Q3_Operating_Ledger.pdf', {
      type: 'application/pdf',
    });
  }

  // Scanned receipt PNG rendered via Canvas for static offline OCR
  const canvas = document.createElement('canvas');
  canvas.width = 820;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('APEX LAB SUPPLY - SCANNED RECEIPT', 36, 56);
    ctx.font = '16px monospace';
    ctx.fillText('RECEIPT #RCP-44109    DATE: 2026-11-12', 36, 94);
    ctx.fillText('VENDOR TAX ID: CA-8821045', 36, 122);
    ctx.fillText('--------------------------------------------------', 36, 150);
    ctx.fillText('ITEM CODE    DESCRIPTION           QTY    TOTAL', 36, 182);
    ctx.fillText('LAB-102      GLASS BEAKER 500ML     12    $144.00', 36, 222);
    ctx.fillText('LAB-214      NITRILE GLOVES BOX     20    $260.00', 36, 256);
    ctx.fillText('LAB-330      DIGITAL PIPETTE SET     4    $680.00', 36, 290);
    ctx.fillText('--------------------------------------------------', 36, 326);
    ctx.fillText('SUBTOTAL: $1084.00', 36, 366);
    ctx.fillText('TAX 8.50: $92.14', 36, 398);
    ctx.font = 'bold 18px monospace';
    ctx.fillText('TOTAL PAID USD: $1176.14', 36, 438);
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png');
  });
  return new File([blob], 'Apex_Lab_Scanned_Receipt.png', { type: 'image/png' });
}
