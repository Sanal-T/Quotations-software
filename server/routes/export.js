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

// Extract transportation charges from quote or option
function getTransportationCharges(quoteOrOption = {}) {
  if (!quoteOrOption || typeof quoteOrOption !== 'object') return 0;

  const lineItems = quoteOrOption.quotation_line_items || quoteOrOption.lineItems;
  if (Array.isArray(lineItems) && lineItems.length > 0) {
    let lineItemTransport = 0;
    let foundLineItem = false;
    lineItems.forEach(it => {
      const t = (it.title || it.name || '').toLowerCase();
      if (t.includes('transport')) {
        foundLineItem = true;
        const q = parseFloat(it.quantity !== undefined ? it.quantity : 1) || 1;
        const r = parseFloat(it.rate !== undefined ? it.rate : 0) || 0;
        const amt = it.amount !== undefined && it.amount !== null && it.amount !== ''
          ? (parseFloat(it.amount) || 0)
          : Math.round(q * r);
        lineItemTransport += amt;
      }
    });
    if (foundLineItem) {
      return Number(lineItemTransport.toFixed(2));
    }
  }

  let expensesTransport = 0;
  const products = Array.isArray(quoteOrOption.products) ? quoteOrOption.products : [];
  products.forEach(p => {
    const exp = p.expenses;
    if (Array.isArray(exp)) {
      exp.forEach(item => {
        if (typeof item === 'object' && item !== null) {
          const k = (item.key || '').toLowerCase();
          const n = (item.name || item.title || '').toLowerCase();
          if (k.includes('transport') || n.includes('transport')) {
            const q = parseFloat(item.qty !== undefined ? item.qty : 0) || 0;
            const r = parseFloat(item.rate !== undefined ? item.rate : 0) || 0;
            const amt = item.amount !== undefined && item.amount !== null && item.amount !== ''
              ? (parseFloat(item.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        }
      });
    } else if (typeof exp === 'object' && exp !== null) {
      Object.entries(exp).forEach(([k, val]) => {
        const key = k.toLowerCase();
        if (typeof val === 'object' && val !== null) {
          const n = (val.name || val.title || '').toLowerCase();
          if (key.includes('transport') || n.includes('transport')) {
            const q = parseFloat(val.qty !== undefined ? val.qty : 0) || 0;
            const r = parseFloat(val.rate !== undefined ? val.rate : 0) || 0;
            const amt = val.amount !== undefined && val.amount !== null && val.amount !== ''
              ? (parseFloat(val.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        } else if (key.includes('transport')) {
          expensesTransport += (parseFloat(val) || 0);
        }
      });
    }
  });

  if (expensesTransport > 0) return Number(expensesTransport.toFixed(2));

  const topExp = quoteOrOption.expenses;
  if (topExp) {
    if (Array.isArray(topExp)) {
      topExp.forEach(item => {
        if (typeof item === 'object' && item !== null) {
          const k = (item.key || '').toLowerCase();
          const n = (item.name || item.title || '').toLowerCase();
          if (k.includes('transport') || n.includes('transport')) {
            const q = parseFloat(item.qty !== undefined ? item.qty : 0) || 0;
            const r = parseFloat(item.rate !== undefined ? item.rate : 0) || 0;
            const amt = item.amount !== undefined && item.amount !== null && item.amount !== ''
              ? (parseFloat(item.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        }
      });
    } else if (typeof topExp === 'object') {
      Object.entries(topExp).forEach(([k, val]) => {
        const key = k.toLowerCase();
        if (typeof val === 'object' && val !== null) {
          const n = (val.name || val.title || '').toLowerCase();
          if (key.includes('transport') || n.includes('transport')) {
            const q = parseFloat(val.qty !== undefined ? val.qty : 0) || 0;
            const r = parseFloat(val.rate !== undefined ? val.rate : 0) || 0;
            const amt = val.amount !== undefined && val.amount !== null && val.amount !== ''
              ? (parseFloat(val.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        } else if (key.includes('transport')) {
          expensesTransport += (parseFloat(val) || 0);
        }
      });
    }
  }

  return Number(expensesTransport.toFixed(2));
}

// Format date in Indian format (e.g. "10 Oct 2026")
function formatIndianDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch (e) {
    return String(dateStr);
  }
}

// Helper to expand products into quotation line items (including separate MS Work product line)
function getExportProductList(data) {
  const rawProducts = (Array.isArray(data.products) && data.products.length > 0)
    ? data.products
    : [{
        title: data.project_name || 'Product 1',
        specification: data.specification || ((data.material_items && data.material_items[0])
          ? `Size: ${data.material_items[0].description || `${data.material_items[0].width || 80}" x ${data.material_items[0].height || 190}"`}`
          : ''),
        show_specification: data.show_specification !== undefined
          ? Boolean(data.show_specification)
          : Boolean((data.specification || '').trim()),
        rounded_total: data.rounded_total || Math.round(parseFloat(data.grand_total) || 0),
        amount: data.rounded_total || Math.round(parseFloat(data.grand_total) || 0),
        material_items: data.material_items,
        expenses: data.expenses,
        frame_items: data.frame_items,
        include_frame: data.include_frame,
        main_signage_total: data.main_signage_total,
        total_frame_section: data.total_frame_section,
        frame_total: data.frame_total,
        images: data.images
      }];

  const isSeparateMsWork = data.ms_rate_mode !== 'combined';

  if (Array.isArray(data.quotation_line_items) && data.quotation_line_items.length > 0) {
    const hasFrameItem = data.quotation_line_items.some(item =>
      item.is_frame_product || (item.title && item.title.toLowerCase().trim() === 'ms work')
    );

    const anyProdHasFrame = rawProducts.some(p => {
      let fItems = [];
      if (Array.isArray(p.frame_items)) fItems = p.frame_items;
      else if (typeof p.frame_items === 'string') {
        try { fItems = JSON.parse(p.frame_items || '[]'); } catch (e) {}
      }
      const isInc = p.include_frame !== undefined ? Boolean(p.include_frame) : (fItems.length > 0);
      const fTot = isInc ? fItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0) : 0;
      const tfs = p.total_frame_section !== undefined && p.total_frame_section > 0 ? parseFloat(p.total_frame_section) : (fTot + (p.frame_margin_amount || 0));
      return isInc && (tfs > 0 || fItems.length > 0);
    });

    const isModeMismatch = (!isSeparateMsWork && hasFrameItem) || (isSeparateMsWork && anyProdHasFrame && !hasFrameItem);

    if (!isModeMismatch) {
      const validProductIds = new Set(rawProducts.map(p => p.id).filter(Boolean));
      const validProductTitles = new Set(rawProducts.map(p => (p.title || '').trim().toLowerCase()).filter(Boolean));

      const filtered = data.quotation_line_items.filter(item => {
        if (item.is_frame_product || (item.title && item.title.toLowerCase().trim() === 'ms work')) return isSeparateMsWork;
        if (item.is_manual || item.is_custom_item) return true;
        if (item.id && validProductIds.has(item.id)) return true;
        if (item.original_product_id && validProductIds.has(item.original_product_id)) return true;
        const itemTitle = (item.title || '').trim().toLowerCase();
        if (itemTitle && validProductTitles.has(itemTitle)) return true;
        return false;
      });

      if (filtered.length > 0) {
        // Check for missing products from rawProducts:
        const coveredIds = new Set();
        const coveredTitles = new Set();
        filtered.forEach(it => {
          if (it.id) coveredIds.add(String(it.id));
          if (it.original_product_id) coveredIds.add(String(it.original_product_id));
          if (it.title) coveredTitles.add(it.title.trim().toLowerCase());
        });

        rawProducts.forEach((prod, pIdx) => {
          const isFrame = prod.is_frame_product || (prod.title && prod.title.toLowerCase().trim() === 'ms work');
          if (isFrame) return;
          const isCovered = (prod.id && coveredIds.has(String(prod.id))) ||
                            (prod.title && coveredTitles.has((prod.title || '').trim().toLowerCase()));
          if (!isCovered) {
            const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
            const amt = (parseFloat(prod.amount) > 0 ? parseFloat(prod.amount) : 0) ||
                        (parseFloat(prod.rounded_total) > 0 ? parseFloat(prod.rounded_total) : 0) ||
                        (Math.round(parseFloat(prod.grand_total) || 0));
            const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;
            filtered.push({
              title: prod.title || `Product ${pIdx + 1}`,
              specification: prod.specification || '',
              show_specification: prod.show_specification !== undefined ? Boolean(prod.show_specification) : Boolean(prod.specification && prod.specification.trim()),
              units: prod.units || 'LS',
              quantity: q,
              rate: r,
              amount: amt
            });
          }
        });

        return filtered.map(it => ({
          title: (it.title || 'Product').toUpperCase(),
          specification: it.specification || '',
          show_specification: it.show_specification !== undefined
            ? Boolean(it.show_specification)
            : Boolean(it.specification && it.specification.trim()),
          units: it.units || 'LS',
          quantity: parseFloat(it.quantity !== undefined ? it.quantity : 1) || 1,
          rate: parseFloat(it.rate !== undefined ? it.rate : 0) || 0,
          amount: parseFloat(it.amount !== undefined ? it.amount : 0) || 0
        }));
      }
    }
  }

  // 1. Filter out any accidental duplicate MS Work rows from prior state saves
  let seenFrameProduct = false;
  const cleanProducts = rawProducts.filter(p => {
    const isFrame = p.is_frame_product || (p.title && p.title.toLowerCase().trim() === 'ms work');
    if (isFrame) {
      if (!isSeparateMsWork) return false;
      if (seenFrameProduct) return false;
      seenFrameProduct = true;
    }
    return true;
  });

  const alreadyHasFrameProduct = seenFrameProduct;

  const list = [];
  cleanProducts.forEach((prod, pIdx) => {
    if (prod.is_frame_product || (prod.title && prod.title.toLowerCase().trim() === 'ms work')) {
      const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      const amt = parseFloat(prod.amount !== undefined ? prod.amount : (prod.rounded_total || prod.rate || 0)) || 0;
      const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;
      list.push({
        title: (prod.title || 'MS WORK').toUpperCase(),
        specification: prod.specification || '',
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(prod.specification && prod.specification.trim()),
        units: prod.units || 'LS',
        quantity: q,
        rate: r,
        amount: amt
      });
      return;
    }

    if (alreadyHasFrameProduct) {
      const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      let amt = 0;
      if (prod.custom_amount_override && prod.custom_rounded_total !== undefined) {
        amt = parseFloat(prod.custom_rounded_total) || 0;
      } else if (prod.amount !== undefined && !isNaN(parseFloat(prod.amount)) && parseFloat(prod.amount) > 0) {
        amt = parseFloat(prod.amount);
      } else if (prod.rounded_total !== undefined && parseFloat(prod.rounded_total) > 0) {
        amt = parseFloat(prod.rounded_total);
      } else if (prod.grand_total !== undefined && parseFloat(prod.grand_total) > 0) {
        amt = Math.round(parseFloat(prod.grand_total));
      } else if (prod.rate !== undefined && parseFloat(prod.rate) > 0) {
        amt = Math.round(q * parseFloat(prod.rate));
      }
      const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;

      list.push({
        title: (prod.title || `PRODUCT ${pIdx + 1}`).toUpperCase(),
        specification: prod.specification || '',
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(prod.specification && prod.specification.trim()),
        units: prod.units || 'LS',
        quantity: q,
        rate: r,
        amount: amt
      });
      return;
    }

    let frameItems = [];
    if (Array.isArray(prod.frame_items)) {
      frameItems = prod.frame_items;
    } else if (typeof prod.frame_items === 'string') {
      try { frameItems = JSON.parse(prod.frame_items || '[]'); } catch (e) { frameItems = []; }
    }
    const isFrameIncluded = prod.include_frame !== undefined ? Boolean(prod.include_frame) : (frameItems.length > 0);
    const frameTotal = isFrameIncluded ? frameItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0) : 0;
    const totalFrameSection = prod.total_frame_section !== undefined && prod.total_frame_section > 0
      ? parseFloat(prod.total_frame_section)
      : (frameTotal + (prod.frame_margin_amount || 0));

    if (isFrameIncluded && (totalFrameSection > 0 || frameItems.length > 0) && isSeparateMsWork) {
      // Main Signage
      let mainSignageAmt = 0;
      if (prod.main_signage_total !== undefined && prod.main_signage_total > 0) {
        mainSignageAmt = Math.round(parseFloat(prod.main_signage_total));
      } else if (prod.custom_amount_override && prod.custom_rounded_total !== undefined) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.custom_rounded_total) - totalFrameSection));
      } else if (prod.amount !== undefined && !isNaN(parseFloat(prod.amount)) && parseFloat(prod.amount) > 0) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.amount) - totalFrameSection));
      } else if (prod.rounded_total !== undefined && parseFloat(prod.rounded_total) > 0) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.rounded_total) - totalFrameSection));
      } else if (prod.grand_total !== undefined && parseFloat(prod.grand_total) > 0) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.grand_total) - totalFrameSection));
      } else {
        const matTot = (Array.isArray(prod.material_items) ? prod.material_items : []).reduce((sum, m) => sum + (parseFloat(m.total) || 0), 0);
        mainSignageAmt = Math.round(matTot);
      }

      const mainQty = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      const mainRate = mainQty > 0 ? Number((mainSignageAmt / mainQty).toFixed(2)) : mainSignageAmt;

      list.push({
        title: (prod.title || `PRODUCT ${pIdx + 1}`).toUpperCase(),
        specification: prod.specification || '',
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(prod.specification && prod.specification.trim()),
        units: prod.units || 'LS',
        quantity: mainQty,
        rate: mainRate,
        amount: mainSignageAmt
      });

      // MS Work (Separate Product)
      const frameAmt = Math.round(totalFrameSection);
      list.push({
        title: 'MS WORK',
        specification: '',
        show_specification: false,
        units: 'LS',
        quantity: 1,
        rate: frameAmt,
        amount: frameAmt
      });
    } else {
      const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      let amt = 0;
      if (prod.custom_amount_override && prod.custom_rounded_total !== undefined) {
        amt = parseFloat(prod.custom_rounded_total) || 0;
      } else if (prod.amount !== undefined && !isNaN(parseFloat(prod.amount)) && parseFloat(prod.amount) > 0) {
        amt = parseFloat(prod.amount);
      } else if (prod.rounded_total !== undefined && parseFloat(prod.rounded_total) > 0) {
        amt = parseFloat(prod.rounded_total);
      } else if (prod.grand_total !== undefined && parseFloat(prod.grand_total) > 0) {
        amt = Math.round(parseFloat(prod.grand_total));
      } else if (prod.rate !== undefined && parseFloat(prod.rate) > 0) {
        amt = Math.round(q * parseFloat(prod.rate));
      }
      const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;

      list.push({
        title: (prod.title || `PRODUCT ${pIdx + 1}`).toUpperCase(),
        specification: prod.specification || '',
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(prod.specification && prod.specification.trim()),
        units: prod.units || 'LS',
        quantity: q,
        rate: r,
        amount: amt
      });
    }
  });

  return list;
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
      // --- FORMAT 1: OFFICIAL CLIENT QUOTATION EXCEL ---
      sheet.columns = [
        { width: 6 },   // A - SL NO
        { width: 36 },  // B - DESCRIPTION
        { width: 6 },   // C - UNITS
        { width: 8 },   // D - QUANTITY
        { width: 18 },  // E - RATE (₹)
        { width: 22 }   // F - AMOUNT (₹)
      ];

      // 1. Header Company Info Block
      sheet.mergeCells('A1:B2');
      sheet.getRow(1).height = 26;
      sheet.getRow(2).height = 26;

      const logoBuf = getImageBuffer(path.join(__dirname, '../uploads/interext-logo.png')) ||
                      getImageBuffer(path.join(__dirname, '../../client/public/interext-logo.png'));
      if (logoBuf) {
        const logoId = workbook.addImage({ buffer: logoBuf, extension: 'png' });
        const dim = getScaledDimensions(logoBuf, 170, 50);
        sheet.addImage(logoId, {
          tl: { col: 0.1, row: 0.1 },
          ext: dim
        });
      }

      sheet.mergeCells('C1:F2');
      const addressCell = sheet.getCell('C1');
      addressCell.value = 'Vengallor - Kolani Bypass Road, Manakkad P.O.\nThodupuzha, Idukki District, Kerala Pin: 685608\nMob: +91 4862 225 915 | +91 9562 112 224\nWeb: www.interext.in | Email: info@interext.in';
      addressCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF000000' } };
      addressCell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };

      sheet.addRow([]); // Blank Row 3
      sheet.getRow(3).height = 8;

      // 2. PEACH QUOTATION BANNER (#F5D0A9) WITH SOLID BLACK BORDERS
      sheet.mergeCells('A4:F4');
      sheet.getRow(4).height = 26;
      const bannerCell = sheet.getCell('A4');
      bannerCell.value = data.document_title || 'QUOTATION';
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
      sheet.getRow(5).height = 8;

      // 3. CLIENT & SITE METADATA BLOCK (Rows 6-8: Exact 50% / 50% split)
      sheet.getRow(6).height = 20;
      sheet.getRow(7).height = 20;
      sheet.getRow(8).height = 20;

      sheet.mergeCells('A6:C6');
      sheet.mergeCells('A7:C7');
      sheet.mergeCells('A8:C8');
      sheet.mergeCells('D6:F6');
      sheet.mergeCells('D7:F7');
      sheet.mergeCells('D8:F8');

      sheet.getCell('A6').value = {
        richText: [
          { text: 'CLIENT NAME :  ', font: { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } } },
          { text: (data.client_name || '-').toUpperCase(), font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } }
        ]
      };
      sheet.getCell('A6').alignment = { horizontal: 'left', vertical: 'middle' };

      sheet.getCell('A7').value = {
        richText: [
          { text: 'SITE ADDRESS :  ', font: { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } } },
          { text: (data.site_address || data.place || '-').toUpperCase(), font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } }
        ]
      };
      sheet.getCell('A7').alignment = { horizontal: 'left', vertical: 'middle' };

      if (data.contact_number) {
        sheet.getCell('A8').value = {
          richText: [
            { text: 'CONTACT :  ', font: { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } } },
            { text: String(data.contact_number).toUpperCase(), font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } }
          ]
        };
      } else {
        sheet.getCell('A8').value = '';
      }
      sheet.getCell('A8').alignment = { horizontal: 'left', vertical: 'middle' };

      const formattedDate = formatIndianDate(data.quote_date) || data.quote_date || formatIndianDate(new Date());
      sheet.getCell('D6').value = {
        richText: [
          { text: 'DATE :  ', font: { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } } },
          { text: formattedDate, font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } }
        ]
      };
      sheet.getCell('D6').alignment = { horizontal: 'right', vertical: 'middle' };

      const siteIdVal = data.site_id || (data.quote_id ? `IEPL/26-27/${String(data.quote_id).split('-').pop()}` : '-');
      sheet.getCell('D7').value = {
        richText: [
          { text: 'SITE ID :  ', font: { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } } },
          { text: siteIdVal, font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } }
        ]
      };
      sheet.getCell('D7').alignment = { horizontal: 'right', vertical: 'middle' };

      const quoteNoVal = data.quote_no || (data.quote_id ? String(data.quote_id).split('-').pop() : '-');
      sheet.getCell('D8').value = {
        richText: [
          { text: 'Quot No :  ', font: { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } } },
          { text: quoteNoVal, font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } }
        ]
      };
      sheet.getCell('D8').alignment = { horizontal: 'right', vertical: 'middle' };

      for (let c = 1; c <= 6; c++) {
        const colLetter = String.fromCharCode(64 + c);
        sheet.getCell(`${colLetter}8`).border = {
          bottom: { style: 'thin', color: { argb: 'FF000000' } }
        };
      }

      sheet.addRow([]); // Blank Row 9
      sheet.getRow(9).height = 8;

      const isCombinedExcel = isQuotation && (data.optionsViewMode === 'combined' || data.optionsViewMode === 'all' || (!data.optionsViewMode && Array.isArray(data.options) && data.options.length > 1)) && Array.isArray(data.options) && data.options.length > 1;

      if (isCombinedExcel) {
        // --- MULTI-OPTION COMBINED STACKED TABLES (REQUIRED FORMAT) ---
        data.options.forEach((opt, optIdx) => {
          if (optIdx > 0) {
            sheet.addRow([]); // Spacer between options
            sheet.getRow(sheet.rowCount).height = 8;
          }

          // A. Soft Salmon/Peach Option Header Bar (#FAD4C0)
          const optHeaderRow = sheet.addRow([(opt.title || `OPTION ${optIdx + 1}`).toUpperCase(), '', '', '', '', '']);
          optHeaderRow.height = 24;
          const optHNum = optHeaderRow.number;
          sheet.mergeCells(`A${optHNum}:F${optHNum}`);
          const optHCell = sheet.getCell(`A${optHNum}`);
          optHCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF000000' } };
          optHCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAD4C0' } };
          optHCell.alignment = { horizontal: 'center', vertical: 'middle' };
          ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
            sheet.getCell(`${c}${optHNum}`).border = {
              top: { style: 'thin', color: { argb: 'FF000000' } },
              bottom: { style: 'thin', color: { argb: 'FF000000' } },
              left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
              right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
            };
          });

          // B. Main Specifications Table Header (#0F2C59 Navy)
          const thRow = sheet.addRow(['SL NO', 'DESCRIPTION', 'UNITS', 'QUANTITY', 'RATE (₹)', 'AMOUNT (₹)']);
          thRow.height = 24;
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

          // C. Option Line Items
          const optExportProducts = getExportProductList({ ...data, ...opt, products: opt.products, quotation_line_items: opt.quotation_line_items });

          optExportProducts.forEach((p, pIdx) => {
            const pTitle = (p.title || `Product ${pIdx + 1}`).toUpperCase();
            const pSpec = (p.specification && p.specification.trim() && p.show_specification === true) ? p.specification.trim() : '';
            const pUnits = p.units || 'LS';
            const pQty = parseFloat(p.quantity !== undefined ? p.quantity : 1) || 1;
            const pRate = parseFloat(p.rate !== undefined ? p.rate : (p.rounded_total || 0)) || 0;
            const pAmt = parseFloat(p.amount !== undefined ? p.amount : (pQty * pRate)) || 0;

            const itemRow = sheet.addRow([
              pIdx + 1,
              pTitle,
              pUnits,
              pQty,
              `${pRate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              `${pAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            ]);

            const specLines = pSpec ? pSpec.split('\n').length : 0;
            itemRow.height = pSpec ? Math.max(38, 22 + (specLines * 16)) : 28;

            itemRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            itemRow.getCell(2).alignment = { wrapText: true, vertical: 'middle', horizontal: 'left' };
            itemRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            itemRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            itemRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
            itemRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

            if (pSpec) {
              itemRow.getCell(2).value = {
                richText: [
                  { text: `${pTitle}\n`, font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } },
                  { text: pSpec, font: { name: 'Calibri', size: 8.5, bold: false, color: { argb: 'FF64748B' } } }
                ]
              };
            } else {
              itemRow.getCell(2).value = pTitle;
              itemRow.getCell(2).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
            }

            itemRow.eachCell((cell) => {
              cell.border = {
                top: { style: 'thin', color: { argb: 'FF000000' } },
                bottom: { style: 'thin', color: { argb: 'FF000000' } },
                left: { style: 'thin', color: { argb: 'FF000000' } },
                right: { style: 'thin', color: { argb: 'FF000000' } }
              };
            });
            itemRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true };
            itemRow.getCell(3).font = { name: 'Calibri', size: 9.5, bold: true };
            itemRow.getCell(4).font = { name: 'Calibri', size: 9.5, bold: true };
            itemRow.getCell(5).font = { name: 'Calibri', size: 9.5, bold: true };
            itemRow.getCell(6).font = { name: 'Calibri', size: 10, bold: true };
          });

          // D. Option Subtotal
          const optSubtotal = optExportProducts.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const subtotalRow = sheet.addRow(['TOTAL AMOUNT', '', '', '', '', `₹${optSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
          subtotalRow.height = 24;
          const subtotalRowNum = subtotalRow.number;
          sheet.mergeCells(`A${subtotalRowNum}:E${subtotalRowNum}`);
          const subtotalLabelCell = sheet.getCell(`A${subtotalRowNum}`);
          subtotalLabelCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
          subtotalLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          subtotalLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };
          subtotalLabelCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FF000000' } } };

          const subtotalValCell = sheet.getCell(`F${subtotalRowNum}`);
          subtotalValCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
          subtotalValCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          subtotalValCell.alignment = { horizontal: 'right', vertical: 'middle' };
          subtotalValCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };

          // E. Option GST
          const optIsTax = opt.include_tax !== undefined ? Boolean(opt.include_tax) : (data.include_tax !== false && !data.hide_tax);
          const optTransportAmt = getTransportationCharges(opt);
          const optTaxable = Math.max(0, optSubtotal - optTransportAmt);
          const optGstAmount = optIsTax ? Math.round(optTaxable * 0.18) : 0;
          if (optIsTax) {
            const gstRow = sheet.addRow(['ADD 18% GST', '', '', '', '', `₹${optGstAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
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

          // F. Option Total (including Tax) (#6B21A8 Dark Purple)
          const optTotalTax = optSubtotal + optGstAmount;
          const gtRow = sheet.addRow(['TOTAL AMOUNT (INCLUDING TAX)', '', '', '', '', `₹${optTotalTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
          gtRow.height = 26;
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

          // G. Option Total Amount in Words
          const optWords = opt.amount_in_words || numberToIndianRupeesWords(optTotalTax);
          const wordsRow = sheet.addRow([`TOTAL AMOUNT IN WORDS:  ${optWords}`, '', '', '', '', '']);
          wordsRow.height = 24;
          const wordsRowNum = wordsRow.number;
          sheet.mergeCells(`A${wordsRowNum}:F${wordsRowNum}`);
          const wordsCell = sheet.getCell(`A${wordsRowNum}`);
          wordsCell.font = { name: 'Calibri', size: 9.5, bold: true, italic: true, color: { argb: 'FF3B0764' } };
          wordsCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF5FF' } };
          wordsCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
            sheet.getCell(`${c}${wordsRowNum}`).border = {
              top: { style: 'thin', color: { argb: 'FF000000' } },
              bottom: { style: 'thin', color: { argb: 'FF000000' } },
              left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
              right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
            };
          });
        });
      } else {
        // --- SINGLE OPTION TABLE (THE CURRENT WAY) ---
        // 4. MAIN SPECIFICATIONS TABLE HEADER (#0F2C59 Navy)
        sheet.getRow(10).height = 24;
        const thRow = sheet.getRow(10);
        thRow.values = ['SL NO', 'DESCRIPTION', 'UNITS', 'QUANTITY', 'RATE (₹)', 'AMOUNT (₹)'];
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

        // Multi-Product Specifications List
        const exportProducts = getExportProductList(data);

        exportProducts.forEach((p, pIdx) => {
          const pTitle = (p.title || `Product ${pIdx + 1}`).toUpperCase();
          const pSpec = (p.specification && p.specification.trim() && p.show_specification === true) ? p.specification.trim() : '';
          const pUnits = p.units || 'LS';
          const pQty = parseFloat(p.quantity !== undefined ? p.quantity : 1) || 1;
          const pRate = parseFloat(p.rate !== undefined ? p.rate : (p.rounded_total || 0)) || 0;
          const pAmt = parseFloat(p.amount !== undefined ? p.amount : (pQty * pRate)) || 0;

          const itemRow = sheet.addRow([
            pIdx + 1,
            pTitle,
            pUnits,
            pQty,
            `${pRate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            `${pAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          ]);

          const specLines = pSpec ? pSpec.split('\n').length : 0;
          itemRow.height = pSpec ? Math.max(38, 22 + (specLines * 16)) : 28;

          itemRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
          itemRow.getCell(2).alignment = { wrapText: true, vertical: 'middle', horizontal: 'left' };
          itemRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
          itemRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
          itemRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
          itemRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

          if (pSpec) {
            itemRow.getCell(2).value = {
              richText: [
                { text: `${pTitle}\n`, font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } } },
                { text: pSpec, font: { name: 'Calibri', size: 8.5, bold: false, color: { argb: 'FF64748B' } } }
              ]
            };
          } else {
            itemRow.getCell(2).value = pTitle;
            itemRow.getCell(2).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
          }

          itemRow.eachCell((cell) => {
            cell.border = {
              top: { style: 'thin', color: { argb: 'FF000000' } },
              bottom: { style: 'thin', color: { argb: 'FF000000' } },
              left: { style: 'thin', color: { argb: 'FF000000' } },
              right: { style: 'thin', color: { argb: 'FF000000' } }
            };
          });
          itemRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true };
          itemRow.getCell(3).font = { name: 'Calibri', size: 9.5, bold: true };
          itemRow.getCell(4).font = { name: 'Calibri', size: 9.5, bold: true };
          itemRow.getCell(5).font = { name: 'Calibri', size: 9.5, bold: true };
          itemRow.getCell(6).font = { name: 'Calibri', size: 10, bold: true };
        });

        // Calculate Subtotal, GST, Custom Adjustments, and Total
        const subtotalAmount = exportProducts.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);

        const isTaxEnabled = data.include_tax === true || (data.tax_enabled === true && !data.hide_tax && (data.gst_percent !== 0 && data.gst_percent !== '0'));
        const transportTotal = getTransportationCharges(data);
        const taxableSubtotal = Math.max(0, subtotalAmount - transportTotal);
        const gstPercent = data.gst_percent !== undefined ? parseFloat(data.gst_percent) : 18;
        const gstAmount = !isTaxEnabled
          ? 0
          : (data.gst_amount !== undefined && data._customGstAmount
              ? parseFloat(data.gst_amount)
              : Math.round(taxableSubtotal * (gstPercent / 100)));

        const taxPrefix = data.tax_prefix || 'ADD';
        const taxLabel = data.tax_label || 'GST';
        const showSubtotal = data.show_subtotal !== false;
        const subtotalLabel = data.subtotal_label || 'TOTAL AMOUNT';
        const grandTotalLabel = data.grand_total_label || (isTaxEnabled ? 'TOTAL AMOUNT (INCLUDING TAX)' : 'TOTAL AMOUNT (INCLUDING TAX)');

        const customAdjustments = Array.isArray(data.custom_adjustments) ? data.custom_adjustments : [];
        const adjustmentsTotal = customAdjustments.reduce((sum, adj) => {
          const amt = parseFloat(adj.amount) || 0;
          return adj.type === 'subtract' ? sum - amt : sum + amt;
        }, 0);

        const totalWithGst = subtotalAmount + gstAmount + adjustmentsTotal;

        // 5. TOTAL AMOUNT (SUBTOTAL) ROW
        if (showSubtotal) {
          const subtotalRow = sheet.addRow([subtotalLabel, '', '', '', '', `₹${subtotalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
          subtotalRow.height = 24;
          const subtotalRowNum = subtotalRow.number;
          sheet.mergeCells(`A${subtotalRowNum}:E${subtotalRowNum}`);

          const subtotalLabelCell = sheet.getCell(`A${subtotalRowNum}`);
          subtotalLabelCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
          subtotalLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          subtotalLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };
          subtotalLabelCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FF000000' } } };

          const subtotalValCell = sheet.getCell(`F${subtotalRowNum}`);
          subtotalValCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
          subtotalValCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          subtotalValCell.alignment = { horizontal: 'right', vertical: 'middle' };
          subtotalValCell.border = { top: { style: 'thin', color: { argb: 'FF000000' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FF000000' } } };
        }

        // 5B. ADD GST ROW
        if (isTaxEnabled) {
          const gstRow = sheet.addRow([`${taxPrefix} ${gstPercent}% ${taxLabel}`, '', '', '', '', `₹${gstAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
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

        // 5B-2. DISCOUNT ROWS (SPECIAL DISCOUNT / ROUND OFF)
        customAdjustments.forEach(adj => {
          const amt = parseFloat(adj.amount) || 0;
          const sign = adj.type === 'add' ? '+' : '-';
          const adjRow = sheet.addRow([adj.label || 'Special Discount', '', '', '', '', `${sign}₹${amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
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
        const gtRow = sheet.addRow([grandTotalLabel, '', '', '', '', `₹${totalWithGst.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]);
        gtRow.height = 26;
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
        const wordsLabel = data.amount_in_words_label || 'TOTAL AMOUNT IN WORDS:';
        const amountInWords = data.amount_in_words || numberToIndianRupeesWords(totalWithGst);
        const wordsRow = sheet.addRow([`${wordsLabel}  ${amountInWords}`, '', '', '', '', '']);
        wordsRow.height = 24;
        const wordsRowNum = wordsRow.number;
        sheet.mergeCells(`A${wordsRowNum}:F${wordsRowNum}`);
        const wordsCell = sheet.getCell(`A${wordsRowNum}`);
        wordsCell.font = { name: 'Calibri', size: 9.5, bold: true, italic: true, color: { argb: 'FF3B0764' } };
        wordsCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF5FF' } };
        wordsCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
          sheet.getCell(`${c}${wordsRowNum}`).border = {
            top: { style: 'thin', color: { argb: 'FF000000' } },
            bottom: { style: 'thin', color: { argb: 'FF000000' } },
            left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
            right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
          };
        });
      }

      sheet.addRow([]); // Blank Row
      sheet.getRow(sheet.rowCount).height = 10;

      // 6. LIGHT BLUE TERMS & CONDITIONS (#93C5FD)
      const termsHeaderRow = sheet.addRow(['TERMS & CONDITIONS', '', '', '', '', '']);
      termsHeaderRow.height = 22;
      const termsRowNum = termsHeaderRow.number;
      sheet.mergeCells(`A${termsRowNum}:F${termsRowNum}`);
      const termsHeaderCell = sheet.getCell(`A${termsRowNum}`);
      termsHeaderCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
      termsHeaderCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF93C5FD' } };
      termsHeaderCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
        sheet.getCell(`${c}${termsRowNum}`).border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
          right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
        };
      });

      const defaultTerms = [
        "The above mentioned rate is inclusive of all taxes.",
        "Any additional work, change in the specification, area, scope etc. shall be mutually discussed and agreed.",
        "Purchase Order/ Work Order to be issued before the commencement of the works.",
        "80% of the BOQ value as advance, to be released along with the Purchase Order/ Work Order. Balance 20% to be released immediately after the site erection.",
        "Payments to be transferred to:- Account # 125003970057 , IFSC Code- CNRB0000722, Canara Bank Thodupuzha.",
        "Unloading Charges for trade union persons needs to be settled directly by Client."
      ];

      const termsList = Array.isArray(data.terms) && data.terms.length > 0
        ? data.terms
        : (typeof data.terms_conditions === 'string' && data.terms_conditions.startsWith('[')
            ? (() => { try { return JSON.parse(data.terms_conditions); } catch(e) { return defaultTerms; } })()
            : defaultTerms);

      termsList.forEach((term, idx) => {
        const tRow = sheet.addRow([idx + 1, term, '', '', '', '']);
        const approxLines = Math.max(1, Math.ceil(term.length / 85));
        tRow.height = Math.max(20, approxLines * 16);
        const r = tRow.number;
        sheet.mergeCells(`B${r}:F${r}`);

        sheet.getCell(`A${r}`).font = { name: 'Calibri', size: 9, bold: true };
        sheet.getCell(`A${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
        sheet.getCell(`B${r}`).font = { name: 'Calibri', size: 9 };
        sheet.getCell(`B${r}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

        ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
          sheet.getCell(`${c}${r}`).border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
            right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
          };
        });
      });

      // 7. VISUAL DESIGN PROOFS (EXACT 2-COLUMN SIDE-BY-SIDE GRID MATCHING BROWSER SCREENSHOT!)
      const isAcpWork = (data.category || '').toLowerCase().includes('acp') ||
                        (data.category_ref_no || '').startsWith('AW') ||
                        (data.project_title || '').toLowerCase().includes('acp work') ||
                        (data.title || '').toLowerCase().includes('acp work');

      if (!isAcpWork) {
        let productsWithImages = [];

        if (isCombinedExcel) {
          productsWithImages = data.options.map((opt, oIdx) => {
            const optProds = Array.isArray(opt.products) && opt.products.length > 0 ? opt.products : [];
            const primaryP = optProds.find(p => p.images?.signage || p.mockup_image);
            const imgPath = primaryP?.images?.signage || primaryP?.mockup_image || opt.mockup_image;
            const buf = getImageBuffer(imgPath);
            const prodTitle = (primaryP?.title || opt.title || `Product 1`).trim().toUpperCase();
            const displayTitle = `${(opt.title || `OPTION ${oIdx + 1}`).toUpperCase()} : ${prodTitle}`;
            return { prod: primaryP || opt, idx: oIdx, buf, title: displayTitle };
          }).filter(item => !!item.buf);
        } else {
          const visualProducts = (Array.isArray(data.products) && data.products.length > 0)
            ? data.products
            : [{ title: data.project_name || 'Product 1', images: data.images, mockup_image: data.mockup_image }];

          productsWithImages = visualProducts.map((p, idx) => {
            const imgPath = p.images?.signage || p.mockup_image || (idx === 0 ? (data.images?.signage || data.mockup_image) : null);
            const buf = getImageBuffer(imgPath);
            const matchingLine = (Array.isArray(data.quotation_line_items) ? data.quotation_line_items : []).find((l, lIdx) => l.original_index === idx || lIdx === idx);
            const displayTitle = matchingLine?.title || p.title || p.product_name || `PRODUCT ${idx + 1}`;
            return { prod: p, idx, buf, title: String(displayTitle).trim().toUpperCase() };
          }).filter(item => !!item.buf);
        }

        if (productsWithImages.length > 0) {
          sheet.addRow([]); // Blank spacer
          sheet.getRow(sheet.rowCount).height = 10;

          // Main amber banner (exact match for browser VISUAL DESIGN PROOFS)
          const proofsBanner = sheet.addRow(['VISUAL DESIGN PROOFS', '', '', '', '', '']);
          sheet.mergeCells(`A${proofsBanner.number}:F${proofsBanner.number}`);
          proofsBanner.height = 24;
          const pBCell = proofsBanner.getCell(1);
          pBCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF78350F' } };
          pBCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          pBCell.alignment = { horizontal: 'center', vertical: 'middle' };
          ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
            sheet.getCell(`${c}${proofsBanner.number}`).border = {
              top: { style: 'thin', color: { argb: 'FF000000' } },
              bottom: { style: 'thin', color: { argb: 'FF000000' } },
              left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
              right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
            };
          });

          // Single product with image -> Full width card (Cols A..F)
          if (productsWithImages.length === 1) {
            sheet.addRow([]);
            sheet.getRow(sheet.rowCount).height = 8;

            const p1 = productsWithImages[0];
            const headerRow = sheet.addRow([isCombinedExcel ? p1.title : `ITEM 1: ${p1.title}`, '', '', '', '', '']);
            headerRow.height = 24;
            const hRowNum = headerRow.number;
            sheet.mergeCells(`A${hRowNum}:F${hRowNum}`);
            const h1Cell = sheet.getCell(`A${hRowNum}`);
            h1Cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
            h1Cell.alignment = { horizontal: 'center', vertical: 'middle' };
            ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
              sheet.getCell(`${c}${hRowNum}`).border = {
                top: { style: 'thin', color: { argb: 'FF000000' } },
                bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
                right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
              };
            });

            const numCardRows = 14;
            const startBodyRow = hRowNum + 1;
            for (let r = 0; r < numCardRows; r++) {
              const bRow = sheet.addRow(['', '', '', '', '', '']);
              bRow.height = 18;
              const bRowNum = bRow.number;
              sheet.getCell(`A${bRowNum}`).border = { left: { style: 'thin', color: { argb: 'FF000000' } } };
              sheet.getCell(`F${bRowNum}`).border = { right: { style: 'thin', color: { argb: 'FF000000' } } };
              if (r === numCardRows - 1) {
                ['A', 'B', 'C', 'D', 'E', 'F'].forEach(c => {
                  sheet.getCell(`${c}${bRowNum}`).border = {
                    bottom: { style: 'thin', color: { argb: 'FF000000' } },
                    left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
                    right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
                  };
                });
              }
            }
            const endBodyRow = startBodyRow + numCardRows - 1;

            const id1 = workbook.addImage({ buffer: p1.buf, extension: 'png' });
            const dim1 = getScaledDimensions(p1.buf, 480, 230);
            const pos1 = getCenteredPosition(1, 6, startBodyRow, endBodyRow, dim1.width, dim1.height, sheet);
            sheet.addImage(id1, { tl: pos1, ext: dim1 });

          } else {
            // 2 or more products -> STRICT 2-COLUMN SIDE-BY-SIDE CARDS
            for (let i = 0; i < productsWithImages.length; i += 2) {
              sheet.addRow([]);
              sheet.getRow(sheet.rowCount).height = 8;

              const p1 = productsWithImages[i];
              const p2 = productsWithImages[i + 1] || null;

              const headerRow = sheet.addRow(['', '', '', '', '', '']);
              headerRow.height = 24;
              const hRowNum = headerRow.number;

              // Card 1 Header (Cols A..C)
              sheet.mergeCells(`A${hRowNum}:C${hRowNum}`);
              const h1Cell = sheet.getCell(`A${hRowNum}`);
              h1Cell.value = isCombinedExcel ? p1.title : `ITEM ${p1.idx + 1}: ${p1.title}`;
              h1Cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
              h1Cell.alignment = { horizontal: 'center', vertical: 'middle' };
              ['A', 'B', 'C'].forEach(c => {
                sheet.getCell(`${c}${hRowNum}`).border = {
                  top: { style: 'thin', color: { argb: 'FF000000' } },
                  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                  left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
                  right: c === 'C' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
                };
              });

              // Card 2 Header (Cols D..F)
              if (p2) {
                sheet.mergeCells(`D${hRowNum}:F${hRowNum}`);
                const h2Cell = sheet.getCell(`D${hRowNum}`);
                h2Cell.value = isCombinedExcel ? p2.title : `ITEM ${p2.idx + 1}: ${p2.title}`;
                h2Cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
                h2Cell.alignment = { horizontal: 'center', vertical: 'middle' };
                ['D', 'E', 'F'].forEach(c => {
                  sheet.getCell(`${c}${hRowNum}`).border = {
                    top: { style: 'thin', color: { argb: 'FF000000' } },
                    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                    left: c === 'D' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
                    right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
                  };
                });
              }

              // Body rows for this pair (14 rows x 18pt = 252pt ~ 335px frame)
              const numCardRows = 14;
              const startBodyRow = hRowNum + 1;
              for (let r = 0; r < numCardRows; r++) {
                const bRow = sheet.addRow(['', '', '', '', '', '']);
                bRow.height = 18;
                const bRowNum = bRow.number;

                // Card 1 side & bottom borders
                sheet.getCell(`A${bRowNum}`).border = { left: { style: 'thin', color: { argb: 'FF000000' } } };
                sheet.getCell(`C${bRowNum}`).border = { right: { style: 'thin', color: { argb: 'FF000000' } } };

                // Card 2 side & bottom borders
                if (p2) {
                  sheet.getCell(`D${bRowNum}`).border = { left: { style: 'thin', color: { argb: 'FF000000' } } };
                  sheet.getCell(`F${bRowNum}`).border = { right: { style: 'thin', color: { argb: 'FF000000' } } };
                }

                if (r === numCardRows - 1) {
                  ['A', 'B', 'C'].forEach(c => {
                    sheet.getCell(`${c}${bRowNum}`).border = {
                      bottom: { style: 'thin', color: { argb: 'FF000000' } },
                      left: c === 'A' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
                      right: c === 'C' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
                    };
                  });
                  if (p2) {
                    ['D', 'E', 'F'].forEach(c => {
                      sheet.getCell(`${c}${bRowNum}`).border = {
                        bottom: { style: 'thin', color: { argb: 'FF000000' } },
                        left: c === 'D' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined,
                        right: c === 'F' ? { style: 'thin', color: { argb: 'FF000000' } } : undefined
                      };
                    });
                  }
                }
              }
              const endBodyRow = startBodyRow + numCardRows - 1;

              // Place Image 1 inside Card 1 (Cols 1..3)
              const id1 = workbook.addImage({ buffer: p1.buf, extension: 'png' });
              const dim1 = getScaledDimensions(p1.buf, 340, 230);
              const pos1 = getCenteredPosition(1, 3, startBodyRow, endBodyRow, dim1.width, dim1.height, sheet);
              sheet.addImage(id1, { tl: pos1, ext: dim1 });

              // Place Image 2 inside Card 2 (Cols 4..6)
              if (p2) {
                const id2 = workbook.addImage({ buffer: p2.buf, extension: 'png' });
                const dim2 = getScaledDimensions(p2.buf, 340, 230);
                const pos2 = getCenteredPosition(4, 6, startBodyRow, endBodyRow, dim2.width, dim2.height, sheet);
                sheet.addImage(id2, { tl: pos2, ext: dim2 });
              }
            }
          }
        }
      }

    } else {
      // --- FORMAT 2: BOQ ESTIMATE FORMAT (EXACT MATCH FOR MOCKUP LAYOUT) ---
      // Resolve Active Product for BOQ Estimate View
      let activeProd = null;
      if (Array.isArray(data.products) && data.products.length > 0) {
        const pIdx = typeof data.activeProductIndex === 'number'
          ? Math.min(Math.max(0, data.activeProductIndex), data.products.length - 1)
          : 0;
        activeProd = data.products[pIdx];
      } else {
        activeProd = data;
      }

      let materialItems = activeProd.material_items || data.material_items || [];
      if (typeof materialItems === 'string') {
        try { materialItems = JSON.parse(materialItems); } catch (e) { materialItems = []; }
      }
      if (!Array.isArray(materialItems)) materialItems = [];

      let frameItems = activeProd.frame_items || data.frame_items || [];
      if (typeof frameItems === 'string') {
        try { frameItems = JSON.parse(frameItems); } catch (e) { frameItems = []; }
      }
      if (!Array.isArray(frameItems)) frameItems = [];

      let rawExpenses = activeProd.expenses || data.expenses || {};
      if (typeof rawExpenses === 'string') {
        try { rawExpenses = JSON.parse(rawExpenses); } catch (e) { rawExpenses = {}; }
      }

      const isFrameIncluded = activeProd.include_frame !== undefined
        ? Boolean(activeProd.include_frame)
        : (data.include_frame !== undefined ? Boolean(data.include_frame) : frameItems.length > 0);
      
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
        { label1: `Client : ${data.client_name || activeProd.client_name || '-'}`, label2: `Date : ${data.quote_date || (data.created_at ? data.created_at.split('T')[0] : new Date().toISOString().split('T')[0])}` },
        { label1: `Contact : ${data.contact_number || activeProd.contact_number || '-'}`, label2: `Designer : ${data.designer_name || activeProd.designer_name || '-'}` },
        { label1: `Place : ${data.place || activeProd.place || '-'}`, label2: `Estimator : ${data.estimator_name || activeProd.estimator_name || '-'}` }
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
      materialItems.forEach(item => {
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

      // Structure & Frame Materials Rows (if included)
      let currentSlNo = materialItems.length + 1;
      let frameSubtotal = 0;
      if (isFrameIncluded) {
        frameItems.forEach(item => {
          const itemWeight = item.kg !== undefined ? parseFloat(item.kg) : (parseFloat(String(item.description || item.name || '').match(/([\d.]+)\s*kg/i)?.[1]) || 1);
          const itemQty = parseFloat(item.qty !== undefined ? item.qty : (item.sqft !== undefined ? item.sqft : 1)) || 0;
          const itemRate = parseFloat(item.rate) || 0;
          const fallbackVal = Number((itemWeight * itemQty * itemRate).toFixed(2));
          const val = parseFloat(item.amount !== undefined ? item.amount : (item.total !== undefined ? item.total : fallbackVal)) || 0;
          frameSubtotal += val;
          const r = sheet.getRow(currRow);
          r.height = 20;
          r.getCell(1).value = currentSlNo++;
          r.getCell(2).value = item.name || 'Frame Support';
          r.getCell(3).value = item.description || item.size || '-';
          r.getCell(4).value = item.unit || 'Nos';
          r.getCell(5).value = itemQty;
          r.getCell(6).value = itemRate;
          r.getCell(7).value = val;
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
      }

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

      if (Array.isArray(rawExpenses)) {
        rawExpenses.forEach(item => {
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
      } else if (rawExpenses && typeof rawExpenses === 'object') {
        Object.entries(rawExpenses).forEach(([k, valRaw]) => {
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
      const hasFrame = data.include_frame && (data.frame_total > 0 || (Array.isArray(data.frame_items) && data.frame_items.length > 0));
      const signageSubtotal = (data.material_total || 0) + (data.expenses_total || expensesSubtotal);
      const totRow = sheet.getRow(currRow);
      totRow.height = 22;
      sheet.mergeCells(`A${currRow}:E${currRow}`);
      totRow.getCell(6).value = hasFrame ? 'TOTAL AMOUNT (MAIN SIGNAGE)' : 'TOTAL';
      totRow.getCell(7).value = signageSubtotal;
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
      const baseForMargin = signageSubtotal;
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

      const mainSignageAmt = data.main_signage_total || (baseForMargin + dtAmount + scAmount);
      const totalAmountRow = sheet.getRow(currRow);
      totalAmountRow.height = 24;
      sheet.mergeCells(`A${currRow}:F${currRow}`);
      totalAmountRow.getCell(1).value = hasFrame ? 'TOTAL (SIGNAGE MATERIALS & CHARGES)' : 'TOTAL AMOUNT';
      totalAmountRow.getCell(7).value = mainSignageAmt;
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

      // Dedicated Structure & Frame Support Row
      if (hasFrame) {
        const fTot = data.frame_total || frameSubtotal || 0;
        const fMarginPct = data.frame_margin_percent !== undefined ? data.frame_margin_percent : 30;
        const fMarginAmt = data.frame_margin_amount !== undefined ? data.frame_margin_amount : Number(((fTot * fMarginPct) / 100).toFixed(2));
        const totalFrameSec = data.total_frame_section || (fTot + fMarginAmt);

        const frameRow = sheet.getRow(currRow);
        frameRow.height = 24;
        sheet.mergeCells(`A${currRow}:F${currRow}`);
        frameRow.getCell(1).value = `Substructure Steel Frame Support (Cost ₹${fTot.toLocaleString()} + ${fMarginPct}% Frame Margin ₹${fMarginAmt.toLocaleString()})`;
        frameRow.getCell(7).value = totalFrameSec;
        frameRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
        frameRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
        for (let col = 1; col <= 7; col++) {
          const colLetter = String.fromCharCode(64 + col);
          const c = sheet.getCell(`${colLetter}${currRow}`);
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; // amber-100
          c.font = { name: 'Calibri', size: 9.5, bold: true };
          c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        }
        currRow++;
      }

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
            children: [new TextRun({ text: 'Mob: +91 4862 225 915 | +91 9562 112 224', size: 13, color: '334155', noProof: true })],
            alignment: AlignmentType.RIGHT,
            spaceAfter: 10
          }),
          new Paragraph({
            children: [new TextRun({ text: 'Web: www.interext.in | Email: info@interext.in', size: 13, color: '334155', noProof: true })],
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

      const docxIsCombined = (data.optionsViewMode === 'combined' || data.optionsViewMode === 'all' || (!data.optionsViewMode && Array.isArray(data.options) && data.options.length > 1)) && Array.isArray(data.options) && data.options.length > 1;

      if (docxIsCombined) {
        // --- MULTI-OPTION COMBINED STACKED TABLES FOR WORD (REQUIRED FORMAT) ---
        data.options.forEach((opt, optIdx) => {
          const optExportProducts = getExportProductList({ ...data, ...opt, products: opt.products, quotation_line_items: opt.quotation_line_items });

          const optTableRows = [
            // Option Peach Banner (#FAD4C0)
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 10000, type: WidthType.DXA },
                  columnSpan: 6,
                  shading: { fill: 'FAD4C0' },
                  margins: { top: 60, bottom: 60, left: 100, right: 100 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [new Paragraph({ children: [new TextRun({ text: (opt.title || `OPTION ${optIdx + 1}`).toUpperCase(), bold: true, color: '000000', size: 20, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })]
                })
              ]
            }),
            // Table Header (#0F2C59 Navy)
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

          // Items
          optExportProducts.forEach((p, pIdx) => {
            const pTitle = (p.title || `Product ${pIdx + 1}`).toUpperCase();
            const pUnits = p.units || 'LS';
            const pQty = parseFloat(p.quantity !== undefined ? p.quantity : 1) || 1;
            const pRate = parseFloat(p.rate !== undefined ? p.rate : (p.rounded_total || 0)) || 0;
            const pAmt = parseFloat(p.amount !== undefined ? p.amount : (pQty * pRate)) || 0;
            const pSpec = (p.specification && p.specification.trim() && p.show_specification === true) ? p.specification.trim() : '';

            const descParagraphs = [
              new Paragraph({ children: [new TextRun({ text: pTitle, bold: true, size: 18, color: '000000', noProof: true })], spaceAfter: pSpec ? 40 : 0 })
            ];
            if (pSpec) {
              descParagraphs.push(
                new Paragraph({ children: [new TextRun({ text: pSpec, size: 15, color: '334155', noProof: true })], spaceAfter: 0 })
              );
            }

            optTableRows.push(
              new TableRow({
                children: [
                  new TableCell({ width: { size: 500, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: String(pIdx + 1), bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
                  new TableCell({ width: { size: 5700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 80, right: 80 }, children: descParagraphs }),
                  new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: pUnits, bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
                  new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: String(pQty), bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
                  new TableCell({ width: { size: 1000, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: pRate.toLocaleString(), bold: true, size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] }),
                  new TableCell({ width: { size: 1400, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: `${pAmt.toLocaleString()}.00`, bold: true, size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
                ]
              })
            );
          });

          // Option Totals
          const optSubtotal = optExportProducts.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          const optIsTax = opt.include_tax !== undefined ? Boolean(opt.include_tax) : (data.include_tax !== false && !data.hide_tax);
          const optTransportAmt = getTransportationCharges(opt);
          const optTaxable = Math.max(0, optSubtotal - optTransportAmt);
          const optGstAmount = optIsTax ? Math.round(optTaxable * 0.18) : 0;
          const optTotalTax = optSubtotal + optGstAmount;
          const optWords = opt.amount_in_words || numberToIndianRupeesWords(optTotalTax);

          // Subtotal Row
          optTableRows.push(
            new TableRow({
              children: [
                new TableCell({ width: { size: 7600, type: WidthType.DXA }, columnSpan: 4, shading: { fill: 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [new Paragraph({ children: [new TextRun({ text: 'TOTAL AMOUNT', bold: true, color: '0F172A', size: 18, noProof: true })], spaceAfter: 0 })] }),
                new TableCell({ width: { size: 2400, type: WidthType.DXA }, columnSpan: 2, shading: { fill: 'F8FAFC' }, margins: { top: 60, bottom: 60, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: `₹${optSubtotal.toLocaleString()}.00`, bold: true, color: '0F172A', size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
              ]
            })
          );

          // GST Row
          if (optIsTax) {
            optTableRows.push(
              new TableRow({
                children: [
                  new TableCell({ width: { size: 7600, type: WidthType.DXA }, columnSpan: 4, shading: { fill: 'F8FAFC' }, margins: { top: 50, bottom: 50, left: 80, right: 80 }, children: [new Paragraph({ children: [new TextRun({ text: 'ADD 18% GST', bold: true, color: '334155', size: 17, noProof: true })], spaceAfter: 0 })] }),
                  new TableCell({ width: { size: 2400, type: WidthType.DXA }, columnSpan: 2, shading: { fill: 'F8FAFC' }, margins: { top: 50, bottom: 50, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: `₹${optGstAmount.toLocaleString()}.00`, bold: true, color: '334155', size: 17, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
                ]
              })
            );
          }

          // Total (Including Tax) Row (#6B21A8)
          optTableRows.push(
            new TableRow({
              children: [
                new TableCell({ width: { size: 7600, type: WidthType.DXA }, columnSpan: 4, shading: { fill: '6B21A8' }, margins: { top: 80, bottom: 80, left: 80, right: 80 }, children: [new Paragraph({ children: [new TextRun({ text: 'TOTAL AMOUNT (INCLUDING TAX)', bold: true, color: 'FFFFFF', size: 19, noProof: true })], spaceAfter: 0 })] }),
                new TableCell({ width: { size: 2400, type: WidthType.DXA }, columnSpan: 2, shading: { fill: '6B21A8' }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: `₹${optTotalTax.toLocaleString()}.00`, bold: true, color: 'FFFFFF', size: 19, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
              ]
            })
          );

          // Amount in Words Row (#FAF5FF)
          optTableRows.push(
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 10000, type: WidthType.DXA },
                  columnSpan: 6,
                  shading: { fill: 'FAF5FF' },
                  margins: { top: 60, bottom: 60, left: 80, right: 80 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'TOTAL AMOUNT IN WORDS:  ', bold: true, color: '3B0764', size: 17, noProof: true }),
                        new TextRun({ text: optWords, bold: true, italics: true, color: '3B0764', size: 17, noProof: true })
                      ],
                      spaceAfter: 0
                    })
                  ]
                })
              ]
            })
          );

          docChildren.push(
            new Table({
              width: { size: 10000, type: WidthType.DXA },
              columnWidths: [500, 5700, 700, 700, 1000, 1400],
              rows: optTableRows
            }),
            new Paragraph({ text: '', spaceAfter: 80 })
          );
        });
      } else {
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

      const docxExportProducts = getExportProductList(data);

      docxExportProducts.forEach((p, pIdx) => {
        const pTitle = (p.title || `Product ${pIdx + 1}`).toUpperCase();
        const pUnits = p.units || 'LS';
        const pQty = parseFloat(p.quantity !== undefined ? p.quantity : 1) || 1;
        const pRate = parseFloat(p.rate !== undefined ? p.rate : (p.rounded_total || 0)) || 0;
        const pAmt = parseFloat(p.amount !== undefined ? p.amount : (pQty * pRate)) || 0;
        const pSpec = (p.specification && p.specification.trim() && p.show_specification === true) ? p.specification.trim() : '';
        const descParagraphs = [
          new Paragraph({ children: [new TextRun({ text: pTitle, bold: true, size: 18, color: '000000', noProof: true })], spaceAfter: pSpec ? 40 : 0 })
        ];

        if (pSpec) {
          descParagraphs.push(
            new Paragraph({
              children: [new TextRun({ text: pSpec, size: 15, color: '334155', noProof: true })],
              spaceAfter: 0
            })
          );
        }

        tableRows.push(
          new TableRow({
            children: [
              new TableCell({ width: { size: 500, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: String(pIdx + 1), bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 5700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 80, right: 80 }, children: descParagraphs }),
              new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: pUnits, bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 700, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: String(pQty), bold: true, size: 18, noProof: true })], alignment: AlignmentType.CENTER, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 1000, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: pRate.toLocaleString(), bold: true, size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] }),
              new TableCell({ width: { size: 1400, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 }, children: [new Paragraph({ children: [new TextRun({ text: `${pAmt.toLocaleString()}.00`, bold: true, size: 18, noProof: true })], alignment: AlignmentType.RIGHT, spaceAfter: 0 })] })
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
      const docxSubtotal = docxExportProducts.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);

      const docxIsTaxEnabled = data.include_tax !== false && data.tax_enabled !== false && !data.hide_tax && (data.gst_percent !== 0 && data.gst_percent !== '0');
      const docxTransportTotal = getTransportationCharges(data);
      const docxTaxableSubtotal = Math.max(0, docxSubtotal - docxTransportTotal);
      const docxGstPercent = data.gst_percent !== undefined ? parseFloat(data.gst_percent) : 18;
      const docxGstAmount = !docxIsTaxEnabled
        ? 0
        : (data.gst_amount !== undefined && data._customGstAmount
            ? parseFloat(data.gst_amount)
            : Math.round(docxTaxableSubtotal * (docxGstPercent / 100)));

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

      // 5B-2. DISCOUNT ROWS (SPECIAL DISCOUNT / ROUND OFF)
      docxAdjustments.forEach(adj => {
        const amt = parseFloat(adj.amount) || 0;
        const sign = adj.type === 'add' ? '+' : '-';
        docxTotalsRows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 7200, type: WidthType.DXA },
                shading: { fill: adj.type === 'add' ? 'ECFDF5' : 'FDF2F8' },
                margins: { top: 50, bottom: 50, left: 100, right: 100 },
                borders: { top: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, bottom: { style: BorderStyle.SINGLE, size: 2, color: 'E2E8F0' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.NONE } },
                children: [new Paragraph({ children: [new TextRun({ text: adj.label || 'Special Discount', bold: true, color: '334155', size: 17, noProof: true })], spaceAfter: 0 })]
              }),
              new TableCell({
                width: { size: 2800, type: WidthType.DXA },
                shading: { fill: adj.type === 'add' ? 'ECFDF5' : 'FDF2F8' },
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
      }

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

      // 7. Embed Approved Signage Design Proof Images in Word (Unless ACP Work)
      const isWordAcpWork = (data.category || '').toLowerCase().includes('acp') || (data.category_ref_no || '').startsWith('AW');
      if (!isWordAcpWork) {
        if (docxIsCombined) {
          data.options.forEach((opt, oIdx) => {
            const optProds = Array.isArray(opt.products) && opt.products.length > 0 ? opt.products : [];
            const primaryP = optProds.find(p => p.images?.signage || p.mockup_image);
            const imgPath = primaryP?.images?.signage || primaryP?.mockup_image || opt.mockup_image;
            const signageBuf = getImageBuffer(imgPath);
            if (signageBuf) {
              const prodTitle = (primaryP?.title || opt.title || `Product 1`).trim().toUpperCase();
              const label = `${(opt.title || `OPTION ${oIdx + 1}`).toUpperCase()} : ${prodTitle}`;
              docChildren.push(
                new Paragraph({ text: '', spaceBefore: 120 }),
                new Paragraph({
                  children: [new TextRun({ text: label, bold: true, size: 20, color: '0F2C59' })],
                  alignment: AlignmentType.CENTER,
                  spaceAfter: 80
                }),
                new Paragraph({
                  children: [
                    new ImageRun({
                      data: signageBuf,
                      transformation: { width: 380, height: 240 }
                    })
                  ],
                  alignment: AlignmentType.CENTER
                })
              );
            }
          });
        } else {
          const visualProducts = (Array.isArray(data.products) && data.products.length > 0)
            ? data.products
            : [{ title: data.project_name || 'Product 1', images: data.images, mockup_image: data.mockup_image }];

          visualProducts.forEach((prod, pIdx) => {
            const signageImg = prod.images?.signage || prod.mockup_image || (pIdx === 0 ? (data.images?.signage || data.mockup_image) : null);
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
        }
      }

    } else {
      // --- FORMAT 2: BOQ ESTIMATE SPREADSHEET WORD DOCUMENT (EXACT SPREADSHEET LAYOUT MATCH) ---
      let activeProd = null;
      if (Array.isArray(data.products) && data.products.length > 0) {
        const pIdx = typeof data.activeProductIndex === 'number'
          ? Math.min(Math.max(0, data.activeProductIndex), data.products.length - 1)
          : 0;
        activeProd = data.products[pIdx];
      } else {
        activeProd = data;
      }

      let materialItems = activeProd.material_items || data.material_items || [];
      if (typeof materialItems === 'string') {
        try { materialItems = JSON.parse(materialItems); } catch (e) { materialItems = []; }
      }
      if (!Array.isArray(materialItems)) materialItems = [];

      let frameItems = activeProd.frame_items || data.frame_items || [];
      if (typeof frameItems === 'string') {
        try { frameItems = JSON.parse(frameItems); } catch (e) { frameItems = []; }
      }
      if (!Array.isArray(frameItems)) frameItems = [];

      let rawExpenses = activeProd.expenses || data.expenses || {};
      if (typeof rawExpenses === 'string') {
        try { rawExpenses = JSON.parse(rawExpenses); } catch (e) { rawExpenses = {}; }
      }

      const isFrameIncluded = activeProd.include_frame !== undefined
        ? Boolean(activeProd.include_frame)
        : (data.include_frame !== undefined ? Boolean(data.include_frame) : frameItems.length > 0);

      const sigBuf = getImageBuffer(activeProd.images?.signage || data.images?.signage || activeProd.mockup_image || data.mockup_image);
      const dayBuf = getImageBuffer(activeProd.images?.day_view || data.images?.day_view);
      const nightBuf = getImageBuffer(activeProd.images?.night_view || data.images?.night_view);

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
                    new Paragraph({ children: [createRun('Client : ', { bold: true, size: 18 }), createRun(data.client_name || activeProd?.client_name || '-', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Contact : ', { bold: true, size: 18 }), createRun(data.contact_number || activeProd?.contact_number || '-', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Place : ', { bold: true, size: 18 }), createRun(data.place || activeProd?.place || '-', { size: 18 })] })
                  ]
                }),
                new TableCell({
                  width: { size: 5000, type: WidthType.DXA },
                  shading: { fill: 'D1E7DD' },
                  margins: { top: 80, bottom: 80, left: 140, right: 140 },
                  borders: { top: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 4, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 4, color: '000000' } },
                  children: [
                    new Paragraph({ children: [createRun('Date : ', { bold: true, size: 18 }), createRun(data.quote_date || (data.created_at ? data.created_at.split('T')[0] : new Date().toISOString().split('T')[0]), { size: 18 })] }),
                    new Paragraph({ children: [createRun('Designer : ', { bold: true, size: 18 }), createRun(data.designer_name || activeProd?.designer_name || '-', { size: 18 })] }),
                    new Paragraph({ children: [createRun('Estimator : ', { bold: true, size: 18 }), createRun(data.estimator_name || activeProd?.estimator_name || '-', { size: 18 })] })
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
      materialItems.forEach((item, idx) => {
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

      let wordSlNo = materialItems.length + 1;

      // Structure & Frame Materials Rows (if included)
      const docxFrameItems = isFrameIncluded ? frameItems : [];
      let docxFrameSubtotal = 0;
      docxFrameItems.forEach(item => {
        const itemWeight = item.kg !== undefined ? parseFloat(item.kg) : (parseFloat(String(item.description || item.name || '').match(/([\d.]+)\s*kg/i)?.[1]) || 1);
        const qty = parseFloat(item.qty !== undefined ? item.qty : (item.sqft !== undefined ? item.sqft : 1)) || 0;
        const rate = parseFloat(item.rate) || 0;
        const fallbackVal = Number((itemWeight * qty * rate).toFixed(2));
        const val = parseFloat(item.amount !== undefined ? item.amount : (item.total !== undefined ? item.total : fallbackVal)) || 0;
        docxFrameSubtotal += val;
        const name = item.name || 'Frame Support';
        const size = item.description || item.size || '-';
        const unit = item.unit || 'Nos';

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
      });

      let docxExpensesSubtotal = 0;

      if (Array.isArray(rawExpenses)) {
        rawExpenses.forEach(item => {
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
      } else if (rawExpenses && typeof rawExpenses === 'object') {
        Object.entries(rawExpenses).forEach(([k, valRaw]) => {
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
      const hasWordFrame = isFrameIncluded && (docxFrameItems.length > 0 || (activeProd.frame_total || data.frame_total) > 0);
      const signageDocxSubtotal = (parseFloat(activeProd.material_total || data.material_total) || 0) + (parseFloat(activeProd.expenses_total || data.expenses_total) || docxExpensesSubtotal);
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 5100, type: WidthType.DXA }, columnSpan: 6, shading: { fill: 'FDBA74' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(hasWordFrame ? 'TOTAL AMOUNT (MAIN SIGNAGE)' : 'TOTAL', { bold: true, size: 16 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: 'FDBA74' }, margins: defaultCellMargins, children: [new Paragraph({ children: [createRun(`₹${signageDocxSubtotal.toLocaleString()}`, { bold: true, size: 16 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // Split Service Charge (15% Design & Operational + 25% Service Charge)
      const baseForWordMargin = signageDocxSubtotal;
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

      const mainSignageWordAmt = data.main_signage_total || (baseForWordMargin + dtDocxAmount + scDocxAmount);
      // TOTAL AMOUNT Row (#4ADE80 Bright Green)
      leftTableRows.push(
        new TableRow({
          children: [
            new TableCell({ width: { size: 5100, type: WidthType.DXA }, columnSpan: 6, shading: { fill: '4ADE80' }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun(hasWordFrame ? 'TOTAL (SIGNAGE MATERIALS & CHARGES)' : 'TOTAL AMOUNT', { bold: true, size: 17 })], alignment: AlignmentType.RIGHT })] }),
            new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: '4ADE80' }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun(`₹${mainSignageWordAmt.toLocaleString()}`, { bold: true, size: 17 })], alignment: AlignmentType.RIGHT })] })
          ]
        })
      );

      // Dedicated Structure & Frame Support Row
      if (hasWordFrame) {
        const fWordTot = data.frame_total || docxFrameSubtotal || 0;
        const fWordMarginPct = data.frame_margin_percent !== undefined ? data.frame_margin_percent : 30;
        const fWordMarginAmt = data.frame_margin_amount !== undefined ? data.frame_margin_amount : Number(((fWordTot * fWordMarginPct) / 100).toFixed(2));
        const totalFrameWordSec = data.total_frame_section || (fWordTot + fWordMarginAmt);

        leftTableRows.push(
          new TableRow({
            children: [
              new TableCell({ width: { size: 5100, type: WidthType.DXA }, columnSpan: 6, shading: { fill: 'FEF3C7' }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun(`Substructure Steel Frame Support (Cost ₹${fWordTot.toLocaleString()} + ${fWordMarginPct}% Frame Margin ₹${fWordMarginAmt.toLocaleString()})`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] }),
              new TableCell({ width: { size: 1200, type: WidthType.DXA }, shading: { fill: 'FEF3C7' }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, children: [new Paragraph({ children: [createRun(`₹${totalFrameWordSec.toLocaleString()}`, { bold: true, size: 15 })], alignment: AlignmentType.RIGHT })] })
            ]
          })
        );
      }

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
