import React, { useState } from 'react';
import { getClientQuotationPricing, getFrameItemWeight } from '../utils/productUtils';
import { estimateMaterialName } from '../utils/powerSupplyUtils';
import { getEstimateExpenses, getEstimateMaterials, getEstimateTotals } from '../utils/estimateBoq';

const money = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cell = 'border border-slate-300 px-2 py-1';

export default function SavedEstimateBoq({ quotation }) {
  const [optionIndex, setOptionIndex] = useState(quotation.activeOptionIndex ?? 0);
  const [productIndex, setProductIndex] = useState(0);
  const options = quotation.options || [];
  const isSavedOption = optionIndex === (quotation.activeOptionIndex ?? 0);
  const option = options[optionIndex];
  const source = isSavedOption ? quotation : {
    ...option,
    category: quotation.category,
    round_client_total: option.round_client_total ?? quotation.round_client_total
  };
  const products = source.products?.length ? source.products : [source];
  const product = products[productIndex];
  const totals = getEstimateTotals(product);
  const hasFrame = totals.isFrameIncluded && totals.totalFrameSection > 0;
  const pricing = getClientQuotationPricing(source);
  const roundOff = String(pricing.roundOffProductId) === String(product.id) ? pricing.roundOff : 0;
  const rows = [
    ...getEstimateMaterials(product).filter(item => item?.name?.trim()).map(item => ({
      name: estimateMaterialName(item),
      size: item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '–'),
      unit: item.unit || 'SQFT',
      qty: item.sqft || 0,
      rate: item.rate || 0,
      amount: parseFloat(item.total) || 0
    })),
    ...getEstimateExpenses(product, source).map(expense => ({
      ...expense,
      amount: expense.amount || expense.qty * expense.rate
    }))
  ];
  const frameRows = totals.currentFrameItems.map(item => {
    const rate = parseFloat(item.rate) || 0;
    const qty = item.qty ?? item.sqft ?? 1;
    return {
      name: item.name,
      size: item.description || '–',
      unit: item.unit || 'Nos',
      qty,
      rate,
      amount: parseFloat(item.amount ?? item.total) || Number((getFrameItemWeight(item) * qty * rate).toFixed(2))
    };
  });

  return <section className="space-y-2">
    <div className="flex flex-wrap gap-3">
      {options.length > 1 && <label className="flex items-center gap-2">
        Option
        <select className="rounded border bg-white p-1 dark:bg-slate-800" value={optionIndex}
          onChange={event => { setOptionIndex(Number(event.target.value)); setProductIndex(0); }}>
          {options.map((entry, index) => <option key={entry.id ?? index} value={index}>
            {entry.title || `Option ${index + 1}`}
          </option>)}
        </select>
      </label>}
      {products.length > 1 && <label className="flex items-center gap-2">
        Product
        <select className="rounded border bg-white p-1 dark:bg-slate-800" value={productIndex}
          onChange={event => setProductIndex(Number(event.target.value))}>
          {products.map((entry, index) => <option key={entry.id ?? index} value={index}>
            {entry.title || `Product ${index + 1}`}
          </option>)}
        </select>
      </label>}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[540px] border-collapse bg-white text-slate-950">
        <caption className="pb-2 text-left font-semibold text-slate-700 dark:text-slate-200">
          {product.title || quotation.project_name || 'BOQ estimate'}
        </caption>
        <thead><tr className="bg-purple-200">
          {['Sl No', 'Item', 'Size', 'Unit', 'Qty', 'Rate', 'Amount'].map(label =>
            <th key={label} scope="col" className={cell}>{label}</th>
          )}
        </tr></thead>
        <tbody>
          {rows.map((row, index) => <EstimateRow key={index} row={row} number={index + 1} />)}
          <EstimateTotal label={hasFrame ? 'Total (main signage)' : 'Total'}
            amount={totals.materialTotal + totals.expensesTotal} color="bg-orange-300" />
          <EstimateTotal label={`Design Charges, Site Visit, Recce, Sampling Charges (${totals.designTransportPercent}%)`}
            amount={totals.designTransportAmount} />
          <EstimateTotal label={`Service Charge (${totals.serviceChargePercent}%)`} amount={totals.serviceChargeAmount} />
          <EstimateTotal label="Total Amount" amount={totals.mainSignageTotal} color="bg-green-400" />
          {frameRows.map((row, index) => <EstimateRow key={index} row={row} number={rows.length + index + 1} />)}
          {hasFrame && <EstimateTotal label={`Substructure Steel Frame Support (${totals.frameMarginPercent}% frame margin)`}
            amount={totals.totalFrameSection} color="bg-orange-200" />}
          {roundOff > 0 && <EstimateTotal label="Round-off Amount" amount={roundOff} prefix="+" />}
          <EstimateTotal label="Final Rounded Quoted Amount" color="bg-yellow-300"
            amount={Number(product.custom_rounded_total ?? totals.roundedTotal) + roundOff} />
        </tbody>
      </table>
    </div>
  </section>;
}

function EstimateRow({ row, number }) {
  return <tr>
    <td className={`${cell} text-center`}>{number}</td>
    <td className={cell}><span className="whitespace-pre-line">{row.name || '–'}</span></td>
    <td className={cell}>{row.size}</td>
    <td className={cell}>{row.unit}</td>
    <td className={`${cell} text-right`}>{row.qty}</td>
    <td className={`${cell} text-right`}>{money.format(row.rate)}</td>
    <td className={`${cell} text-right`}>{money.format(row.amount)}</td>
  </tr>;
}

function EstimateTotal({ label, amount, color = 'bg-slate-100', prefix = '' }) {
  return <tr className={color}>
    <th scope="row" colSpan={6} className={`${cell} text-right`}>{label}</th>
    <td className={`${cell} text-right font-bold`}>{prefix}{money.format(amount)}</td>
  </tr>;
}
