import React from 'react';

export default function ClientQuotationDocument({ quoteData }) {
  const roundedTotal = quoteData.rounded_total || Math.round(quoteData.grand_total || 0);

  // Extract specs from material items and frame items for the quotation description box
  const materials = quoteData.material_items || [];
  const mainItem = materials[0] || {};
  const boardSize = mainItem.description || `${mainItem.width || 80}" x ${mainItem.height || 190}"`;

  const defaultTerms = [
    "The above mentioned rate is inclusive of all taxes.",
    "Any additional work, change in the specification, area, scope etc. shall be mutually discussed and agreed.",
    "Purchase Order/ Work Order to be issued before the commencement of the works.",
    "80% of the BOQ value as advance, to be released along with the Purchase Order/ Work Order. Balance 20% to be released immediately after the site erection.",
    "Payments to be transferred to:- INTER EXT PVT LTD # 125003970057 , IFSC Code- CNRB0000722, Canara Bank Thodupuzha.",
    "Unloading Charges for trade union persons needs to be settled directly by Client."
  ];

  const signageImg = quoteData.images?.signage || quoteData.mockup_image || '';

  return (
    <div className="w-full flex justify-center font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="printable-area w-full max-w-[850px] bg-white text-black p-6 shadow-2xl border border-slate-300 space-y-3 text-xs font-['Plus_Jakarta_Sans',sans-serif]">
        
        {/* 1. HEADER BLOCK WITH TWO-COLOR VERTICAL STRIP (TOP BLACK, BOTTOM ORANGE) */}
        <div className="flex justify-between items-center pb-2 relative pr-5">
          {/* Top Left Logo Image Asset */}
          <div className="flex items-center">
            <img
              src="/interext-logo.png"
              alt="INTEREXT Pvt. Ltd. Logo"
              className="h-14 w-auto object-contain"
            />
          </div>

          {/* Top Right Address Block */}
          <div className="text-right text-[10px] text-black leading-tight pr-2">
            <p className="font-bold text-black">Vengallor - Kolani Bypass Road, Manakkad P.O.</p>
            <p>Thodupuzha, Idukki District, Kerala Pin: 685608</p>
            <p className="font-mono text-[9.5px]">📱+91 4862 225 915 📱 +91 9562 112 224</p>
            <p className="font-mono text-[9.5px]">🌐www.interext.in ✉️ info@interext.in</p>
          </div>

          {/* FAR RIGHT TWO-COLOR VERTICAL ACCENT STRIP (TOP BLACK, BOTTOM ORANGE) */}
          <div className="absolute right-0 top-0 bottom-0 w-2.5 flex flex-col">
            <div className="h-1/2 bg-black" />
            <div className="h-1/2 bg-[#EA580C]" />
          </div>
        </div>

        {/* 2. PEACH QUOTATION BANNER WITH SOLID BLACK TOP & BOTTOM DIVISION BORDERS */}
        <div className="bg-[#F5D0A9] text-black py-1 px-4 text-center font-bold text-xs uppercase tracking-widest border-t-2 border-b-2 border-black">
          QUOTATION
        </div>

        {/* 3. CLIENT & SITE METADATA BLOCK */}
        <div className="grid grid-cols-2 gap-4 text-[11px] font-bold border-b border-slate-400 pb-2">
          <div className="space-y-0.5">
            <p><span className="text-slate-700 font-normal">CLIENT NAME : </span><span className="uppercase text-black font-extrabold">{quoteData.client_name || 'SIGNATURE FOAM'}</span></p>
            <p><span className="text-slate-700 font-normal">SITE ADDRESS : </span><span className="uppercase text-black">{quoteData.site_address || quoteData.place || 'KALAYANTHANI'}</span></p>
          </div>

          <div className="text-right space-y-0.5">
            <p><span className="text-slate-700 font-normal">DATE : </span><span className="font-mono text-black">{quoteData.quote_date || '27/07/2026'}</span></p>
            <p><span className="text-slate-700 font-normal">SITE ID : </span><span className="font-mono text-black">IEPL/26-27/{quoteData.quote_id?.split('-').pop() || '214'}</span></p>
            <p><span className="text-slate-700 font-normal">Quot No : </span><span className="font-mono text-black font-bold">{quoteData.quote_id?.split('-').pop() || '214'}</span></p>
          </div>
        </div>

        {/* 4. MAIN SPECIFICATIONS TABLE */}
        <div className="border border-black overflow-hidden">
          <table className="w-full text-left text-[10.5px] border-collapse">
            <thead>
              <tr className="bg-[#0F2C59] text-white font-bold text-[10px] uppercase border-b border-black">
                <th className="p-1.5 w-10 text-center border-r border-slate-600">Sl No</th>
                <th className="p-1.5 border-r border-slate-600">Description</th>
                <th className="p-1.5 w-14 text-center border-r border-slate-600">Units</th>
                <th className="p-1.5 w-14 text-center border-r border-slate-600">Quantity</th>
                <th className="p-1.5 w-16 text-right border-r border-slate-600">Rate</th>
                <th className="p-1.5 w-20 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black text-black font-normal">
              <tr>
                <td className="p-2 text-center font-bold font-mono border-r border-black align-middle">1</td>
                <td className="p-2 border-r border-black space-y-1">
                  <p className="font-bold text-xs uppercase text-black">D/S POLE BOARD SIZE : {boardSize}</p>
                  <p className="text-[10px] text-black">LOGO size : 20" x 20"</p>
                  <p className="text-[10px] text-black">SIGNATURE letter size : 77" x 20"</p>
                  <p className="text-[10px] text-black font-bold">FOAM PVT LTD box size: 43.5" X 6"</p>
                  
                  {/* Key-Value Breakdown Grid */}
                  <div className="pt-1.5 border-t border-slate-300 text-[9.5px] space-y-0.5">
                    <div className="grid grid-cols-2 gap-x-2">
                      <p><span className="font-semibold text-slate-800">Acrylic:</span> 2mm led special 040</p>
                      <p><span className="font-semibold text-slate-800">Projection:</span> 60 mm trim cap white</p>
                      <p><span className="font-semibold text-slate-800">Led Tray :</span> 3mm ACP</p>
                      <p><span className="font-semibold text-slate-800">Led :</span> White Strip XSY</p>
                      <p><span className="font-semibold text-slate-800">Power Supply :</span> Impex 1 year warranty</p>
                      <p><span className="font-semibold text-slate-800">Fittings :</span> Key Hole</p>
                      <p><span className="font-semibold text-slate-800">Workmanship Guarantee :</span> 1 year</p>
                      <p><span className="font-semibold text-slate-800">Vinyl work :</span> Dark blue vinyl</p>
                    </div>
                    <p><span className="font-semibold text-slate-800">MS work :</span> 1.25" x 16g square pipe frame, 3" x 16g square pipe leg, base ACP cnc cutting and concreting.</p>
                    <p><span className="font-semibold text-slate-800">Base :</span> ACP ER 130 solid gray</p>
                  </div>
                </td>
                <td className="p-2 text-center font-bold border-r border-black align-middle">LS</td>
                <td className="p-2 text-center font-bold border-r border-black align-middle font-mono">1</td>
                <td className="p-2 text-right font-bold border-r border-black align-middle font-mono">
                  {roundedTotal.toLocaleString()}
                </td>
                <td className="p-2 text-right font-bold align-middle font-mono text-xs text-black">
                  {roundedTotal.toLocaleString()}.00
                </td>
              </tr>
            </tbody>
          </table>

          {/* 5. DARK PURPLE GRAND TOTAL BANNER */}
          <div className="bg-[#6B21A8] text-white p-2 flex items-center justify-between font-bold text-xs uppercase tracking-wider border-t border-black">
            <span>GRAND TOTAL</span>
            <span className="text-sm font-mono text-white tracking-tight">{roundedTotal.toLocaleString()}.00</span>
          </div>
        </div>

        {/* 6. LIGHT BLUE TERMS & CONDITIONS BOX */}
        <div className="border border-black space-y-0">
          <div className="bg-[#93C5FD] text-black p-1 text-center font-bold text-[10px] uppercase tracking-wider border-b border-black">
            TERMS & CONDITIONS
          </div>
          <div className="divide-y divide-slate-300 text-[9.5px] text-black">
            {defaultTerms.map((term, tIdx) => (
              <div key={tIdx} className="p-1 flex items-start gap-2">
                <span className="font-bold w-4 text-center font-mono text-black">{tIdx + 1}</span>
                <span className="leading-tight">{term}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 7. SIGNAGE VISUAL PROOF IMAGE AT BOTTOM */}
        {signageImg && (
          <div className="pt-2 flex flex-col items-center justify-center">
            <div className="border border-slate-400 p-2 bg-slate-100 max-w-md">
              <img src={signageImg} alt="Signage Design Render" className="max-h-64 w-auto object-contain" />
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
