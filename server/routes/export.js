const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel } = require('docx');

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const category = req.body.category || 'proof';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `${category}-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed.'));
    }
  }
});

// Image Upload Endpoint (handles categorized visual proofs)
router.post('/upload', upload.single('mockup'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file uploaded.' });
  }
  const category = req.body.category || 'signage';
  const imageUrl = `/uploads/${req.file.filename}`;
  res.json({ imageUrl, category, filename: req.file.filename });
});

// Excel Export Endpoint (.xlsx)
router.post('/excel', async (req, res) => {
  try {
    const data = req.body;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Interext Pvt. Ltd.';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('SIGNAGE DETAILS BOQ');

    // Signage Details Header Banner
    sheet.mergeCells('A1:G2');
    const headerCell = sheet.getCell('A1');
    headerCell.value = 'INTEREXT PVT. LTD. - SIGNAGE & BOQ DETAILS';
    headerCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FF0F172A' } };
    headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD97706' } };
    headerCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // Document Metadata Block
    sheet.addRow([]);
    const metaRows = [
      ['Client Name:', data.client_name || 'Signature Foam', 'Contact:', data.contact_number || ''],
      ['Place / Location:', data.place || 'Kalayanthani', 'Date:', data.quote_date || '24.07.2026'],
      ['Project Name:', data.project_name || '', 'Designer:', data.designer_name || 'Abhishek'],
      ['Site Address:', data.site_address || '', 'Estimator:', data.estimator_name || 'Admin']
    ];

    metaRows.forEach(row => {
      const r = sheet.addRow(row);
      r.getCell(1).font = { bold: true };
      r.getCell(3).font = { bold: true };
    });

    sheet.addRow([]);
    sheet.addRow(['1. MAIN SIGNAGE & MATERIAL BOQ']);
    sheet.getCell(`A${sheet.rowCount}`).font = { size: 12, bold: true, color: { argb: 'FF0D9488' } };

    // Material Table Header
    const tableHeader = ['SL NO', 'ITEM / DESCRIPTION', 'SIZE (WxH)', 'UNIT', 'QTY', 'RATE (₹)', 'MATERIAL AMOUNT (₹)'];
    const thRow = sheet.addRow(tableHeader);
    thRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    let rowIndex = 1;
    (data.material_items || []).forEach((item) => {
      const dimStr = item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : (item.description || '-');
      sheet.addRow([
        rowIndex++,
        item.name || '',
        dimStr,
        item.unit || 'SQFT',
        item.sqft || 0,
        item.rate || 0,
        item.total || 0
      ]);
    });

    // Material Subtotal Row
    const matTotalRow = sheet.addRow(['', 'TOTAL MATERIAL COST', '', '', '', '', data.material_total || 0]);
    matTotalRow.getCell(2).font = { bold: true };
    matTotalRow.getCell(7).font = { bold: true };

    // Operational & Processing Section
    sheet.addRow([]);
    sheet.addRow(['2. PROCESSING, LABOR & OPERATIONAL CHARGES']);
    sheet.getCell(`A${sheet.rowCount}`).font = { size: 12, bold: true, color: { argb: 'FF0F172A' } };

    const expHeader = sheet.addRow(['SL NO', 'PROCESSING & LABOR TYPE', '', '', 'QTY', 'RATE (₹)', 'AMOUNT (₹)']);
    expHeader.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF475569' } };
    });

    const expensesMap = {
      cnc: 'CNC Cutting Charge',
      bending: 'Channel Bending Charge',
      labor: 'Production Labour',
      erection: 'Erection Labour',
      transport: 'Transportation & Logistics',
      recce: 'Site Visit & Recce Charge'
    };

    let expIndex = 1;
    if (data.expenses) {
      Object.keys(expensesMap).forEach(key => {
        const val = data.expenses[key] || 0;
        if (val > 0) {
          sheet.addRow([expIndex++, expensesMap[key], '', '', 1, val, val]);
        }
      });
    }

    // Financial Summary
    sheet.addRow([]);
    const summaryRows = [
      ['Service Charge / Margin (%):', `${data.profit_percent || 40}%`, '', '', '', '', data.profit_amount || 0],
      ['Subtotal Pre-Tax Amount:', '', '', '', '', '', data.pre_tax_total || 0],
      [`GST Tax (${data.tax_percent || 18}%):`, '', '', '', '', '', data.tax_amount || 0],
      ['GRAND TOTAL AMOUNT:', '', '', '', '', '', data.grand_total || 0],
      ['ROUNDED TOTAL AMOUNT:', '', '', '', '', '', data.rounded_total || Math.round(data.grand_total || 0)]
    ];

    summaryRows.forEach(([label, val, c3, c4, c5, c6, amount]) => {
      const sRow = sheet.addRow(['', label, val, c4, c5, c6, amount]);
      sRow.getCell(2).font = { bold: label.includes('TOTAL') };
      sRow.getCell(7).font = { bold: true, color: label.includes('TOTAL') ? { argb: 'FF0D9488' } : { argb: 'FF000000' } };
    });

    // Column widths
    sheet.columns = [
      { width: 8 },
      { width: 35 },
      { width: 16 },
      { width: 12 },
      { width: 12 },
      { width: 16 },
      { width: 22 }
    ];

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${data.quote_id || 'BOQ_Quotation'}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Error generating Excel file:', error);
    res.status(500).json({ error: 'Failed to generate Excel file.' });
  }
});

// Word Export Endpoint (.docx)
router.post('/docx', async (req, res) => {
  try {
    const data = req.body;

    const doc = new Document({
      sections: [{
        properties: {},
        children: [
          new Paragraph({
            text: 'INTEREXT PVT. LTD. - SIGNAGE BOQ & ESTIMATION',
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER
          }),
          new Paragraph({
            children: [
              new TextRun({ text: `Quote ID: ${data.quote_id || ''} | Date: ${data.quote_date || ''}\n`, bold: true })
            ],
            alignment: AlignmentType.CENTER
          }),
          new Paragraph({ text: '' }),
          new Paragraph({
            children: [
              new TextRun({ text: 'CLIENT & PROJECT DETAILS', bold: true, size: 24 })
            ]
          }),
          new Paragraph({ text: `Client Name: ${data.client_name || ''}` }),
          new Paragraph({ text: `Contact Number: ${data.contact_number || 'N/A'}` }),
          new Paragraph({ text: `Place / Location: ${data.place || 'N/A'}` }),
          new Paragraph({ text: `Project Title: ${data.project_name || ''}` }),
          new Paragraph({ text: `Designer: ${data.designer_name || 'N/A'} | Estimator: ${data.estimator_name || 'N/A'}` }),
          new Paragraph({ text: '' }),

          new Paragraph({
            children: [
              new TextRun({ text: 'ITEMIZED BOQ BREAKDOWN', bold: true, size: 24 })
            ]
          }),

          // Material Table
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ text: '#', bold: true })] }),
                  new TableCell({ children: [new Paragraph({ text: 'Item / Material', bold: true })] }),
                  new TableCell({ children: [new Paragraph({ text: 'Size (WxH)', bold: true })] }),
                  new TableCell({ children: [new Paragraph({ text: 'Qty / SQFT', bold: true })] }),
                  new TableCell({ children: [new Paragraph({ text: 'Rate (₹)', bold: true })] }),
                  new TableCell({ children: [new Paragraph({ text: 'Total (₹)', bold: true })] })
                ]
              }),
              ...(data.material_items || []).map((item, idx) => (
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph(String(idx + 1))] }),
                    new TableCell({ children: [new Paragraph(item.name || '')] }),
                    new TableCell({ children: [new Paragraph(item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '-')] }),
                    new TableCell({ children: [new Paragraph(`${item.sqft || 0} ${item.unit || ''}`)] }),
                    new TableCell({ children: [new Paragraph(`₹${(item.rate || 0).toLocaleString()}`)] }),
                    new TableCell({ children: [new Paragraph(`₹${(item.total || 0).toLocaleString()}`)] })
                  ]
                })
              ))
            ]
          }),
          new Paragraph({ text: '' }),
          new Paragraph({
            children: [
              new TextRun({ text: `Rounded Grand Total: ₹${(data.rounded_total || Math.round(data.grand_total || 0)).toLocaleString()}`, bold: true, size: 28 })
            ],
            alignment: AlignmentType.RIGHT
          }),
          new Paragraph({ text: '' }),
          new Paragraph({
            children: [
              new TextRun({ text: 'TERMS & CONDITIONS', bold: true, size: 24 })
            ]
          }),
          new Paragraph({
            text: data.terms_conditions || '1. 50% Advance along with Purchase Order.\n2. 40% on material delivery at site.\n3. 10% post installation.'
          })
        ]
      }]
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${data.quote_id || 'BOQ_Quotation'}.docx"`);
    res.send(buffer);

  } catch (error) {
    console.error('Error generating Word document:', error);
    res.status(500).json({ error: 'Failed to generate Word document.' });
  }
});

module.exports = router;
