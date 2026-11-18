import React from 'react';
import {
  FileText,
  Calculator,
  FileCheck,
  Check,
  ChevronRight,
  Lock
} from 'lucide-react';

export default function WorkflowStepper({
  currentStep,
  setStep,
  currentUser,
  quoteData,
  autosaveStatus
}) {
  const userDept = currentUser?.department || 'Designers';

  const steps = [
    {
      id: 1,
      title: 'Step 1: Designer Part',
      shortTitle: '1. Designer',
      subtitle: 'Metadata & Material Specs',
      department: 'Designers',
      icon: FileText,
      color: 'from-amber-500 to-orange-500'
    },
    {
      id: 2,
      title: 'Step 2: Estimator Part',
      shortTitle: '2. Estimator',
      subtitle: 'Expenses & Profit Controls',
      department: 'Cost Managers',
      icon: Calculator,
      color: 'from-orange-500 to-amber-600'
    },
    {
      id: 3,
      title: 'Step 3: FO/Coordinator Part',
      shortTitle: '3. FO / Client',
      subtitle: 'Preview, Live Edit & Export',
      department: 'Front Office',
      icon: FileCheck,
      color: 'from-amber-600 to-orange-700'
    }
  ];

  // Helper to check if logged-in user can access a specific step
  const canAccessStep = (stepId) => {
    if (stepId === 1) return true;
    if (userDept === 'Designers') return false;
    return true;
  };

  const activeStepObj = steps.find(s => s.id === currentStep) || steps[0];

  return (
    <div className="w-full mt-2 sm:mt-3 mb-3 sm:mb-5 px-3 sm:px-6 lg:px-8 no-print">
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_32px_-4px_rgba(0,0,0,0.7)] transition-colors">
        
        {/* DESKTOP & TABLET STEPPER (Visible >= md: 768px) */}
        <div className="hidden md:grid grid-cols-3 gap-2">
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
                className={`relative flex items-center gap-3.5 p-3.5 rounded-xl transition-all duration-200 text-left overflow-hidden ${
                  !isAllowed
                    ? 'opacity-40 cursor-not-allowed bg-slate-100/50 dark:bg-slate-900/20 text-slate-400'
                    : isActive
                    ? 'bg-gradient-to-r from-amber-500/[0.09] via-amber-500/[0.04] to-transparent dark:from-amber-500/15 dark:via-amber-500/[0.05] dark:to-transparent border border-amber-500/70 dark:border-amber-500/70 shadow-sm ring-2 ring-amber-400/25'
                    : isCompleted
                    ? 'bg-slate-50/80 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    : 'bg-transparent border border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                }`}
              >
                {/* Active ambient bottom glow bar */}
                {isActive && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 shadow-sm shadow-amber-500/50" />
                )}

                {/* Step Icon / Status Circle */}
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm transition-all shadow-sm shrink-0 ${
                    !isAllowed
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 border border-slate-300 dark:border-slate-700'
                      : isActive
                      ? `bg-gradient-to-br ${step.color} text-slate-950 font-black shadow-md shadow-amber-500/30 ring-2 ring-amber-400/30`
                      : isCompleted
                      ? 'bg-amber-500/15 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {!isAllowed ? (
                    <Lock className="w-4 h-4 text-slate-400" />
                  ) : isCompleted ? (
                    <Check className="w-5 h-5 text-amber-600 dark:text-amber-400 stroke-[2.5]" />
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
                      <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                        Your Section
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Active Glow Indicator */}
                {isActive && (
                  <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 rounded-full shadow-sm shadow-amber-500/50" />
                )}
              </button>
            );
          })}
        </div>

        {/* MOBILE COMPACT STEPPER (Visible < md: 768px) */}
        <div className="md:hidden space-y-1.5">
          <div className="grid grid-cols-3 gap-1">
            {steps.map((step) => {
              const Icon = step.icon;
              const isActive = currentStep === step.id;
              const isCompleted = currentStep > step.id;
              const isAllowed = canAccessStep(step.id);

              return (
                <button
                  key={step.id}
                  disabled={!isAllowed}
                  onClick={() => isAllowed && setStep(step.id)}
                  className={`flex items-center justify-center gap-1.5 p-2 rounded-xl transition text-xs font-bold ${
                    !isAllowed
                      ? 'opacity-40 cursor-not-allowed bg-slate-100/50 dark:bg-slate-900/20 text-slate-400'
                      : isActive
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black shadow-sm ring-1 ring-amber-400'
                      : isCompleted
                      ? 'bg-amber-500/15 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                      : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="shrink-0">
                    {!isAllowed ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : isCompleted ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    ) : (
                      <Icon className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <span className="truncate">{step.shortTitle}</span>
                </button>
              );
            })}
          </div>

          {/* Active Step Subtitle Pill */}
          <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-amber-500/10 dark:bg-slate-900/80 border border-amber-500/20 text-[11px]">
            <span className="font-extrabold text-amber-800 dark:text-amber-300 truncate">
              {activeStepObj.title}: <span className="font-normal opacity-90">{activeStepObj.subtitle}</span>
            </span>
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 shrink-0 ml-1">
              Step {currentStep} of 3
            </span>
          </div>
        </div>

      </div>
    </div>
  );
}
