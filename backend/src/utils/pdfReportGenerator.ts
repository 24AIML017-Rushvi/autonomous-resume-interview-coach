import PDFDocument from 'pdfkit';
import { Response } from 'express';

export function createPdfResponse(res: Response, filename: string): PDFKit.PDFDocument {
  const doc = new PDFDocument({ margin: 48, size: 'A4', bufferPages: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(filename)}"`
  );
  doc.pipe(res);
  return doc;
}

export function ensurePdfSpace(doc: PDFKit.PDFDocument, minHeight = 80): void {
  const bottomLimit = doc.page.height - doc.page.margins.bottom - minHeight;
  if (doc.y > bottomLimit) {
    doc.addPage();
  }
}

export function drawReportHeader(
  doc: PDFKit.PDFDocument,
  title: string,
  subtitle: string,
  metadataLines: string[]
): void {
  doc
    .rect(0, 0, doc.page.width, 98)
    .fill('#0F172A');

  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor('#FFFFFF')
    .text(title, 48, 28, { width: doc.page.width - 96 });

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#94A3B8')
    .text(subtitle, 48, 56, { width: doc.page.width - 96 });

  doc.y = 114;
  doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
  metadataLines.forEach((line) => {
    doc.text(line, 48);
  });
  doc.moveDown(0.8);
}

export function drawSectionHeading(doc: PDFKit.PDFDocument, title: string): void {
  ensurePdfSpace(doc, 65);
  doc.moveDown(0.4);
  doc
    .strokeColor('#CBD5E1')
    .lineWidth(0.8)
    .moveTo(48, doc.y)
    .lineTo(doc.page.width - 48, doc.y)
    .stroke();
  doc.moveDown(0.5);
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor('#0F172A')
    .text(title, 48);
  doc.moveDown(0.35);
}

export function drawScoreBanner(
  doc: PDFKit.PDFDocument,
  label: string,
  score: number,
  gradeText: string,
  accentColor: string
): void {
  ensurePdfSpace(doc, 76);
  const startY = doc.y;
  const boxWidth = doc.page.width - 96;

  doc
    .roundedRect(48, startY, boxWidth, 60, 8)
    .fillAndStroke('#F8FAFC', '#E2E8F0');

  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#64748B')
    .text(label.toUpperCase(), 64, startY + 12);

  doc
    .font('Helvetica-Bold')
    .fontSize(24)
    .fillColor(accentColor)
    .text(`${score}/100`, 64, startY + 26, { continued: true });

  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#334155')
    .text(`   (${gradeText})`);

  doc.y = startY + 72;
}

export function drawProgressBarRow(
  doc: PDFKit.PDFDocument,
  label: string,
  scoreText: string,
  percentage: number,
  barColor: string
): void {
  ensurePdfSpace(doc, 30);
  const startY = doc.y;
  const barWidth = 220;
  const barX = doc.page.width - 48 - barWidth;

  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#1E293B')
    .text(label, 48, startY, { width: 170 });

  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#334155')
    .text(scoreText, 224, startY, { width: 70 });

  doc
    .roundedRect(barX, startY + 2, barWidth, 8, 4)
    .fill('#E2E8F0');

  const fillW = Math.max(0, Math.min(barWidth, (Math.max(0, Math.min(100, percentage)) / 100) * barWidth));
  if (fillW > 0) {
    doc.roundedRect(barX, startY + 2, fillW, 8, 4).fill(barColor);
  }

  doc.y = startY + 20;
}

export function drawBulletList(doc: PDFKit.PDFDocument, items: string[], emptyText = 'None'): void {
  if (!items || items.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(9.5).fillColor('#64748B').text(emptyText, 48);
    return;
  }
  items.forEach((item, idx) => {
    ensurePdfSpace(doc, 32);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#334155')
      .text(`${idx + 1}. ${item}`, 54, doc.y, {
        width: doc.page.width - 102,
        lineGap: 2
      });
    doc.moveDown(0.25);
  });
}

export function finalizePdfFooters(doc: PDFKit.PDFDocument): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#94A3B8')
      .text(
        `Autonomous Resume & Interview Coach  •  Page ${i + 1} of ${range.count}`,
        48,
        doc.page.height - 32,
        { align: 'center', width: doc.page.width - 96 }
      );
  }
  doc.end();
}
