# Interext Quotation & Estimation System

A full-stack, enterprise-grade web application built for **Interext Pvt. Ltd.** (Signage, Interior, and Exterior Design & Implementation Specialist). 

The system streamlines project estimation, operational expense tracking, profit margin management, and client quotation generation through an interactive, 3-step workflow with multi-format export capabilities.

---

## 🌟 Key Features & Workflow

### 1. **Step 1: Designer View (Metadata & Material Data Grid)**
- **Metadata Management**: Inputs for Project Name, Client Name, Site Address, Date, Quote ID (Auto-generated), and Assigned Designer.
- **Excel-Style Interactive Data Grid**:
  - Pre-seeded dropdown for standard materials (*Acrylic 3mm/5mm, ACP Tray Panels, Projection Frames, LED Modules, Heavy-Duty Power Supplies, Vinyl Stickers/Prints, Copper Wire, Structural Gum, Weatherproof Silicon, CNC Cutting Time, 3D SS Channel Letters, Steel Frame, Flex Banners*).
  - Width ($W$) & Height ($H$) inputs with **automatic SQFT calculation** ($W \times H$) or quantity tracking.
  - Auto-populated unit rates with real-time row total calculation.
  - Action buttons to add, delete, duplicate, reorder, or specify custom materials.
- **Design Proof Upload**: Dropzone to attach client-approved design renderings or site photos, with preview thumbnail.

### 2. **Step 2: Front Office Manager View (Expenses & Profit Controls)**
- **Automated Cost Aggregation**: Automatically pulls total material costs from Step 1.
- **Operational & Site Expense Inputs**: Fields for *Production & Erection Labor*, *CNC Cutting*, *Channel Bending*, *Transportation/Freight*, *Site Visits/Recce*, *Sampling Charges*, and *Buffer*.
- **Profit Margin Controls**:
  - Interactive slider & input field for Profit Percentage (e.g. 30%).
  - Calculated Profit Amount with option for manual price overrides.
- **Tax Handling**: Configurable GST selector (0%, 5%, 12%, 18%) with real-time tax and Grand Total calculations.

### 3. **Step 3: Client Quotation & Multi-Format Export**
- **Client-Facing Output**: Professionally styled quotation sheet with Interext Pvt. Ltd. corporate branding header, client information card, itemized scope of work table, design proof thumbnail, and grand total breakdown.
- **Live Edit Mode**: Toggle switch allowing front office managers to edit text, terms, or row descriptions right on the document before exporting.
- **Customizable Terms & Conditions**: Pre-filled formal payment terms, validity, site readiness conditions, and warranties.
- **One-Click Exports**:
  - 📄 **PDF Export**: Download formatted PDF quotation via browser / `html2pdf`.
  - 📊 **Excel (.xlsx) Export**: Backend generation of formatted Excel spreadsheets with `exceljs`.
  - 📝 **Word (.docx) Export**: Backend generation of formatted Word documents with `docx`.
  - 🖨️ **Print Ready**: Optimized CSS `@media print` layout for 1-click printing.

### 4. **Master Data & History Management**
- **Materials Master Catalog**: Admin modal to add custom materials, update standard unit rates, or delete items.
- **Quotation History**: Persistent SQLite database storing saved estimates, with search, load, clone, and delete features.

---

## 🛠️ Architecture & Tech Stack

- **Backend**: Node.js & Express (`server/server.js`)
- **Database**: SQLite3 (`server/db.js` - `interext_quotations.db`)
- **Frontend**: React 18, Vite, Tailwind CSS, Lucide-React icons
- **Document Generators**: `exceljs` (Excel), `docx` (Word), `html2pdf.js` (PDF), `multer` (File Uploads)

---

## 🚀 How to Run the Application

### Prerequisites
- Node.js v18+ and npm installed.

### Option 1: Run Concurrently (Development Mode)

1. **Start Backend Server**:
   ```bash
   cd server
   npm install
   npm run dev
   ```
   *Backend API runs at `http://localhost:5000`*

2. **Start Frontend Client** (in a second terminal):
   ```bash
   cd client
   npm install
   npm run dev
   ```
   *Frontend web app opens at `http://localhost:7000`*

---

## 📁 Directory Structure

```
Quotation System/
├── server/
│   ├── db.js                 # SQLite schema & default materials seed data
│   ├── server.js             # Express server entry point
│   ├── uploads/              # Uploaded mockup images folder
│   ├── routes/
│   │   ├── materials.js      # CRUD API for materials catalog
│   │   ├── quotes.js         # Quotation persistence & auto ID generator
│   │   └── export.js         # Excel, Word & Image upload services
│   └── package.json
├── client/
│   ├── index.html
│   ├── src/
│   │   ├── App.jsx           # Main state manager & step switcher
│   │   ├── index.css         # Tailwind & custom print styles
│   │   └── components/
│   │       ├── Header.jsx
│   │       ├── WorkflowStepper.jsx
│   │       ├── Step1Designer.jsx
│   │       ├── Step2Manager.jsx
│   │       ├── Step3QuotationView.jsx
│   │       ├── MaterialsModal.jsx
│   │       └── HistoryModal.jsx
│   └── package.json
└── README.md
```

---

## 🏢 Interext Pvt. Ltd. Branding Guidelines
- **Primary Color**: Deep Slate Navy (`#0f172a`)
- **Accent Color**: Emerald Teal (`#0d9488`)
- **Highlight**: Amber Gold (`#f59e0b`)
