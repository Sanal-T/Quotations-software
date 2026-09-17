import React from 'react';
import { LayoutGrid, Calculator, FileCheck, ChevronRight, Lock, Download } from 'lucide-react';
import ExportButtons from './ExportButtons';

export default function WorkflowStepper({ currentStep, setStep, currentUser, quoteData }) {
  const userDept = currentUser?.department || 'Designers';

  const steps = [
    {
      id: 1,
      title: 'Step 1: Designer View',
      subtitle: 'Metadata & Material Specs',
      department: 'Designers',
      icon: LayoutGrid,
      color: 'from-teal-500 to-emerald-500'
    },
    {
      id: 2,
      title: 'Step 2: Manager View',
      subtitle: 'Expenses & Profit Controls',
      department: 'Cost Managers',
      icon: Calculator,
      color: 'from-amber-500 to-orange-500'
    },
    {
      id: 3,
      title: 'Step 3: Client Quotation',
      subtitle: 'Preview, Live Edit & Export',
      department: 'Front Office',
      icon: FileCheck,
      color: 'from-sky-500 to-blue-600'
    }
  ];

  // Helper to check if logged-in user can access a specific step
  const canAccessStep = (stepId) => {
    if (stepId === 1) return true;
    // Designers are restricted to Step 1 only.
    // Except designers, all other roles can access Step 2 (Manager view) & Step 3 (Client Quotation).
    if (userDept === 'Designers') return false;
    return true;
  };

  return (
    <div className="w-full mt-3 mb-5 px-3 sm:px-6 lg:px-8 no-print">
      <div className="bg-white/80 dark:bg-slate-800/80 p-2 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md dark:shadow-lg transition-colors">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const isActive = currentStep === step.id;
            const isCompleted = currentStep > step.id;
            const isAllowed = canAccessStep(step.id);
            const isUserDept = userDept === step.department;

            return (
              <button
                key={step.id}
                disabled={!isAllowed}
                onClick={() => isAllowed && setStep(step.id)}
                className={`relative flex items-center gap-3 p-3.5 rounded-xl transition-all duration-200 text-left ${
                  !isAllowed
                    ? 'opacity-40 cursor-not-allowed bg-slate-100/50 dark:bg-slate-900/20 text-slate-400'
                    : isActive
                    ? 'bg-slate-100 dark:bg-slate-900 border border-teal-500/50 shadow-sm'
                    : isCompleted
                    ? 'bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                    : 'bg-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {/* Step Icon / Status Circle */}
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm transition-all shadow-sm ${
                    !isAllowed
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 border border-slate-300 dark:border-slate-700'
                      : isActive
                      ? `bg-gradient-to-br ${step.color} text-white shadow-teal-500/30 ring-2 ring-teal-400/30`
                      : isCompleted
                      ? 'bg-emerald-100 dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/40'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {!isAllowed ? (
                    <Lock className="w-4 h-4 text-slate-400" />
                  ) : isCompleted ? (
                    '✓'
                  ) : (
                    <Icon className="w-5 h-5" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className={`font-bold text-sm tracking-tight truncate ${
                      !isAllowed
                        ? 'text-slate-400'
                        : isActive
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}>
                      {step.title}
                    </span>
                    {idx < steps.length - 1 && (
                      <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-600 hidden md:block" />
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {!isAllowed ? `Restricted (${step.department} Only)` : step.subtitle}
                    </p>
                    {isUserDept && (
                      <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/20">
                        Your Section
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Active Glow Indicator */}
                {isActive && (
                  <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-gradient-to-r from-teal-400 via-emerald-400 to-teal-500 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
