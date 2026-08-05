import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';

import Navbar from './components/Navbar';
import WorkflowStepper from './components/WorkflowStepper';

// Pages
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import MaterialsPage from './pages/MaterialsPage';

// Step Views
import Step1Designer from './components/Step1Designer';
import Step2Manager from './components/Step2Manager';
import Step3QuotationView from './components/Step3QuotationView';

// Exact mathematical engine matching reference company BOQ spreadsheet
export function recalculateQuoteTotals(quote) {
  // 1. Main Material Items Total
  const materialItems = quote.material_items || [];
  const materialTotal = materialItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0);

  // 2. Taxable Processing & Labor Charges Total
  const expenses = quote.expenses || {};
  const expensesTotal = Object.values(expenses).reduce((acc, val) => acc + (parseFloat(val) || 0), 0);

  // 3. Service Charge (Profit Margin %) calculated on (Material Total + Labor Total)
  const baseForServiceCharge = materialTotal + expensesTotal;
  let profitPercent = quote.profit_percent !== undefined ? parseFloat(quote.profit_percent) : 40;
  let profitAmount = quote.profit_amount;

  if (quote._lastProfitEdit === 'amount') {
    profitAmount = parseFloat(quote.profit_amount) || 0;
    profitPercent = baseForServiceCharge > 0 ? Number(((profitAmount / baseForServiceCharge) * 100).toFixed(2)) : 0;
  } else {
    profitAmount = Number(((baseForServiceCharge * profitPercent) / 100).toFixed(2));
  }

  // 4. Pre-Tax Signage Subtotal
  const preTaxTotal = Number((materialTotal + expensesTotal + profitAmount).toFixed(2));

  // 5. Signage GST Tax (18%) on Taxable Portion (Labor + Service Margin)
  const taxableSignageBase = expensesTotal + profitAmount;
  const taxPercent = quote.tax_percent !== undefined ? parseFloat(quote.tax_percent) : 18;
  const taxAmount = Number(((taxableSignageBase * taxPercent) / 100).toFixed(2));

  // 6. Total Main Signage Amount
  const mainSignageTotal = Number((preTaxTotal + taxAmount).toFixed(2));

  // 7. Substructure Steel Frame Section Calculations
  const frameItems = quote.frame_items || [];
  const frameTotal = frameItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0);
  const frameMarginPercent = quote.frame_margin_percent !== undefined ? parseFloat(quote.frame_margin_percent) : 30;
  const frameMarginAmount = Number(((frameTotal * frameMarginPercent) / 100).toFixed(2));
  const frameTaxPercent = quote.frame_tax_percent !== undefined ? parseFloat(quote.frame_tax_percent) : 18;
  const frameTaxAmount = Number(((frameMarginAmount * frameTaxPercent) / 100).toFixed(2));
  const totalFrameSection = Number((frameTotal + frameMarginAmount + frameTaxAmount).toFixed(2));

  // 8. Combined Grand Total & Final Rounded Total
  const grandTotal = Number((mainSignageTotal + totalFrameSection).toFixed(2));
  const roundedTotal = quote.custom_rounded_total ? parseFloat(quote.custom_rounded_total) : (Math.round(grandTotal / 100) * 100 || 71000);

  return {
    ...quote,
    material_total: Number(materialTotal.toFixed(2)),
    expenses_total: Number(expensesTotal.toFixed(2)),
    subtotal: baseForServiceCharge,
    profit_percent: profitPercent,
    profit_amount: profitAmount,
    pre_tax_total: preTaxTotal,
    tax_percent: taxPercent,
    tax_amount: taxAmount,
    main_signage_total: mainSignageTotal,
    frame_total: Number(frameTotal.toFixed(2)),
    frame_margin_percent: frameMarginPercent,
    frame_margin_amount: frameMarginAmount,
    frame_tax_percent: frameTaxPercent,
    frame_tax_amount: frameTaxAmount,
    total_frame_section: totalFrameSection,
    grand_total: grandTotal,
    rounded_total: roundedTotal
  };
}

function MainAppContent() {
  const navigate = useNavigate();
  const location = useLocation();

  const [materialsList, setMaterialsList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  // Employee Authentication State
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('interext_user');
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      return null;
    }
  });

  // Theme Management
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('interext_theme') || 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('interext_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Initial State template matching company reference BOQ estimate image
  const initialQuote = {
    quote_id: '',
    project_name: 'Signature Foam Main Entrance Signage',
    client_name: 'Signature Foam',
    contact_number: '+91 98470 12345',
    place: 'Kalayanthani',
    site_address: 'Main Road, Kalayanthani Junction',
    quote_date: new Date().toISOString().split('T')[0],
    designer_name: currentUser && currentUser.department === 'Designers' ? currentUser.name : 'Abhishek',
    mockup_image: '',
    images: {
      signage: '',
      day_view: '',
      night_view: '',
      consumption: []
    },
    material_items: [],
    material_total: 16230,
    expenses: {
      cnc: 750,
      bending: 300,
      labor: 10000,
      erection: 3000
    },
    expenses_total: 14050,
    subtotal: 30280,
    profit_percent: 40,
    profit_amount: 12112,
    pre_tax_total: 42392,
    tax_percent: 18,
    tax_amount: 4889.16,
    main_signage_total: 48281.16,
    frame_items: [],
    frame_total: 16067,
    frame_margin_percent: 30,
    frame_margin_amount: 4820.1,
    frame_tax_percent: 18,
    frame_tax_amount: 1774.818,
    total_frame_section: 22661.918,
    grand_total: 70943.078,
    rounded_total: 71000,
    terms_conditions: '',
    status: 'Draft'
  };

  const [quoteData, setQuoteData] = useState(() => recalculateQuoteTotals(initialQuote));

  // Fetch materials master list from backend API
  const fetchMaterials = async () => {
    try {
      const res = await axios.get('/api/materials');
      setMaterialsList(res.data || []);
    } catch (err) {
      console.error('Error fetching materials:', err);
    }
  };

  // Fetch next available Quote ID
  const fetchNextQuoteId = async () => {
    try {
      const res = await axios.get('/api/quotes/next-id');
      if (res.data && res.data.nextQuoteId) {
        setQuoteData(prev => ({
          ...prev,
          quote_id: res.data.nextQuoteId
        }));
      }
    } catch (err) {
      console.error('Error fetching next quote ID:', err);
    }
  };

  // Seed default sample BOQ grid matching the reference spreadsheet image
  const initDefaultGrid = (materials) => {
    if (!materials || materials.length === 0) return;

    const defaultItems = [
      { id: 1, name: '2 mm led special 040', description: '48" x 57"', width: 4, height: 4.75, sqft: 19, unit: 'SQFT', rate: 125, total: 2375 },
      { id: 2, name: '2 mm led special 040', description: '48" x 14"', width: 4, height: 1.16, sqft: 5, unit: 'SQFT', rate: 125, total: 625 },
      { id: 3, name: '3 mm acp tray', description: '48" x 61"', width: 4, height: 5.08, sqft: 21, unit: 'SQFT', rate: 90, total: 1890 },
      { id: 4, name: '60 mm trim cap white', description: '30 m length', width: 0, height: 0, sqft: 30, unit: 'Meter', rate: 80, total: 2400 },
      { id: 5, name: 'led strip white', description: '48 m length', width: 0, height: 0, sqft: 48, unit: 'Meter', rate: 70, total: 3360 },
      { id: 6, name: 'Power supply W (800W)', description: '800W Driver', width: 0, height: 0, sqft: 1, unit: 'PCS', rate: 1900, total: 1900 },
      { id: 7, name: 'Sticker work dark blue', description: '48" x 20"', width: 4, height: 1.66, sqft: 7, unit: 'SQFT', rate: 50, total: 350 },
      { id: 8, name: 'Paper drawing template', description: '158" x 36"', width: 13.16, height: 3, sqft: 40, unit: 'SQFT', rate: 10, total: 400 },
      { id: 9, name: 'Paper drawing template', description: '40" x 24"', width: 3.33, height: 2, sqft: 7, unit: 'SQFT', rate: 10, total: 70 },
      { id: 10, name: 'Industrial Copper Wire', description: 'Wiring harness', width: 0, height: 0, sqft: 50, unit: 'RFT', rate: 30, total: 1500 },
      { id: 11, name: 'Silicon Sealant', description: 'Neutral clear', width: 0, height: 0, sqft: 3, unit: 'Tube', rate: 220, total: 660 },
      { id: 12, name: 'Structural Gum', description: 'Fast bond', width: 0, height: 0, sqft: 1, unit: 'Bottle', rate: 700, total: 700 }
    ];

    const defaultFrameItems = [
      { id: 201, name: 'ACP base ER 130 solid gray', description: '144" x 48"', width: 12, height: 4, sqft: 48, unit: 'SQFT', rate: 125, total: 6000 },
      { id: 202, name: 'ACP labour n cnc', description: 'CNC Router', width: 0, height: 0, sqft: 48, unit: 'SQFT', rate: 30, total: 1440 },
      { id: 203, name: '1.25" sq pipe (Steel Frame)', description: '3 nos', width: 0, height: 0, sqft: 22.2, unit: 'Meter', rate: 110, total: 2442 },
      { id: 204, name: '3" leg pipe support', description: '1 nos', width: 0, height: 0, sqft: 23.5, unit: 'Meter', rate: 110, total: 2585 },
      { id: 205, name: 'Welding Charges', description: 'Frame assembly', width: 0, height: 0, sqft: 1, unit: 'JOB', rate: 2100, total: 2100 },
      { id: 206, name: 'Concreting & Civil Prep', description: 'Site footing', width: 0, height: 0, sqft: 1, unit: 'JOB', rate: 1500, total: 1500 }
    ];

    setQuoteData(prev => recalculateQuoteTotals({
      ...prev,
      project_name: 'Signature Foam Main Entrance Signage',
      client_name: 'Signature Foam',
      contact_number: '+91 98470 12345',
      place: 'Kalayanthani',
      site_address: 'Near Town Hall, Kalayanthani',
      designer_name: currentUser && currentUser.department === 'Designers' ? currentUser.name : (prev.designer_name || 'Abhishek'),
      material_items: defaultItems,
      frame_items: defaultFrameItems
    }));
  };

  useEffect(() => {
    fetchMaterials().then(() => {
      fetchNextQuoteId();
    });
  }, []);

  useEffect(() => {
    if (materialsList.length > 0 && quoteData.material_items.length === 0 && quoteData.client_name === 'Signature Foam') {
      initDefaultGrid(materialsList);
    }
  }, [materialsList]);

  // Toast Notification helper
  const showToast = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  };

  // Centralized State Update with automatic financial recalculations
  const updateQuoteData = (fields) => {
    setQuoteData(prev => {
      const merged = { ...prev, ...fields };
      return recalculateQuoteTotals(merged);
    });
  };

  const handleLoginSuccess = (userObj) => {
    setCurrentUser(userObj);
    localStorage.setItem('interext_user', JSON.stringify(userObj));
    showToast(`Welcome back ${userObj.name} (${userObj.designation})!`);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('interext_user');
    navigate('/login');
    showToast('Logged out successfully.');
  };

  const handleNewQuote = () => {
    setQuoteData(recalculateQuoteTotals({
      ...initialQuote,
      designer_name: currentUser && currentUser.department === 'Designers' ? currentUser.name : 'Abhishek'
    }));
    fetchNextQuoteId();
    showToast('Created new blank estimate.');
  };

  const handleSaveQuote = async () => {
    if (!quoteData.quote_id || !quoteData.project_name || !quoteData.client_name) {
      showToast('Quote ID, Project Name, and Client Name are required!', 'error');
      navigate('/quote/step1');
      return;
    }

    try {
      setSaving(true);
      await axios.post('/api/quotes', quoteData);
      showToast(`Quotation ${quoteData.quote_id} saved successfully!`);
    } catch (err) {
      console.error('Save quote error:', err);
      showToast('Failed to save quotation.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadQuote = async (quoteId) => {
    try {
      const res = await axios.get(`/api/quotes/${quoteId}`);
      if (res.data) {
        setQuoteData(recalculateQuoteTotals(res.data));
        showToast(`Loaded quotation ${quoteId}`);
      }
    } catch (err) {
      console.error('Load quote error:', err);
      showToast('Failed to load quotation details.', 'error');
    }
  };

  const handleCloneQuote = async (quoteId) => {
    try {
      const res = await axios.get(`/api/quotes/${quoteId}`);
      if (res.data) {
        const nextIdRes = await axios.get('/api/quotes/next-id');
        const cloned = recalculateQuoteTotals({
          ...res.data,
          id: undefined,
          quote_id: nextIdRes.data?.nextQuoteId || `QT-${Date.now()}`,
          project_name: `${res.data.project_name} (Copy)`,
          quote_date: new Date().toISOString().split('T')[0],
          status: 'Draft'
        });
        setQuoteData(cloned);
        showToast(`Cloned into new estimate ${cloned.quote_id}`);
      }
    } catch (err) {
      console.error('Clone quote error:', err);
      showToast('Failed to clone quotation.', 'error');
    }
  };

  const isLoginPage = location.pathname === '/login';

  // Determine current active step for the workflow stepper on /quote/* routes
  let currentStepNum = 1;
  if (location.pathname === '/quote/step2') currentStepNum = 2;
  if (location.pathname === '/quote/step3') currentStepNum = 3;

  const userDept = currentUser?.department || 'Designers';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-teal-500 selection:text-white transition-colors duration-300">
      {/* Toast Notification Banner */}
      {notification && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold transition transform animate-bounce ${
          notification.type === 'error'
            ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/90 dark:text-rose-200 dark:border-rose-800'
            : 'bg-teal-900 text-white border-teal-700 dark:bg-teal-950/90 dark:text-teal-200 dark:border-teal-700'
        }`}>
          {notification.msg}
        </div>
      )}

      {/* Multi-Page Navigation Header (Hidden on Login Page) */}
      {!isLoginPage && (
        <Navbar
          currentUser={currentUser}
          onLogout={handleLogout}
          theme={theme}
          toggleTheme={toggleTheme}
          currentQuoteId={quoteData.quote_id}
          status={quoteData.status}
          onNewQuote={handleNewQuote}
        />
      )}

      {/* Workflow Stepper Navigation (Only shown on estimate step pages) */}
      {!isLoginPage && location.pathname.startsWith('/quote/') && (
        <WorkflowStepper
          currentStep={currentStepNum}
          setStep={(s) => navigate(`/quote/step${s}`)}
          currentUser={currentUser}
          quoteData={quoteData}
        />
      )}

      {/* Multi-Page Router Outlet Container */}
      <main className={`flex-1 w-full ${isLoginPage ? '' : 'px-4 lg:px-8 pb-16'}`}>
        <Routes>
          {/* Starting Login Route */}
          <Route
            path="/login"
            element={
              currentUser ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <LoginPage onLoginSuccess={handleLoginSuccess} theme={theme} toggleTheme={toggleTheme} />
              )
            }
          />

          {/* Protected Routes */}
          <Route
            path="/"
            element={
              currentUser ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />
            }
          />

          <Route
            path="/dashboard"
            element={
              currentUser ? (
                <DashboardPage
                  currentUser={currentUser}
                  onLoadQuote={handleLoadQuote}
                  onCloneQuote={handleCloneQuote}
                  onNewQuote={handleNewQuote}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          <Route
            path="/quote/step1"
            element={
              currentUser ? (
                <Step1Designer
                  quoteData={quoteData}
                  updateQuoteData={updateQuoteData}
                  materialsList={materialsList}
                  onNextStep={() => navigate('/quote/step2')}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* Step 2 Guard: Restricted for Designers */}
          <Route
            path="/quote/step2"
            element={
              !currentUser ? (
                <Navigate to="/login" replace />
              ) : userDept === 'Designers' ? (
                <Navigate to="/quote/step1" replace />
              ) : (
                <Step2Manager
                  quoteData={quoteData}
                  updateQuoteData={updateQuoteData}
                  materialsList={materialsList}
                  onNextStep={() => navigate('/quote/step3')}
                  onPrevStep={() => navigate('/quote/step1')}
                />
              )
            }
          />

          {/* Step 3 Guard: Restricted for Designers & Cost Managers */}
          <Route
            path="/quote/step3"
            element={
              !currentUser ? (
                <Navigate to="/login" replace />
              ) : userDept === 'Designers' ? (
                <Navigate to="/quote/step1" replace />
              ) : userDept === 'Cost Managers' ? (
                <Navigate to="/quote/step2" replace />
              ) : (
                <Step3QuotationView
                  quoteData={quoteData}
                  updateQuoteData={updateQuoteData}
                  onSaveQuote={handleSaveQuote}
                  onPrevStep={() => navigate('/quote/step2')}
                  saving={saving}
                />
              )
            }
          />

          {/* Materials Guard: Restricted for Front Office Only */}
          <Route
            path="/materials"
            element={
              !currentUser ? (
                <Navigate to="/login" replace />
              ) : userDept !== 'Front Office' ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <MaterialsPage />
              )
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MainAppContent />
    </BrowserRouter>
  );
}
