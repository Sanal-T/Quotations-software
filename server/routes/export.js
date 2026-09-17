const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel, BorderStyle, ImageRun } = require('docx');

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Helper to safely load image buffer from base64, URL, or local filepath
function getImageBuffer(imgUrlOrPath) {
  if (!imgUrlOrPath || typeof imgUrlOrPath !== 'string') return null;
  try {
    if (imgUrlOrPath.startsWith('data:image/')) {
      const base64Data = imgUrlOrPath.split(',')[1];
      return Buffer.from(base64Data, 'base64');
    }
    if (imgUrlOrPath.includes('/uploads/')) {
      const filename = path.basename(imgUrlOrPath.split('?')[0]);
      const localPath = path.join(uploadsDir, filename);
      if (fs.existsSync(localPath)) {
        return fs.readFileSync(localPath);
      }
    }
    if (fs.existsSync(imgUrlOrPath)) {
      return fs.readFileSync(imgUrlOrPath);
    }
  } catch (err) {
    console.error('Error loading image buffer for export:', err);
  }
  return null;
}

// Extract native pixel dimensions (width & height) from PNG/JPEG/GIF image buffer
function getImageDimensions(buf) {
  if (!buf || !Buffer.isBuffer(buf) || buf.length < 24) return null;
  try {
    // PNG
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height, aspect: width / height };
    }
    // JPEG
    if (buf[0] === 0xFF && buf[1] === 0xD8) {
      let offset = 2;
      while (offset < buf.length - 8) {
        if (buf[offset] !== 0xFF) break;
        const marker = buf[offset + 1];
        if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2 || marker === 0xC3) {
          const height = buf.readUInt16BE(offset + 5);
          const width = buf.readUInt16BE(offset + 7);
          if (width > 0 && height > 0) return { width, height, aspect: width / height };
        }
        offset += 2 + buf.readUInt16BE(offset + 2);
      }
    }
    // GIF
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
      const width = buf.readUInt16LE(6);
      const height = buf.readUInt16LE(8);
      if (width > 0 && height > 0) return { width, height, aspect: width / height };
    }
  } catch (err) {
    console.error('Error parsing image dimensions:', err);
  }
  return null;
}

// Calculate scaled dimensions maintaining 100% native original aspect ratio within max bounding box
function getScaledDimensions(buf, maxW, maxH) {
  const dims = getImageDimensions(buf);
  if (!dims || !dims.aspect) {
    return { width: maxW, height: maxH };
  }
  const aspect = dims.aspect; // width / height
  
  let targetW = maxW;
  let targetH = Math.round(maxW / aspect);
  
  if (targetH > maxH) {
    targetH = maxH;
    targetW = Math.round(maxH * aspect);
  }
  
  return { width: targetW, height: targetH };
}

// Calculate exact fractional ExcelJS col and row coordinates to center an image of (imgW, imgH) inside cell range (startCol..endCol, startRow..endRow)
function getCenteredPosition(startColIdx, endColIdx, startRowIdx, endRowIdx, imgW, imgH, sheet) {
  let totalColPx = 0;
  const colPxList = [];
  for (let c = startColIdx; c <= endColIdx; c++) {
    const colObj = sheet.getColumn(c);
    const w = (colObj && colObj.width) ? colObj.width : 10;
    const px = Math.round(w * 8); // ~8px per column width unit
    colPxList.push(px);
    totalColPx += px;
  }

  let totalRowPx = 0;
  const rowPxList = [];
  for (let r = startRowIdx; r <= endRowIdx; r++) {
    const rObj = sheet.getRow(r);
    const h = (rObj && rObj.height) ? rObj.height : 20;
    const px = Math.round(h * 1.33); // ~1.33px per row pt
    rowPxList.push(px);
    totalRowPx += px;
  }

  const leftMarginPx = Math.max(0, (totalColPx - imgW) / 2);
  const topMarginPx = Math.max(0, (totalRowPx - imgH) / 2);

  let accumW = 0;
  let colFrac = startColIdx - 1; // 0-based
  for (let i = 0; i < colPxList.length; i++) {
    const p = colPxList[i];
    if (accumW + p >= leftMarginPx) {
      const rem = leftMarginPx - accumW;
      colFrac = (startColIdx - 1) + i + (rem / p);
      break;
    }
    accumW += p;
  }

  let accumH = 0;
  let rowFrac = startRowIdx - 1; // 0-based
  for (let i = 0; i < rowPxList.length; i++) {
    const p = rowPxList[i];
    if (accumH + p >= topMarginPx) {
      const rem = topMarginPx - accumH;
      rowFrac = (startRowIdx - 1) + i + (rem / p);
      break;
    }
    accumH += p;
  }

  return { col: colFrac, row: rowFrac };
}

// Convert numeric amount into Indian Rupees in words (Lakhs, Crores, etc.)
function numberToIndianRupeesWords(amount) {
  const num = Math.round((parseFloat(amount) || 0) * 100) / 100;
  if (num === 0) return 'Indian Rupees Zero Only';

  const isNegative = num < 0;
  const absNum = Math.abs(num);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];

  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  function convertGroup(n) {
    let str = '';
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '') + ' ';
    } else if (n > 0) {
      str += ones[n] + ' ';
    }
    return str.trim();
  }

  const integerPart = Math.floor(absNum);
  const decimalPart = Math.round((absNum - integerPart) * 100);

  const crore = Math.floor(integerPart / 10000000);
  let remainder = integerPart % 10000000;

  const lakh = Math.floor(remainder / 100000);
  remainder = remainder % 100000;

  const thousand = Math.floor(remainder / 1000);
  remainder = remainder % 1000;

  let result = '';

  if (crore > 0) {
    result += convertGroup(crore) + ' Crore ';
  }
  if (lakh > 0) {
    result += convertGroup(lakh) + ' Lakh ';
  }
  if (thousand > 0) {
    result += convertGroup(thousand) + ' Thousand ';
  }
  if (remainder > 0) {
    result += convertGroup(remainder) + ' ';
  }

  result = result.trim();
  if (!result) {
    result = 'Zero';
  }

  let finalWords = `${isNegative ? 'Minus ' : ''}Indian Rupees ${result}`;
  if (decimalPart > 0) {
    const paiseWords = convertGroup(decimalPart);
    finalWords += ` and ${paiseWords} Paise`;
  }
  finalWords += ' Only';

  return finalWords.replace(/\s+/g, ' ');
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
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (PNG, JPG, JPEG, WEBP, GIF, SVG) are allowed.'));
    }
  }
});

// Image Upload Endpoint (handles categorized visual proofs with clean error handling)
router.post('/upload', (req, res) => {
  upload.single('mockup')(req, res, (err) => {
    if (err) {
      console.error("Multer upload error:", err);
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'File size exceeds maximum 25MB limit.' });
        }
        return res.status(400).json({ error: `Upload error: ${err.message}` });
      }
      return res.status(400).json({ error: err.message || 'Image upload failed.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded.' });
    }

    const category = req.body.category || 'signage';
    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ imageUrl, category, filename: req.file.filename });
  });
});

// Excel Export Endpoint (.xlsx)
router.post('/excel', async (req, res) => {
  try {
    const data = req.body;
    const isQuotation = (data.documentFormat || 'quotation') === 'quotation';
    const roundedTotal = data.rounded_total || Math.round(data.grand_total || 0);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'INTEREXT PVT. LTD.';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(isQuotation ? 'QUOTATION' : 'BOQ ESTIMATE');

    if (isQuotation) {
      // --- FORMAT 1: OFFICIAL CLIENT QUOTATION EXCEL (EXACT MATCH FOR USER SCREENSHOT) ---
      sheet.columns = [
        { width: 7 },   // A - Sl No
        { width: 62 },  // B - Description
        { width: 9 },   // C - Units
        { width: 11 },  // D - Quantity
        { width: 13 },  // E - Rate
        { width: 15 },  // F - Amount
        { width: 2 }    // G - Far Right Accent Strip
      ];

      // 1. Header Company Info Block with Far Right Black/Orange Accent Strip
      sheet.mergeCells('A1:B2');
      sheet.getRow(1).height = 26;
      sheet.getRow(2).height = 26;

      const logoBuf = getImageBuffer(path.join(__dirname, '../uploads/interext-logo.png')) ||
                      getImageBuffer(path.join(__dirname, '../../client/public/interext-logo.png'));
      if (logoBuf) {
        const logoId = workbook.addImage({ buffer: logoBuf, extension: 'png' });
        const dim = getScaledDimensions(logoBuf, 160, 48);
        sheet.addImage(logoId, {
          tl: { col: 0.1, row: 0.1 },
          ext: dim
        });
      }

      sheet.mergeCells('C1:F2');
      const addressCell = sheet.getCell('C1');
      addressCell.value = 'Vengallor – Kolani Bypass Road, Manakkad P.O.\nThodupuzha, Idukki District, Kerala Pin: 685608\n📱 +91 4862 225 915  📱 +91 9562 112 224\n🌐 www.interext.in  ✉️ info@interext.in';
      addressCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF000000' } };
      addressCell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };

      // Far Right Edge Accent Strip (Top Black G1, Bottom Orange G2)
      sheet.getCell('G1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF000000' } };
      sheet.getCell('G2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEA580C' } };

      sheet.addRow([]); // Blank Row 3

      // 2. PEACH QUOTATION BANNER (#F5D0A9) WITH SOLID BLACK BORDERS
      sheet.mergeCells('A4:F4');
      sheet.getRow(4).height = 24;
      const bannerCell = sheet.getCell('A4');
      bannerCell.value = 'QUOTATION';
      bannerCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
      bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5D0A9' } };
      bannerCell.alignment = { horizontal: 'center', vertical: 'middle' };
      
      ['A4', 'B4', 'C4', 'D4', 'E4', 'F4'].forEach((cCell, cIdx) => {
        sheet.getCell(cCell).border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          left: cIdx === 0 ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
          right: cIdx === 5 ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
        };
      });

      sheet.addRow([]); // Blank Row 5

      // 3. CLIENT & SITE METADATA BLOCK (Rows 6-8)
      sheet.getRow(6).height = 19;
      sheet.getRow(7).height = 19;
      sheet.getRow(8).height = 19;

      sheet.mergeCells('B6:C6');
      sheet.mergeCells('E6:F6');
      sheet.mergeCells('B7:C7');
      sheet.mergeCells('E7:F7');
      sheet.mergeCells('B8:C8');
      sheet.mergeCells('E8:F8');

      sheet.getCell('A6').value = 'CLIENT NAME : ';
      sheet.getCell('B6').value = (data.client_name || 'SIGNATURE FOAM').toUpperCase();
      sheet.getCell('D6').value = 'DATE : ';
      sheet.getCell('E6').value = data.quote_date || '2026–08–11';

      sheet.getCell('A7').value = 'SITE ADDRESS : ';
      sheet.getCell('B7').value = (data.site_address || data.place || 'MAIN ROAD, KALAYANTHANI JUNCTION').toUpperCase();
      sheet.getCell('D7').value = 'SITE ID : ';
      sheet.getCell('E7').value = `IEPL/26–27/${String(data.quote_id || '253').split('-').pop()}`;

      sheet.getCell('A8').value = '';
      sheet.getCell('B8').value = '';
      sheet.getCell('D8').value = 'Quot No : ';
      sheet.getCell('E8').value = String(data.quote_id || '253').split('-').pop();

      sheet.getCell('A6').alignment = { horizontal: 'left', vertical: 'middle' };
      sheet.getCell('B6').alignment = { horizontal: 'left', vertical: 'middle' };
      sheet.getCell('D6').alignment = { horizontal: 'right', vertical: 'middle' };
      sheet.getCell('E6').alignment = { horizontal: 'right', vertical: 'middle' };

      sheet.getCell('A7').alignment = { horizontal: 'left', vertical: 'middle' };
      sheet.getCell('B7').alignment = { horizontal: 'left', vertical: 'middle' };
      sheet.getCell('D7').alignment = { horizontal: 'right', vertical: 'middle' };
      sheet.getCell('E7').alignment = { horizontal: 'right', vertical: 'middle' };

      sheet.getCell('D8').alignment = { horizontal: 'right', vertical: 'middle' };
      sheet.getCell('E8').alignment = { horizontal: 'right', vertical: 'middle' };

      for (let r = 6; r <= 8; r++) {
        sheet.getCell(`A${r}`).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } };
        sheet.getCell(`B${r}`).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
        sheet.getCell(`D${r}`).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } };
        sheet.getCell(`E${r}`).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };

        ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
          sheet.getCell(`${c}${r}`).border = {
            bottom: r === 8 ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
          };
        });
      }

      sheet.addRow([]); // Blank Row 9

      // 4. MAIN SPECIFICATIONS TABLE HEADER (#0F2C59 Navy)
      sheet.getRow(10).height = 22;
      const thRow = sheet.getRow(10);
      thRow.values = ['Sl No', 'Description', 'Units', 'Quantity', 'Rate', 'Amount'];
      thRow.eachCell((cell) => {
        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2C59' } };
        cell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FF000000' } }, left: { style: 'thin', color: { argb: 'FF000000' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };
      });
      thRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      thRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
      thRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
      thRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
      thRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
      thRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

      // Multi-Product Specifications List or Single Product Fallback
      const productList = (Array.isArray(data.products) && data.products.length > 0)
        ? data.products
        : [{
            title: data.project_name || 'Product 1',
            specification: (data.material_items && data.material_items[0])
              ? `Size: ${data.material_items[0].description || `${data.material_items[0].width || 80}" x ${data.material_items[0].height || 190}"`}`
              : '',
            rounded_total: roundedTotal,
            images: data.images
          }];

      productList.forEach((p, pIdx) => {
        const pTitle = (p.title || `Product ${pIdx + 1}`).toUpperCase();
        const pRate = p.rounded_total || 0;

        const itemRow = sheet.addRow([
          pIdx + 1,
          pTitle,
          'LS',
          1,
          pRate,
          `${pRate.toLocaleString()}.00`
        ]);
        itemRow.height = 28;

        itemRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        itemRow.getCell(2).alignment = { wrapText: true, vertical: 'middle', horizontal: 'left' };
        itemRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        itemRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        itemRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
        itemRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

        itemRow.eachCell((cell) => {
          cell.font = { name: 'Calibri', size: 9 };
          cell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FF000000' } }, left: { style: 'thin', color: { argb: 'FF000000' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };
        });
        itemRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true };
        itemRow.getCell(2).font = { name: 'Calibri', size: 9.5, bold: true };
        itemRow.getCell(3).font = { name: 'Calibri', size: 9.5, bold: true };
        itemRow.getCell(4).font = { name: 'Calibri', size: 9.5, bold: true };
        itemRow.getCell(5).font = { name: 'Calibri', size: 9.5, bold: true };
        itemRow.getCell(6).font = { name: 'Calibri', size: 10, bold: true };
      });

      // Calculate Subtotal, GST, Custom Adjustments, and Total
      const subtotalAmount = (Array.isArray(data.products) && data.products.length > 0)
        ? data.products.reduce((sum, p) => sum + (parseFloat(p.amount !== undefined ? p.amount : p.rounded_total) || 0), 0)
        : roundedTotal;

      const isTaxEnabled = data.include_tax !== false && data.tax_enabled !== false && !data.hide_tax && (data.gst_percent !== 0 && data.gst_percent !== '0');
      const gstPercent = data.gst_percent !== undefined ? parseFloat(data.gst_percent) : 18;
      const gstAmount = !isTaxEnabled
        ? 0
        : (data.gst_amount !== undefined && data._customGstAmount
            ? parseFloat(data.gst_amount)
            : Math.round(subtotalAmount * (gstPercent / 100)));

      const taxPrefix = data.tax_prefix || 'ADD';
      const taxLabel = data.tax_label || 'GST';
      const showSubtotal = data.show_subtotal !== false;
      const subtotalLabel = data.subtotal_label || 'TOTAL AMOUNT';
      const grandTotalLabel = data.grand_total_label || (isTaxEnabled ? 'TOTAL AMOUNT (INCLUDING GST)' : 'TOTAL AMOUNT');

      const customAdjustments = Array.isArray(data.custom_adjustments) ? data.custom_adjustments : [];
      const adjustmentsTotal = customAdjustments.reduce((sum, adj) => {
        const amt = parseFloat(adj.amount) || 0;
        return adj.type === 'subtract' ? sum - amt : sum + amt;
      }, 0);

      const totalWithGst = subtotalAmount + gstAmount + adjustmentsTotal;

      // 5. TOTAL AMOUNT (SUBTOTAL) ROW
      if (showSubtotal) {
        const subtotalRow = sheet.addRow([subtotalLabel, '', '', '', '', `${subtotalAmount.toLocaleString()}.00`]);
        subtotalRow.height = 22;
        const subtotalRowNum = subtotalRow.number;
        sheet.mergeCells(`A${subtotalRowNum}:E${subtotalRowNum}`);

        const subtotalLabelCell = sheet.getCell(`A${subtotalRowNum}`);
        subtotalLabelCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        subtotalLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        subtotalLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };
        subtotalLabelCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FF000000' } } };

        const subtotalValCell = sheet.getCell(`F${subtotalRowNum}`);
        subtotalValCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        subtotalValCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        subtotalValCell.alignment = { horizontal: 'right', vertical: 'middle' };
        subtotalValCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };
      }

      // 5B. ADD GST ROW
      if (isTaxEnabled) {
        const gstRow = sheet.addRow([`${taxPrefix} ${gstPercent}% ${taxLabel}`, '', '', '', '', `${gstAmount.toLocaleString()}.00`]);
        gstRow.height = 20;
        const gstRowNum = gstRow.number;
        sheet.mergeCells(`A${gstRowNum}:E${gstRowNum}`);
        const gstNoteCell = sheet.getCell(`A${gstRowNum}`);
        gstNoteCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF334155' } };
        gstNoteCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        gstNoteCell.alignment = { horizontal: 'left', vertical: 'middle' };
        gstNoteCell.border = { bottom: { style: 'thin', color: { argb: 'FF000000' } }, left: { style: 'thin', color: { argb: 'FF000000' } } };

        const gstBadgeCell = sheet.getCell(`F${gstRowNum}`);
        gstBadgeCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF334155' } };
        gstBadgeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        gstBadgeCell.alignment = { horizontal: 'right', vertical: 'middle' };
        gstBadgeCell.border = { bottom: { style: 'thin', color: { argb: 'FF000000' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };
      }

      // 5B-2. CUSTOM ADJUSTMENTS (DISCOUNTS / EXTRA CHARGES)
      customAdjustments.forEach(adj => {
        const amt = parseFloat(adj.amount) || 0;
        const sign = adj.type === 'subtract' ? '-' : '+';
        const adjRow = sheet.addRow([`${adj.label} ${adj.type === 'subtract' ? '(Discount)' : '(Extra Charge)'}`, '', '', '', '', `${sign}${amt.toLocaleString()}.00`]);
        adjRow.height = 20;
        const adjRowNum = adjRow.number;
        sheet.mergeCells(`A${adjRowNum}:E${adjRowNum}`);
        const adjLabelCell = sheet.getCell(`A${adjRowNum}`);
        adjLabelCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF334155' } };
        adjLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDF2F8' } };
        adjLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };
        adjLabelCell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FF000000' } } };

        const adjValCell = sheet.getCell(`F${adjRowNum}`);
        adjValCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF334155' } };
        adjValCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDF2F8' } };
        adjValCell.alignment = { horizontal: 'right', vertical: 'middle' };
        adjValCell.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };
      });

      // 5C. DARK PURPLE TOTAL AMOUNT ROW (#6B21A8)
      const gtRow = sheet.addRow([grandTotalLabel, '', '', '', '', `${totalWithGst.toLocaleString()}.00`]);
      gtRow.height = 24;
      const gtRowNum = gtRow.number;
      sheet.mergeCells(`A${gtRowNum}:E${gtRowNum}`);

      const gtLabelCell = sheet.getCell(`A${gtRowNum}`);
      gtLabelCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
      gtLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6B21A8' } };
      gtLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };
      gtLabelCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FF000000' } }, left: { style: 'thin', color: { argb: 'FF000000' } } };

      const gtValCell = sheet.getCell(`F${gtRowNum}`);
      gtValCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      gtValCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6B21A8' } };
      gtValCell.alignment = { horizontal: 'right', vertical: 'middle' };
      gtValCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FF000000' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };

      // 5D. TOTAL AMOUNT IN WORDS
      const wordsLabel = data.amount_in_words_label || 'Total Amount in Words:';
      const amountInWords = data.amount_in_words || numberToIndianRupeesWords(totalWithGst);
      const wordsRow = sheet.addRow([`${wordsLabel} ${amountInWords}`, '', '', '', '', '']);
      wordsRow.height = 24;
      const wordsRowNum = wordsRow.number;
      sheet.mergeCells(`A${wordsRowNum}:F${wordsRowNum}`);
      const wordsCell = sheet.getCell(`A${wordsRowNum}`);
      wordsCell.font = { name: 'Calibri', size: 9.5, bold: true, italic: true, color: { argb: 'FF3B0764' } };
      wordsCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF5FF' } };
      wordsCell.alignment = { horizontal: 'left', vertical: 'middle' };
      wordsCell.border = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } }
      };

      sheet.addRow([]); // Blank Row

      // 6. LIGHT BLUE TERMS & CONDITIONS (#93C5FD)
      const termsHeaderRow = sheet.addRow(['TERMS & CONDITIONS', '', '', '', '', '']);
      termsHeaderRow.height = 20;
      const termsRowNum = termsHeaderRow.number;
      sheet.mergeCells(`A${termsRowNum}:F${termsRowNum}`);
      const termsHeaderCell = sheet.getCell(`A${termsRowNum}`);
      termsHeaderCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
      termsHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF93C5FD' } };
      termsHeaderCell.alignment = { horizontal: 'center', vertical: 'middle' };
      termsHeaderCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FF000000' } }, left: { style: 'thin', color: { argb: 'FF000000' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };

      const defaultTerms = [
        "The above mentioned rate is exclusive of all taxes.",
        "Any additional work, change in the specification, area, scope etc. shall be mutually discussed and agreed.",
        "Purchase Order/ Work Order to be issued before the commencement of the works.",
        "80% of the BOQ value as advance, to be released along with the Purchase Order/ Work Order. Balance 20% to be released immediately after the site erection.",
        "Payments to be transferred to:- Account # 125003970057 , IFSC Code- CNRB0000722, Canara Bank Thodupuzha.",
        "Unloading Charges for trade union persons needs to be settled directly by Client."
      ];

      defaultTerms.forEach((term, idx) => {
        const tRow = sheet.addRow([idx + 1, term, '', '', '', '']);
        tRow.height = 18;
        const r = tRow.number;
        sheet.mergeCells(`B${r}:F${r}`);

        sheet.getCell(`A${r}`).font = { name: 'Calibri', size: 9, bold: true };
        sheet.getCell(`A${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
        sheet.getCell(`B${r}`).font = { name: 'Calibri', size: 9 };
        sheet.getCell(`B${r}`).alignment = { vertical: 'middle', horizontal: 'left' };

        ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
          sheet.getCell(`${c}${r}`).border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
            right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
          };
        });
      });

      // 7. Embed Visual Design Proofs for Products
      productList.forEach((prod, pIdx) => {
        const signageImg = prod.images?.signage || (pIdx === 0 ? (data.images?.signage || data.mockup_image) : null);
        const signageBuf = getImageBuffer(signageImg);
        if (signageBuf) {
          sheet.addRow([]);
          const proofTitleRow = sheet.addRow([`Item ${pIdx + 1}: ${prod.title || 'Product'} — Design Proof`, '', '', '', '', '']);
          sheet.mergeCells(`A${proofTitleRow.number}:F${proofTitleRow.number}`);
          proofTitleRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2C59' } };
          proofTitleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

          const imgId = workbook.addImage({
            buffer: signageBuf,
            extension: 'png'
          });
          const dim = getScaledDimensions(signageBuf, 360, 210);
          sheet.addImage(imgId, {
            tl: { col: 1, row: proofTitleRow.number + 0.2 },
            ext: dim
          });
        }
      });

    } else {
      // --- FORMAT 2: BOQ ESTIMATE FORMAT (EXACT MATCH FOR MOCKUP LAYOUT) ---
      
      // Set Column Widths for Spacious, Un-congested Layout
      sheet.columns = [
        { width: 8 },   // A - SL NO
        { width: 32 },  // B - ITEM
        { width: 12 },  // C - SIZE
        { width: 8 },   // D - UNIT
        { width: 8 },   // E - QTY
        { width: 12 },  // F - RATE
        { width: 16 },  // G - AMOUNT
        { width: 10 },  // H - CAD Diagram Col 1
        { width: 10 },  // I - CAD Diagram Col 2
        { width: 10 },  // J - CAD Diagram Col 3
        { width: 10 },  // K - CAD Diagram Col 4
        { width: 10 },  // L - CAD Diagram Col 5
        { width: 10 }   // M - CAD Diagram Col 6
      ];

      // 1. Row 1: Top Image Banners - SIGNAGE DETAILS (A1:E1), DAY VIEW (F1:I1), NIGHT VIEW (J1:M1)
      sheet.mergeCells('A1:E1');
      sheet.getRow(1).height = 24;
      const sigBanner = sheet.getCell('A1');
      sigBanner.value = 'SIGNAGE DETAILS';
      sigBanner.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
      sigBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9F99D' } };
      sigBanner.alignment = { horizontal: 'center', vertical: 'middle' };

      sheet.mergeCells('F1:I1');
      const dayBanner = sheet.getCell('F1');
      dayBanner.value = 'DAY VIEW';
      dayBanner.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
      dayBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      dayBanner.alignment = { horizontal: 'center', vertical: 'middle' };

      sheet.mergeCells('J1:M1');
      const nightBanner = sheet.getCell('J1');
      nightBanner.value = 'NIGHT VIEW';
      nightBanner.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
      nightBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      nightBanner.alignment = { horizontal: 'center', vertical: 'middle' };

      // Set Row Heights 2 to 9 for Top Proof Image Area (Comfortable padding)
      for (let r = 2; r <= 9; r++) {
        sheet.getRow(r).height = 22;
      }

      // Embed Top Proof Images inside their respective merged cell boxes (Rows 2 to 9) perfectly sized with comfortable margins & 100% native aspect ratio preserved
      const sigBuf = getImageBuffer(data.images?.signage || data.mockup_image);
      if (sigBuf) {
        const id = workbook.addImage({ buffer: sigBuf, extension: 'png' });
        const dim = getScaledDimensions(sigBuf, 400, 165);
        const pos = getCenteredPosition(1, 5, 2, 9, dim.width, dim.height, sheet);
        sheet.addImage(id, { tl: pos, ext: dim });
      }

      const dayBuf = getImageBuffer(data.images?.day_view);
      if (dayBuf) {
        const id = workbook.addImage({ buffer: dayBuf, extension: 'png' });
        const dim = getScaledDimensions(dayBuf, 280, 165);
        const pos = getCenteredPosition(6, 9, 2, 9, dim.width, dim.height, sheet);
        sheet.addImage(id, { tl: pos, ext: dim });
      }

      const nightBuf = getImageBuffer(data.images?.night_view);
      if (nightBuf) {
        const id = workbook.addImage({ buffer: nightBuf, extension: 'png' });
        const dim = getScaledDimensions(nightBuf, 240, 165);
        const pos = getCenteredPosition(10, 13, 2, 9, dim.width, dim.height, sheet);
        sheet.addImage(id, { tl: pos, ext: dim });
      }

      // 2. Rows 10 to 12: Light Green Metadata Block (#D1E7DD) spanning Columns A to G
      const metaEntries = [
        { label1: `Client : ${data.client_name || 'Signature Foam'}`, label2: `Date : ${data.quote_date || '2026-08-11'}` },
        { label1: `Contact : ${data.contact_number || '+91 98470 12345'}`, label2: `Designer : ${data.designer_name || 'Abhishek'}` },
        { label1: `Place : ${data.place || 'Kalayanthani'}`, label2: `Estimator : ${data.estimator_name || '-'}` }
      ];

      metaEntries.forEach((entry, idx) => {
        const rNum = idx + 10;
        sheet.getRow(rNum).height = 20;

        sheet.mergeCells(`A${rNum}:C${rNum}`);
        sheet.mergeCells(`D${rNum}:G${rNum}`);

        const cA = sheet.getCell(`A${rNum}`);
        const cD = sheet.getCell(`D${rNum}`);

        cA.value = entry.label1;
        cD.value = entry.label2;

        for (let col = 1; col <= 7; col++) {
          const colLetter = String.fromCharCode(64 + col);
          const cell = sheet.getCell(`${colLetter}${rNum}`);
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1E7DD' } };
          cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }
      });

      sheet.getRow(13).height = 6; // Small spacer row

      // 3. Row 14: Main Table Header (Cols A-G) & Material Consumption Header (Cols H-M)
      sheet.getRow(14).height = 24;
      const boqHeaders = ['SL NO', 'ITEM', 'SIZE', 'UNIT', 'QTY', 'RATE', 'AMOUNT'];
      boqHeaders.forEach((h, idx) => {
        const colLetter = String.fromCharCode(65 + idx);
        const cell = sheet.getCell(`${colLetter}14`);
        cell.value = h;
        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9D5FF' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'thin' }, right: { style: 'thin' } };
      });

      sheet.mergeCells('H14:M14');
      const cadHead = sheet.getCell('H14');
      cadHead.value = 'MATERIAL CONSUMPTION IMAGE';
      cadHead.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF000000' } };
      cadHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      cadHead.alignment = { horizontal: 'center', vertical: 'middle' };
      cadHead.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'thin' }, right: { style: 'thin' } };

      // 4. Material BOQ Rows (Starting at Row 15)
      let currRow = 15;
      let mIdx = 1;
      (data.material_items || []).forEach(item => {
        const sz = item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '-');
        const r = sheet.getRow(currRow);
        r.height = 20;
        r.getCell(1).value = mIdx++;
        r.getCell(2).value = item.name;
        r.getCell(3).value = sz;
        r.getCell(4).value = item.unit || 'SQFT';
        r.getCell(5).value = item.sqft || 0;
        r.getCell(6).value = item.rate || 0;
        r.getCell(7).value = item.total || 0;

        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
        r.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };

        for (let col = 1; col <= 7; col++) {
          const cell = r.getCell(col);
          cell.font = { name: 'Calibri', size: 9.5 };
          cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        }
        currRow++;
      });

      // Continuous Labour & Other Charges Rows (N+1, N+2, ...)
      const expMap = {
        cnc: 'CNC Cutting Charge',
        bending: 'Channel Bending Charge',
        labor: 'Production Labour',
        erection: 'Erection Labour',
        cnc_cutting_charge: 'CNC Cutting Charge',
        channel_bending_charge: 'Channel Bending Charge',
        production_labour: 'Production Labour',
        erection_labour: 'Erection Labour',
        transportation_charges: 'Transportation Charges',
        transport: 'Transportation & Freight',
        recce: 'Site Visit & Recce'
      };

      let currentSlNo = (data.material_items || []).length + 1;
      let expensesSubtotal = 0;
      const defaultExpUnits = {
        cnc: 'Sq.Ft',
        cnc_cutting_charge: 'Sq.Ft',
        bending: 'Mtr',
        channel_bending_charge: 'Mtr',
        labor: 'LS',
        production_labour: 'LS',
        erection: 'LS',
        erection_labour: 'LS',
        transport: 'Km',
        transportation_charges: 'Km',
        recce: 'LS',
        sampling: 'Job'
      };

      if (Array.isArray(data.expenses)) {
        data.expenses.forEach(item => {
          const val = typeof item === 'object' && item !== null ? parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || 0 : parseFloat(item) || 0;
          if (val > 0) {
            expensesSubtotal += val;
            const r = sheet.getRow(currRow);
            r.height = 20;
            const name = (typeof item === 'object' && item !== null) ? (item.name || item.title || 'Labour Charge') : 'Labour Charge';
            const defaultU = defaultExpUnits[item.key] || defaultExpUnits[name.toLowerCase().replace(/[^a-z0-9]/g, '_')] || 'Job';
            const unit = (typeof item === 'object' && item !== null && item.unit && item.unit !== 'Job') ? item.unit : defaultU;
            r.getCell(1).value = currentSlNo++;
            r.getCell(2).value = name;
            r.getCell(3).value = (typeof item === 'object' && item !== null) ? (item.size || '-') : '-';
            r.getCell(4).value = unit;
            r.getCell(5).value = (typeof item === 'object' && item !== null && item.qty !== undefined) ? item.qty : 1;
            r.getCell(6).value = (typeof item === 'object' && item !== null && item.rate !== undefined) ? item.rate : val;
            r.getCell(7).value = val;
            r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
            r.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
            r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
            for (let col = 1; col <= 7; col++) {
              const colLetter = String.fromCharCode(64 + col);
              const c = sheet.getCell(`${colLetter}${currRow}`);
              c.font = { name: 'Calibri', size: 9.5 };
              c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            }
            currRow++;
          }
        });
      } else if (data.expenses && typeof data.expenses === 'object') {
        Object.entries(data.expenses).forEach(([k, valRaw]) => {
          const isObj = typeof valRaw === 'object' && valRaw !== null;
          const val = isObj ? (parseFloat(valRaw.amount !== undefined ? valRaw.amount : (valRaw.cost !== undefined ? valRaw.cost : valRaw.total)) || 0) : (parseFloat(valRaw) || 0);
          if (val > 0) {
            expensesSubtotal += val;
            const r = sheet.getRow(currRow);
            r.height = 20;
            const defaultU = defaultExpUnits[k] || 'Job';
            const unit = (isObj && valRaw.unit && valRaw.unit !== 'Job') ? valRaw.unit : defaultU;
            r.getCell(1).value = currentSlNo++;
            r.getCell(2).value = isObj ? (valRaw.name || expMap[k] || k) : (expMap[k] || k.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '));
            r.getCell(3).value = isObj ? (valRaw.size || '-') : '-';
            r.getCell(4).value = unit;
            r.getCell(5).value = (isObj && valRaw.qty !== undefined) ? valRaw.qty : 1;
            r.getCell(6).value = (isObj && valRaw.rate !== undefined) ? valRaw.rate : val;
            r.getCell(7).value = val;
            r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
            r.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
            r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
            r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
            for (let col = 1; col <= 7; col++) {
              const colLetter = String.fromCharCode(64 + col);
              const c = sheet.getCell(`${colLetter}${currRow}`);
              c.font = { name: 'Calibri', size: 9.5 };
              c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            }
            currRow++;
          }
        });
      }

      // Single Unified Sub-Total Row (Orange #FDBA74)
      const combinedSubtotal = (data.material_total || 0) + (data.expenses_total || expensesSubtotal);
      const totRow = sheet.getRow(currRow);
      totRow.height = 22;
      sheet.mergeCells(`A${currRow}:E${currRow}`);
      totRow.getCell(6).value = 'TOTAL';
      totRow.getCell(7).value = combinedSubtotal;
      totRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let col = 1; col <= 7; col++) {
        const colLetter = String.fromCharCode(64 + col);
        const c = sheet.getCell(`${colLetter}${currRow}`);
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDBA74' } };
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF000000' } };
        c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      }
      currRow++;

      // 1. Design Charges, Site Visit, Recce, Sampling Charges, Transportation (15%)
      const baseForMargin = combinedSubtotal;
      const profitP = data.profit_percent !== undefined ? parseFloat(data.profit_percent) : 40;
      const dtP = data.design_transport_percent !== undefined ? data.design_transport_percent : (profitP === 40 ? 15 : Number((profitP * (15 / 40)).toFixed(2)));
      const scP = data.service_charge_percent !== undefined ? data.service_charge_percent : (profitP === 40 ? 25 : Number((profitP * (25 / 40)).toFixed(2)));
      const dtAmount = data.design_transport_amount !== undefined ? data.design_transport_amount : Number(((baseForMargin * dtP) / 100).toFixed(2));
      const scAmount = data.service_charge_amount !== undefined ? data.service_charge_amount : Number(((baseForMargin * scP) / 100).toFixed(2));

      // Row 1: Design & Operational Charges
      const dtRow = sheet.getRow(currRow);
      dtRow.height = 22;
      sheet.mergeCells(`A${currRow}:E${currRow}`);
      dtRow.getCell(1).value = 'Design Charges, Site Visit, Recce, Sampling Charges';
      dtRow.getCell(6).value = `${dtP}%`;
      dtRow.getCell(7).value = dtAmount;
      dtRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
      dtRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
      dtRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let col = 1; col <= 7; col++) {
        const colLetter = String.fromCharCode(64 + col);
        const c = sheet.getCell(`${colLetter}${currRow}`);
        c.font = { name: 'Calibri', size: 8.5 };
        c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      }
      currRow++;

      // Row 2: Service Charge
      const scRow = sheet.getRow(currRow);
      scRow.height = 22;
      sheet.mergeCells(`A${currRow}:E${currRow}`);
      scRow.getCell(1).value = 'Service Charge';
      scRow.getCell(6).value = `${scP}%`;
      scRow.getCell(7).value = scAmount;
      scRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
      scRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
      scRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let col = 1; col <= 7; col++) {
        const colLetter = String.fromCharCode(64 + col);
        const c = sheet.getCell(`${colLetter}${currRow}`);
        c.font = { name: 'Calibri', size: 8.5 };
        c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      }
      currRow++;

      const totalAmountRow = sheet.getRow(currRow);
      totalAmountRow.height = 24;
      sheet.mergeCells(`A${currRow}:F${currRow}`);
      totalAmountRow.getCell(1).value = 'TOTAL AMOUNT';
      totalAmountRow.getCell(7).value = data.pre_tax_total || 0;
      totalAmountRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
      totalAmountRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let col = 1; col <= 7; col++) {
        const colLetter = String.fromCharCode(64 + col);
        const c = sheet.getCell(`${colLetter}${currRow}`);
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4ADE80' } };
        c.font = { name: 'Calibri', size: 10.5, bold: true };
        c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      }
      currRow++;

      const yellowRow = sheet.getRow(currRow);
      yellowRow.height = 26;
      sheet.mergeCells(`A${currRow}:F${currRow}`);
      yellowRow.getCell(1).value = 'FINAL ROUNDED QUOTED AMOUNT';
      yellowRow.getCell(7).value = roundedTotal;
      yellowRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
      yellowRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let col = 1; col <= 7; col++) {
        const colLetter = String.fromCharCode(64 + col);
        const c = sheet.getCell(`${colLetter}${currRow}`);
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
        c.font = { name: 'Calibri', size: 11, bold: true };
        c.border = { top: { style: 'medium' }, bottom: { style: 'medium' }, left: { style: 'thin' }, right: { style: 'thin' } };
      }
      yellowRow.getCell(7).font = { name: 'Calibri', size: 13, bold: true };

      // Embed Material Consumption CAD Diagrams neatly stacked under H14:M14 Header (significantly enlarged & centered)
      if (data.images?.consumption && Array.isArray(data.images.consumption)) {
        // Dedicated row blocks for CAD diagrams to prevent overlapping financial summary rows:
        // Diagram 1: Rows 15 to 21
        // Diagram 2: Rows 22 to 31
        // Diagram 3: Rows 32 to 50
        const cadRowRanges = [
          { startR: 15, endR: 21, maxW: 460, maxH: 180 },
          { startR: 22, endR: 31, maxW: 460, maxH: 240 },
          { startR: 32, endR: 50, maxW: 460, maxH: 380 }
        ];

        data.images.consumption.forEach((cadUrl, idx) => {
          const cadBuf = getImageBuffer(cadUrl);
          if (cadBuf) {
            const cadId = workbook.addImage({ buffer: cadBuf, extension: 'png' });
            const rangeConfig = cadRowRanges[idx] || {
              startR: 15 + idx * 12,
              endR: 26 + idx * 12,
              maxW: 460,
              maxH: 260
            };
            const dim = getScaledDimensions(cadBuf, rangeConfig.maxW, rangeConfig.maxH);
            const pos = getCenteredPosition(8, 13, rangeConfig.startR, rangeConfig.endR, dim.width, dim.height, sheet);
            sheet.addImage(cadId, { tl: pos, ext: dim });
          }
        });
      }
    }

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
    const isQuotation = (data.documentFormat || 'quotation') === 'quotation';
    const roundedTotal = data.rounded_total || Math.round(data.grand_total || 0);

    const docChildren = [];

    if (isQuotation) {
      // 1. Header Company Info Block (Clean borderless header table)
      const logoBuf = getImageBuffer(path.join(__dirname, '../uploads/interext-logo.png')) ||
                      getImageBuffer(path.join(__dirname, '../../client/public/interext-logo.png'));

      const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
      const noBordersObj = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder };

      const logoCell = new TableCell({
        width: { size: 3500, type: WidthType.DXA },
        rowSpan: 2,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        borders: noBordersObj,
        children: [
          logoBuf ? new Paragraph({
            children: [new ImageRun({ data: logoBuf, transformation: { width: 175, height: 48 } })],
            alignment: AlignmentType.LEFT,
            spaceAfter: 0
          }) : new Paragraph({
            children: [new TextRun({ text: 'INTEREXT PVT. LTD.', bold: true, size: 24, color: '000000', noProof: true })],
            alignment: AlignmentType.LEFT,
            spaceAfter: 0
          })
        ]
      });

      const addressCell = new TableCell({
        width: { size: 6300, type: WidthType.DXA },
        rowSpan: 2,
        margins: { top: 0, bottom: 0, left: 0, right: 100 },
        borders: noBordersObj,
        children: [
          new Paragraph({
            children: [new TextRun({ text: 'Vengallor – Kolani Bypass Road, Manakkad P.O.', bold: true, size: 15, color: '000000', noProof: true })],
            alignment: AlignmentType.RIGHT,
            spaceAfter: 10
          }),
          new Paragraph({
            children: [new TextRun({ text: 'Thodupuzha, Idukki District, Kerala Pin: 685608', size: 14, color: '475569', noProof: true })],
            alignment: AlignmentType.RIGHT,
            spaceAfter: 10
          }),
          new Paragraph({
            children: [new TextRun({ text: '📱 +91 4862 225 915  📱 +91 9562 112 224', size: 13, color: '334155', noProof: true })],
            alignment: AlignmentType.RIGHT,
            spaceAfter: 10
          }),
          new Paragraph({
            children: [new TextRun({ text: '🌐 www.interext.in  ✉️ info@interext.in', size: 13, color: '334155', noProof: true })],
            alignment: AlignmentType.RIGHT,
            spaceAfter: 0
          })
        ]
      });

      const topAccentCell = new TableCell({
        width: { size: 200, type: WidthType.DXA },
        shading: { fill: '000000' },
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        borders: noBordersObj,
        children: [new Paragraph({ text: '', spaceAfter: 0 })]
      });

      const bottomAccentCell = new TableCell({
        width: { size: 200, type: WidthType.DXA },
        shading: { fill: 'EA580C' },
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        borders: noBordersObj,
        children: [new Paragraph({ text: '', spaceAfter: 0 })]
      });

      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [3500, 6300, 200],
          borders: noBordersObj,
          rows: [
            new TableRow({ children: [logoCell, addressCell, topAccentCell] }),
            new TableRow({ children: [bottomAccentCell] })
          ]
        }),
        new Paragraph({ text: '', spaceAfter: 60 })
      );

      // 2. PEACH QUOTATION BANNER (#F5D0A9)
      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [10000],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 10000, type: WidthType.DXA },
                  shading: { fill: 'F5D0A9' },
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                    left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                    right: { style: BorderStyle.SINGLE, size: 4, color: '000000' }
                  },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: 'QUOTATION', bold: true, size: 20, color: '000000', noProof: true })],
                      alignment: AlignmentType.CENTER,
                      spaceAfter: 0
                    })
                  ]
                })
              ]
            })
          ]
        }),
        new Paragraph({ text: '', spaceAfter: 60 })
      );

      // 3. CLIENT & SITE METADATA BLOCK
      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [5000, 5000],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  margins: { top: 40, bottom: 40, left: 60, right: 60 },
                  borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                  children: [
                    new Paragraph({ children: [new TextRun({ text: 'CLIENT NAME : ', color: '475569', size: 17, noProof: true }), new TextRun({ text: (data.client_name || 'SIGNATURE FOAM').toUpperCase(), bold: true, size: 17, color: '000000', noProof: true })], spaceAfter: 20 }),
                    new Paragraph({ children: [new TextRun({ text: 'SITE ADDRESS : ', color: '475569', size: 17, noProof: true }), new TextRun({ text: (data.site_address || data.place || 'KALAYANTHANI').toUpperCase(), size: 17, color: '000000', noProof: true })], spaceAfter: 20 })
                  ]
                }),
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  margins: { top: 40, bottom: 40, left: 60, right: 60 },
                  borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                  children: [
                    new Paragraph({ children: [new TextRun({ text: 'DATE : ', color: '475569', size: 17, noProof: true }), new TextRun({ text: data.quote_date || '27/07/2026', size: 17, color: '000000', noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 20 }),
                    new Paragraph({ children: [new TextRun({ text: 'SITE ID : ', color: '475569', size: 17, noProof: true }), new TextRun({ text: `IEPL/26-27/${String(data.quote_id || '214').split('-').pop()}`, size: 17, color: '000000', noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 20 }),
                    new Paragraph({ children: [new TextRun({ text: 'Quot No : ', color: '475569', size: 17, noProof: true }), new TextRun({ text: String(data.quote_id || '214').split('-').pop(), bold: true, size: 17, color: '000000', noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 20 })
                  ]
                })
              ]
            })
          ]
        }),
        new Paragraph({ text: '', spaceAfter: 80 })
      );

      // 4. MAIN SPECIFICATIONS TABLE (#0F2C59 Navy Header)
      const productList = (Array.isArray(data.products) && data.products.length > 0)
        ? data.products
        : [{
            title: data.project_name || 'Product 1',
            specification: (data.material_items && data.material_items[0])
              ? `Size: ${data.material_items[0].description || `${data.material_items[0].width || 80}" x ${data.material_items[0].height || 190}"`}`
              : '',
            rounded_total: roundedTotal,
            images: data.images
          }];

      const tableRows = [
        new TableRow({
          children: [
            new TableCell({ width: { size: 500, type: WidthType.DXA }, shading: { fill: '0F2C59' }, margins: { top: 60, bottom: 60, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: 'Sl No', bold: true, color: 'FFFFFF', size: 17, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
            new TableCell({ width: { size: 5700, type: WidthType.DXA }, shading: { fill: '0F2C59' }, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [new Paragraph({ children: [new TextRun({ text: 'Description', bold: true, color: 'FFFFFF', size: 17, noProof: true })], spaceAfter: 0 })] }),
            new TableCell({ width: { size: 700, type: WidthType.DXA }, shading: { fill: '0F2C59' }, margins: { top: 60, bottom: 60, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: 'Units', bold: true, color: 'FFFFFF', size: 17, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
            new TableCell({ width: { size: 700, type: WidthType.DXA }, shading: { fill: '0F2C59' }, margins: { top: 60, bottom: 60, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: 'Quantity', bold: true, color: 'FFFFFF', size: 17, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
            new TableCell({ width: { size: 1000, type: WidthType.DXA }, shading: { fill: '0F2C59' }, margins: { top: 60, bottom: 60, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: 'Rate', bold: true, color: 'FFFFFF', size: 17, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] }),
            new TableCell({ width: { size: 1400, type: WidthType.DXA }, shading: { fill: '0F2C59' }, margins: { top: 60, bottom: 60, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: 'Amount', bold: true, color: 'FFFFFF', size: 17, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
          ]
        })
      ];

      productList.forEach((p, pIdx) => {
        const pTitle = (p.title || `Product ${pIdx + 1}`).toUpperCase();
        const pRate = p.rounded_total || 0;
        const descParagraphs = [
          new Paragraph({ children: [new TextRun({ text: pTitle, bold: true, size: 18, color: '000000', noProof: true })], spaceAfter: 0 })
        ];

        tableRows.push(
          new TableRow({
            children: [
              new TableCell({ width: { size: 500, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: String(pIdx + 1), bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 5700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 80, right: 80 }, children: descParagraphs }),
              new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: 'LS', bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: '1', bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 1000, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: pRate.toLocaleString(), bold: true, size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 1400, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: `${pRate.toLocaleString()}.00`, bold: true, size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
            ]
          })
        );
      });

      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [500, 5700, 700, 700, 1000, 1400],
          rows: tableRows
        })
      );

      // Calculate Subtotal, GST, and Total With GST
      const docxSubtotal = (Array.isArray(data.products) && data.products.length > 0)
        ? data.products.reduce((sum, p) => sum + (parseFloat(p.amount !== undefined ? p.amount : p.rounded_total) || 0), 0)
        : roundedTotal;

      const docxIsTaxEnabled = data.include_tax !== false && data.tax_enabled !== false && !data.hide_tax && (data.gst_percent !== 0 && data.gst_percent !== '0');
      const docxGstPercent = data.gst_percent !== undefined ? parseFloat(data.gst_percent) : 18;
      const docxGstAmount = !docxIsTaxEnabled
        ? 0
        : (data.gst_amount !== undefined && data._customGstAmount
            ? parseFloat(data.gst_amount)
            : Math.round(docxSubtotal * (docxGstPercent / 100)));

      const docxTaxPrefix = data.tax_prefix || 'ADD';
      const docxTaxLabel = data.tax_label || 'GST';
      const docxShowSubtotal = data.show_subtotal !== false;
      const docxSubtotalLabel = data.subtotal_label || 'TOTAL AMOUNT';
      const docxGrandTotalLabel = data.grand_total_label || (docxIsTaxEnabled ? 'TOTAL AMOUNT (INCLUDING GST)' : 'TOTAL AMOUNT');

      const docxAdjustments = Array.isArray(data.custom_adjustments) ? data.custom_adjustments : [];
      const docxAdjustmentsTotal = docxAdjustments.reduce((sum, adj) => {
        const amt = parseFloat(adj.amount) || 0;
        return adj.type === 'subtract' ? sum - amt : sum + amt;
      }, 0);

      const docxTotalWithGst = docxSubtotal + docxGstAmount + docxAdjustmentsTotal;

      const docxTotalsRows = [];

      // 5A. TOTAL AMOUNT (SUBTOTAL)
      if (docxShowSubtotal) {
        docxTotalsRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 7200, type: WidthType.DXA },
                shading: { fill: 'F1F5F9' },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.NONE } },
                children: [new Paragraph({ children: [new TextRun({ text: docxSubtotalLabel, bold: true, color: '0F172A', size: 18, noProof: true })], spaceAfter: 0 })]
              }),
              new TableCell({
                width: { size: 2800, type: WidthType.DXA },
                shading: { fill: 'F1F5F9' },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                children: [new Paragraph({ children: [new TextRun({ text: `₹${docxSubtotal.toLocaleString()}.00`, bold: true, color: '0F172A', size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })]
              })
            ]
          })
        );
      }

      // 5B. ADD GST ROW
      if (docxIsTaxEnabled) {
        docxTotalsRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 7200, type: WidthType.DXA },
                shading: { fill: 'F8FAFC' },
                margins: { top: 50, bottom: 50, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.NONE } },
                children: [new Paragraph({ children: [new TextRun({ text: `${docxTaxPrefix} ${docxGstPercent}% ${docxTaxLabel}`, bold: true, color: '334155', size: 17, noProof: true })], spaceAfter: 0 })]
              }),
              new TableCell({
                width: { size: 2800, type: WidthType.DXA },
                shading: { fill: 'F8FAFC' },
                margins: { top: 50, bottom: 50, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                children: [new Paragraph({ children: [new TextRun({ text: `₹${docxGstAmount.toLocaleString()}.00`, bold: true, color: '334155', size: 17, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })]
              })
            ]
          })
        );
      }

      // 5B-2. CUSTOM ADJUSTMENTS
      docxAdjustments.forEach(adj => {
        const amt = parseFloat(adj.amount) || 0;
        const sign = adj.type === 'subtract' ? '-' : '+';
        docxTotalsRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 7200, type: WidthType.DXA },
                shading: { fill: 'FDF2F8' },
                margins: { top: 50, bottom: 50, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, bottom: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.NONE } },
                children: [new Paragraph({ children: [new TextRun({ text: `${adj.label} ${adj.type === 'subtract' ? '(Discount)' : '(Extra Charge)'}`, bold: true, color: '334155', size: 17, noProof: true })], spaceAfter: 0 })]
              }),
              new TableCell({
                width: { size: 2800, type: WidthType.DXA },
                shading: { fill: 'FDF2F8' },
                margins: { top: 50, bottom: 50, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, bottom: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                children: [new Paragraph({ children: [new TextRun({ text: `${sign}₹${amt.toLocaleString()}.00`, bold: true, color: '334155', size: 17, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })]
              })
            ]
          })
        );
      });

      // 5C. DARK PURPLE TOTAL AMOUNT (#6B21A8)
      docxTotalsRows.push(
        new TableRow({
          children: [
            new TableCell({
              width: { size: 7200, type: WidthType.DXA },
              shading: { fill: '6B21A8' },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.NONE } },
              children: [new Paragraph({ children: [new TextRun({ text: docxGrandTotalLabel, bold: true, color: 'FFFFFF', size: 19, noProof: true })], spaceAfter: 0 })]
            }),
            new TableCell({
              width: { size: 2800, type: WidthType.DXA },
              shading: { fill: '6B21A8' },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
              children: [new Paragraph({ children: [new TextRun({ text: `₹${docxTotalWithGst.toLocaleString()}.00`, bold: true, color: 'FFFFFF', size: 20, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })]
            })
          ]
        })
      );

      // 5D. TOTAL AMOUNT IN WORDS
      const docxWordsLabel = data.amount_in_words_label || 'Total Amount in Words: ';
      docxTotalsRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 2,
              width: { size: 10000, type: WidthType.DXA },
              shading: { fill: 'FAF5FF' },
              margins: { top: 120, bottom: 120, left: 140, right: 140 },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                right: { style: BorderStyle.SINGLE, size: 4, color: '000000' }
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: docxWordsLabel.endsWith(' ') ? docxWordsLabel : `${docxWordsLabel} `, bold: true, size: 18, color: '3B0764', noProof: true }),
                    new TextRun({ text: data.amount_in_words || numberToIndianRupeesWords(docxTotalWithGst), italics: true, bold: true, size: 18, color: '1E293B', noProof: true })
                  ],
                  spaceAfter: 0
                })
              ]
            })
          ]
        })
      );

      // 5. TOTAL AMOUNT, ADD GST, & FINAL TOTAL
      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [7200, 2800],
          rows: docxTotalsRows
        }),
        new Paragraph({ text: '', spaceAfter: 80 })
      );

      // 6. LIGHT BLUE TERMS & CONDITIONS (#93C5FD)
      const defaultTerms = [
        "The above mentioned rate is exclusive of all taxes.",
        "Any additional work, change in the specification, area, scope etc. shall be mutually discussed and agreed.",
        "Purchase Order/ Work Order to be issued before the commencement of the works.",
        "80% of the BOQ value as advance, to be released along with the Purchase Order/ Work Order. Balance 20% to be released immediately after the site erection.",
        "Payments to be transferred to:- Account # 125003970057 , IFSC Code- CNRB0000722, Canara Bank Thodupuzha.",
        "Unloading Charges for trade union persons needs to be settled directly by Client."
      ];

      const termsTableRows = [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 10000, type: WidthType.DXA },
              columnSpan: 2,
              shading: { fill: '93C5FD' },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
              children: [new Paragraph({ children: [new TextRun({ text: 'TERMS & CONDITIONS', bold: true, color: '000000', size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })]
            })
          ]
        })
      ];

      defaultTerms.forEach((term, idx) => {
        termsTableRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 500, type: WidthType.DXA },
                margins: { top: 40, bottom: 40, left: 60, right: 60 },
                borders: { left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: idx === defaultTerms.length - 1 ? { style: BorderStyle.SINGLE, size: 4, color: '000000' } : { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' } },
                children: [new Paragraph({ children: [new TextRun({ text: String(idx + 1), bold: true, size: 16, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })]
              }),
              new TableCell({
                width: { size: 9500, type: WidthType.DXA },
                margins: { top: 40, bottom: 40, left: 60, right: 60 },
                borders: { right: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: idx === defaultTerms.length - 1 ? { style: BorderStyle.SINGLE, size: 4, color: '000000' } : { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' } },
                children: [new Paragraph({ children: [new TextRun({ text: term, size: 16, color: '000000', noProof: true })], spaceAfter: 0 })]
              })
            ]
          })
        );
      });

      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [500, 9500],
          rows: termsTableRows
        }),
        new Paragraph({ text: '', spaceAfter: 80 })
      );

      // 7. Embed Approved Signage Design Proof Images in Word
      productList.forEach((prod, pIdx) => {
        const signageImg = prod.images?.signage || (pIdx === 0 ? (data.images?.signage || data.mockup_image) : null);
        const signageBuf = getImageBuffer(signageImg);
        if (signageBuf) {
          docChildren.push(
            new Paragraph({ text: '' }),
            new Paragraph({
              children: [new TextRun({ text: `Item ${pIdx + 1}: ${prod.title || 'Product'} — Design Proof`, bold: true, size: 19, color: '0F2C59' })],
              alignment: AlignmentType.CENTER
            }),
            new Paragraph({
              children: [
                new ImageRun({
                  data: signageBuf,
                  transformation: {
                    width: 380,
                    height: 240
                  }
                })
              ],
              alignment: AlignmentType.CENTER
            })
          );
        }
      });

    } else {
      // --- FORMAT 2: BOQ ESTIMATE SPREADSHEET WORD DOCUMENT (EXACT SPREADSHEET LAYOUT MATCH) ---
      const sigBuf = getImageBuffer(data.images?.signage || data.mockup_image);
      const dayBuf = getImageBuffer(data.images?.day_view);
      const nightBuf = getImageBuffer(data.images?.night_view);

      // Helper for clean paragraph text
      const createRun = (text, options = {}) => new TextRun({
        text: String(text || ''),
        font: 'Calibri',
        size: options.size || 18,
        bold: !!options.bold,
        color: options.color || '000000'
      });

      // 1. Top Image Header Banners Table (SIGNAGE DETAILS, DAY VIEW, NIGHT VIEW)
      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [5000, 2500, 2500],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  shading: { fill: 'D9F99D' },
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [new Paragraph({ children: [createRun('SIGNAGE DETAILS', { bold: true, size: 20 })], alignment: AlignmentType.CENTER })]
                }),
                new TableCell({
                  width: { size: 2500, type: WidthType.DXA },
                  shading: { fill: 'FEE2E2' },
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [new Paragraph({ children: [createRun('DAY VIEW', { bold: true, size: 20 })], alignment: AlignmentType.CENTER })]
                }),
                new TableCell({
                  width: { size: 2500, type: WidthType.DXA },
                  shading: { fill: 'FEE2E2' },
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [new Paragraph({ children: [createRun('NIGHT VIEW', { bold: true, size: 20 })], alignment: AlignmentType.CENTER })]
                })
              ]
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  margins: { top: 100, bottom: 100, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' } },
                  children: [
                    sigBuf ? (() => {
                      const dim = getScaledDimensions(sigBuf, 220, 130);
                      return new Paragraph({ children: [new ImageRun({ data: sigBuf, transformation: { width: dim.width, height: dim.height } })], alignment: AlignmentType.CENTER });
                    })() : new Paragraph({ text: '' })
                  ]
                }),
                new TableCell({
                  width: { size: 2500, type: WidthType.DXA },
                  margins: { top: 100, bottom: 100, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' } },
                  children: [
                    dayBuf ? (() => {
                      const dim = getScaledDimensions(dayBuf, 130, 130);
                      return new Paragraph({ children: [new ImageRun({ data: dayBuf, transformation: { width: dim.width, height: dim.height } })], alignment: AlignmentType.CENTER });
                    })() : new Paragraph({ text: '' })
                  ]
                }),
                new TableCell({
                  width: { size: 2500, type: WidthType.DXA },
                  margins: { top: 100, bottom: 100, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' } },
                  children: [
                    nightBuf ? (() => {
                      const dim = getScaledDimensions(nightBuf, 130, 130);
                      return new Paragraph({ children: [new ImageRun({ data: nightBuf, transformation: { width: dim.width, height: dim.height } })], alignment: AlignmentType.CENTER });
                    })() : new Paragraph({ text: '' })
                  ]
                })
              ]
            })
          ]
        }),
        new Paragraph({ text: '' })
      );

      // 2. Client Metadata Block Table (#D1E7DD)
      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [5000, 5000],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  shading: { fill: 'D1E7DD' },
                  margins: { top: 80, bottom: 80, left: 140, right: 140 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [
                    new Paragraph({ children: [createRun('Client : ', { bold: true, size: 18 }), createRun(data.client_name || 'Signature Foam', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Contact : ', { bold: true, size: 18 }), createRun(data.contact_number || '+91 98470 12345', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Place : ', { bold: true, size: 18 }), createRun(data.place || 'Kalayanthani', { size: 18 })] })
                  ]
                }),
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  shading: { fill: 'D1E7DD' },
                  margins: { top: 80, bottom: 80, left: 140, right: 140 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [
                    new Paragraph({ children: [createRun('Date : ', { bold: true, size: 18 }), createRun(data.quote_date || '2026-08-11', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Designer : ', { bold: true, size: 18 }), createRun(data.designer_name || 'Abhishek', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Estimator : ', { bold: true, size: 18 }), createRun(data.estimator_name || '-', { size: 18 })] })
                  ]
                })
              ]
            })
          ]
        }),
        new Paragraph({ text: '' })
      );

      // 3. Side-by-Side 2-Column Parent Layout (Main Table on Left, Material Consumption CADs on Right)
      const defaultCellMargins = { top: 70, bottom: 70, left: 120, right: 120 };
      const leftTableRows = [];

      // Main Material Table Header (#E9D5FF)
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 350, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('SL NO', { bold: true, size: 14 })], alignment: AlignmentType.CENTER })] }),
            new TableCell({ width: { size: 2200, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('ITEM', { bold: true, size: 14 })] })] }),
            new TableCell({ width: { size: 700, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('SIZE', { bold: true, size: 14 })], alignment: AlignmentType.CENTER })] }),
            new TableCell({ width: { size: 450, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('UNIT', { bold: true, size: 14 })], alignment: AlignmentType.CENTER })] }),
            new TableCell({ width: { size: 450, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('QTY', { bold: true, size: 14 })], alignment: AlignmentType.CENTER })] }),
            new TableCell({ width: { size: 950, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('RATE', { bold: true, size: 14 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: 'E9D5FF' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('AMOUNT', { bold: true, size: 14 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // Material Items
      (data.material_items || []).forEach((item, idx) => {
        leftTableRows.push(
          new TableRow({
            children: [
              new TableCell({ width: { size: 350, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(idx + 1, { size: 15 })], alignment: AlignmentType.CENTER })] }),
              new TableCell({ width: { size: 2200, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(item.name, { bold: true, size: 15 })] })] }),
              new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(item.description || (item.width > 0 && item.height > 0 ? `${item.width}"x${item.height}"` : '-'), { size: 14 })], alignment: AlignmentType.CENTER })] }),
              new TableCell({ width: { size: 450, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(item.unit || 'SQFT', { size: 15 })], alignment: AlignmentType.CENTER })] }),
              new TableCell({ width: { size: 450, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(item.sqft || 0, { bold: true, size: 15 })], alignment: AlignmentType.CENTER })] }),
              new TableCell({ width: { size: 950, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${item.rate || 0}`, { size: 15 })], alignment: AlignmentType.RIGHT })] }),
              new TableCell({ width: { size: 1200, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${(item.total || 0).toLocaleString()}`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] })
            ]
          })
        );
      });

      // Continuous Labour & Other Charges Rows (N+1, N+2, ...)
      const expMapWord = {
        cnc: 'CNC Cutting Charge',
        bending: 'Channel Bending Charge',
        labor: 'Production Labour',
        erection: 'Erection Labour',
        cnc_cutting_charge: 'CNC Cutting Charge',
        channel_bending_charge: 'Channel Bending Charge',
        production_labour: 'Production Labour',
        erection_labour: 'Erection Labour',
        transportation_charges: 'Transportation Charges',
        transport: 'Transportation & Freight',
        recce: 'Site Visit & Recce'
      };

      const defaultWordUnits = {
        cnc: 'Sq.Ft',
        cnc_cutting_charge: 'Sq.Ft',
        bending: 'Mtr',
        channel_bending_charge: 'Mtr',
        labor: 'LS',
        production_labour: 'LS',
        erection: 'LS',
        erection_labour: 'LS',
        transport: 'Km',
        transportation_charges: 'Km',
        recce: 'LS',
        sampling: 'Job'
      };

      let wordSlNo = (data.material_items || []).length + 1;
      let docxExpensesSubtotal = 0;

      if (Array.isArray(data.expenses)) {
        data.expenses.forEach(item => {
          const val = typeof item === 'object' && item !== null ? parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || 0 : parseFloat(item) || 0;
          if (val > 0) {
            docxExpensesSubtotal += val;
            const name = (typeof item === 'object' && item !== null) ? (item.name || item.title || 'Labour Charge') : 'Labour Charge';
            const size = (typeof item === 'object' && item !== null) ? (item.size || '-') : '-';
            const defaultU = defaultWordUnits[item.key] || defaultWordUnits[name.toLowerCase().replace(/[^a-z0-9]/g, '_')] || 'Job';
            const unit = (typeof item === 'object' && item !== null && item.unit && item.unit !== 'Job') ? item.unit : defaultU;
            const qty = (typeof item === 'object' && item !== null && item.qty !== undefined) ? item.qty : 1;
            const rate = (typeof item === 'object' && item !== null && item.rate !== undefined) ? item.rate : val;

            leftTableRows.push(
              new TableRow({
                children: [
                  new TableCell({ width: { size: 350, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(String(wordSlNo++), { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 2150, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(name, { size: 15 })] })] }),
                  new TableCell({ width: { size: 600, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(size, { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 600, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(unit, { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 450, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(String(qty), { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 950, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${rate.toLocaleString()}`, { size: 15 })], alignment: AlignmentType.RIGHT })] }),
                  new TableCell({ width: { size: 1200, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${val.toLocaleString()}`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] })
                ]
              })
            );
          }
        });
      } else if (data.expenses && typeof data.expenses === 'object') {
        Object.entries(data.expenses).forEach(([k, valRaw]) => {
          const isObj = typeof valRaw === 'object' && valRaw !== null;
          const val = isObj ? (parseFloat(valRaw.amount !== undefined ? valRaw.amount : (valRaw.cost !== undefined ? valRaw.cost : valRaw.total)) || 0) : (parseFloat(valRaw) || 0);
          if (val > 0) {
            docxExpensesSubtotal += val;
            const name = isObj ? (valRaw.name || expMapWord[k] || k) : (expMapWord[k] || k.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '));
            const size = isObj ? (valRaw.size || '-') : '-';
            const defaultU = defaultWordUnits[k] || 'Job';
            const unit = (isObj && valRaw.unit && valRaw.unit !== 'Job') ? valRaw.unit : defaultU;
            const qty = (isObj && valRaw.qty !== undefined) ? valRaw.qty : 1;
            const rate = (isObj && valRaw.rate !== undefined) ? valRaw.rate : val;

            leftTableRows.push(
              new TableRow({
                children: [
                  new TableCell({ width: { size: 350, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(String(wordSlNo++), { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 2150, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(name, { size: 15 })] })] }),
                  new TableCell({ width: { size: 600, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(size, { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 600, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(unit, { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 450, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(String(qty), { size: 15 })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ width: { size: 950, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${rate.toLocaleString()}`, { size: 15 })], alignment: AlignmentType.RIGHT })] }),
                  new TableCell({ width: { size: 1200, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${val.toLocaleString()}`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] })
                ]
              })
            );
          }
        });
      }

      // Unified Sub-Total Row (#FDBA74)
      const combinedDocxSubtotal = (data.material_total || 0) + (data.expenses_total || docxExpensesSubtotal);
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 5100, type: WidthType.DXA }, columnSpan: 6, shading: { fill: 'FDBA74' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('TOTAL', { bold: true, size: 16 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: 'FDBA74' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${combinedDocxSubtotal.toLocaleString()}`, { bold: true, size: 16 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // Split Service Charge (15% Design & Operational + 25% Service Charge)
      const baseForWordMargin = combinedDocxSubtotal;
      const profitWordP = data.profit_percent !== undefined ? parseFloat(data.profit_percent) : 40;
      const dtDocxP = data.design_transport_percent !== undefined ? data.design_transport_percent : (profitWordP === 40 ? 15 : Number((profitWordP * (15 / 40)).toFixed(2)));
      const scDocxP = data.service_charge_percent !== undefined ? data.service_charge_percent : (profitWordP === 40 ? 25 : Number((profitWordP * (25 / 40)).toFixed(2)));
      const dtDocxAmount = data.design_transport_amount !== undefined ? data.design_transport_amount : Number(((baseForWordMargin * dtDocxP) / 100).toFixed(2));
      const scDocxAmount = data.service_charge_amount !== undefined ? data.service_charge_amount : Number(((baseForWordMargin * scDocxP) / 100).toFixed(2));

      // Row 1: Design & Operational Charges
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 4150, type: WidthType.DXA }, columnSpan: 5, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('Design Charges, Site Visit, Recce, Sampling Charges', { size: 13 })] })] }),
            new TableCell({ width: { size: 950, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`${dtDocxP}%`, { size: 15 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${dtDocxAmount.toLocaleString()}`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // Row 2: Service Charge
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 4150, type: WidthType.DXA }, columnSpan: 5, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun('Service Charge', { size: 13 })] })] }),
            new TableCell({ width: { size: 950, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`${scDocxP}%`, { size: 15 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${scDocxAmount.toLocaleString()}`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // TOTAL AMOUNT Row (#4ADE80 Bright Green)
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 5100, type: WidthType.DXA }, columnSpan: 6, shading: { fill: '4ADE80' }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun('TOTAL AMOUNT', { bold: true, size: 17 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: '4ADE80' }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun(`₹${(data.pre_tax_total || 0).toLocaleString()}`, { bold: true, size: 17 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // FINAL ROUNDED QUOTED AMOUNT Row (#FFFF00 Bright Yellow)
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 5100, type: WidthType.DXA }, columnSpan: 6, shading: { fill: 'FFFF00' }, margins: { top: 100, bottom: 100, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun('FINAL ROUNDED QUOTED AMOUNT', { bold: true, size: 18 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: 'FFFF00' }, margins: { top: 100, bottom: 100, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun(`₹${roundedTotal.toLocaleString()}`, { bold: true, size: 20 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      const leftTable = new Table({
        width: { size: 6300, type: WidthType.DXA },
        columnWidths: [350, 2200, 700, 450, 450, 950, 1200],
        rows: leftTableRows
      });

      // Right Side Content (MATERIAL CONSUMPTION IMAGE Header & Stacked CAD Diagrams)
      const rightContent = [
        new Table({
          width: { size: 3400, type: WidthType.DXA },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 3400, type: WidthType.DXA },
                  shading: { fill: 'FEE2E2' },
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [new Paragraph({ children: [createRun('MATERIAL CONSUMPTION IMAGE', { bold: true, size: 16 })], alignment: AlignmentType.CENTER })]
                })
              ]
            })
          ]
        }),
        new Paragraph({ text: '' })
      ];

      if (data.images?.consumption && Array.isArray(data.images.consumption)) {
        data.images.consumption.forEach((cadUrl) => {
          const cadBuf = getImageBuffer(cadUrl);
          if (cadBuf) {
            const dim = getScaledDimensions(cadBuf, 220, 150);
            rightContent.push(
              new Paragraph({
                children: [new ImageRun({ data: cadBuf, transformation: { width: dim.width, height: dim.height } })],
                alignment: AlignmentType.CENTER,
                spaceAfter: 120
              })
            );
          }
        });
      }

      // Final 3-Column Outer Table Layout in Word (Left Table | Spacing Gap | Right CADs)
      docChildren.push(
        new Table({
          width: { size: 10000, type: WidthType.DXA },
          columnWidths: [6300, 300, 3400],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 6300, type: WidthType.DXA },
                  borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                  children: [leftTable]
                }),
                new TableCell({
                  width: { size: 300, type: WidthType.DXA },
                  borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                  children: [new Paragraph({ text: '' })]
                }),
                new TableCell({
                  width: { size: 3400, type: WidthType.DXA },
                  borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                  children: rightContent
                })
              ]
            })
          ]
        })
      );
    }

    const doc = new Document({
      sections: [{
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 }
          }
        },
        children: docChildren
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
