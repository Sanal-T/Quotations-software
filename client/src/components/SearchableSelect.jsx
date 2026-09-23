import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, X, Tag, Plus } from 'lucide-react';
import { advanceFocusFrom } from '../utils/keyboardNavigation';

export default function SearchableSelect({
  options = [],
  value = '',
  onChange,
  onAdvance,
  placeholder = 'Select Material',
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const containerRef = useRef(null);
  const triggerButtonRef = useRef(null);
  const searchInputRef = useRef(null);
  const listRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // When opened: pre-fill with current value and select all text so typing replaces it,
  // while clicking or arrowing lets user edit/rename without retyping from scratch
  useEffect(() => {
    if (isOpen) {
      setSearchTerm(value || '');
      const curIdx = options.findIndex(o => o.name === value || o.item === value);
      setSelectedIndex(curIdx >= 0 ? curIdx : 0);
      setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          if (value) {
            searchInputRef.current.select();
          }
        }
      }, 50);
    }
  }, [isOpen, value]);

  // Filter options based on search term (Multi-token flexible matcher)
  const filteredOptions = useMemo(() => {
    if (!searchTerm || !searchTerm.trim()) {
      return options;
    }
    const queryTokens = searchTerm.toLowerCase().trim().split(/\s+/).filter(Boolean);

    return options.filter(opt => {
      const name = (opt.name || '').toLowerCase();
      const cat = (opt.category || '').toLowerCase();
      const unit = (opt.unit || '').toLowerCase();
      const combined = `${name} ${cat} ${unit}`;
      const cleanCombined = combined.replace(/[^a-z0-9]/g, '');

      return queryTokens.every(token => {
        const cleanToken = token.replace(/[^a-z0-9]/g, '');
        return combined.includes(token) || (cleanToken && cleanCombined.includes(cleanToken));
      });
    });
  }, [options, searchTerm]);

  // Keep selected index within bounds when filter changes
  useEffect(() => {
    if (isOpen) {
      if (filteredOptions.length > 0) {
        setSelectedIndex(0);
      } else {
        setSelectedIndex(-1);
      }
    }
  }, [filteredOptions, isOpen]);

  const trimmedSearch = searchTerm.trim();
  const hasExactMatch = useMemo(() => {
    if (!trimmedSearch) return true;
    return options.some(o => o.name.toLowerCase() === trimmedSearch.toLowerCase());
  }, [options, trimmedSearch]);

  const handleSelect = (selectedName) => {
    onChange(selectedName);
    setIsOpen(false);
    setSearchTerm('');
    // Advance to next field in sequence
    setTimeout(() => {
      if (typeof onAdvance === 'function') {
        onAdvance();
      } else {
        advanceFocusFrom(triggerButtonRef.current);
      }
    }, 40);
  };

  // Keyboard navigation on trigger button
  const handleTriggerKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!value) {
          // Empty: open search box immediately
          setIsOpen(true);
        } else {
          // Already has value: advance to next column
          if (typeof onAdvance === 'function') {
            onAdvance();
          } else {
            advanceFocusFrom(triggerButtonRef.current);
          }
        }
      } else if (e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
    }
  };

  // Keyboard navigation inside search dropdown
  const handleSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerButtonRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : filteredOptions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions.length === 0 && trimmedSearch) {
        // No match in catalog: use what user typed or edited
        handleSelect(trimmedSearch);
      } else if (selectedIndex >= 0 && selectedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[selectedIndex].name);
      } else if (filteredOptions.length > 0) {
        handleSelect(filteredOptions[0].name);
      } else if (trimmedSearch) {
        handleSelect(trimmedSearch);
      }
    }
  };

  const selectedItem = options.find(o => o.name === value || o.item === value);

  return (
    <div className={`relative w-full ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        ref={triggerButtonRef}
        type="button"
        data-enter-nav="true"
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs font-medium transition-all ${
          isOpen
            ? 'bg-white dark:bg-slate-900 border-teal-500 ring-2 ring-teal-500/20 text-slate-900 dark:text-white'
            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <span className="truncate flex-1">
          {value ? (
            <span className="font-bold text-slate-900 dark:text-white">
              {value} {selectedItem?.unit ? <span className="text-[10px] text-teal-600 dark:text-teal-400 font-normal">({selectedItem.unit})</span> : ''}
            </span>
          ) : (
            <span className="text-slate-400/80 dark:text-slate-500 italic text-xs font-normal tracking-wide opacity-70">
              {placeholder}
            </span>
          )}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-teal-500' : ''}`} />
      </button>

      {/* Floating Dropdown Popover */}
      {isOpen && (
        <div data-dropdown-open="true" className="absolute left-0 top-full mt-1.5 w-[320px] max-w-[90vw] sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-[9999] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          
          {/* Single Clean Search & Rename Input */}
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-2">
            <Search className="w-4 h-4 text-teal-500 shrink-0 ml-1" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search or enter material..."
              className="w-full bg-transparent text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none py-1"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  searchInputRef.current?.focus();
                }}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                title="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Options Scroll List */}
          <div className="max-h-60 overflow-y-auto p-1 divide-y divide-slate-100 dark:divide-slate-800/40" ref={listRef}>
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                <p>No catalog materials matching "{searchTerm}"</p>
                <button
                  type="button"
                  onClick={() => handleSelect(trimmedSearch)}
                  className="mt-2.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow transition"
                >
                  Use custom "{trimmedSearch}"
                </button>
              </div>
            ) : (
              <>
                {filteredOptions.map((opt, idx) => {
                  const isSelected = opt.name === value;
                  const isHighlighted = idx === selectedIndex;

                  return (
                    <button
                      key={opt.id || opt.name}
                      type="button"
                      onClick={() => handleSelect(opt.name)}
                      className={`w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-bold'
                          : isHighlighted
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex-1 min-w-0 pr-1">
                        <div className="font-semibold truncate text-slate-900 dark:text-white">
                          {opt.name}
                        </div>
                        <div className="flex items-center flex-wrap gap-2 mt-0.5 text-[10px] text-slate-400">
                          {opt.unit && <span className="font-mono text-teal-600 dark:text-teal-400">Unit: {opt.unit}</span>}
                          {(opt.default_rate !== undefined || opt.rate !== undefined) && (
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              Rate: ₹{opt.default_rate !== undefined ? opt.default_rate : opt.rate}
                            </span>
                          )}
                          {opt.is_custom && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60">
                              Custom
                            </span>
                          )}
                          {opt.category && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              <Tag className="w-2.5 h-2.5" />
                              {opt.category}
                            </span>
                          )}
                        </div>
                      </div>

                      {isSelected && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
                    </button>
                  );
                })}

                {/* Optional custom addition at the bottom of the list */}
                {!hasExactMatch && trimmedSearch && (
                  <button
                    type="button"
                    onClick={() => handleSelect(trimmedSearch)}
                    className="w-full flex items-center gap-2 p-2 text-left text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg transition font-medium"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Use <strong>"{trimmedSearch}"</strong> as custom material</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
