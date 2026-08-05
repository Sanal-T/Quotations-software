import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, X, Tag } from 'lucide-react';

export default function SearchableSelect({
  options = [],
  value = '',
  onChange,
  placeholder = '-- Select / Search Material --',
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const containerRef = useRef(null);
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

  // Auto-focus search input when opened
  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setSelectedIndex(-1);
      setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        }
      }, 50);
    }
  }, [isOpen]);

  // Filter options based on search term
  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) {
      return options.slice(0, 80); // Show top 80 for optimal performance
    }
    const query = searchTerm.toLowerCase();
    return options.filter(opt => {
      const nameMatch = (opt.name || '').toLowerCase().includes(query);
      const categoryMatch = (opt.category || '').toLowerCase().includes(query);
      const unitMatch = (opt.unit || '').toLowerCase().includes(query);
      return nameMatch || categoryMatch || unitMatch;
    }).slice(0, 100);
  }, [options, searchTerm]);

  const handleSelect = (selectedName) => {
    onChange(selectedName);
    setIsOpen(false);
    setSearchTerm('');
  };

  // Keyboard navigation inside dropdown
  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : filteredOptions.length - 1));
    } else if (e.key === 'Enter' && selectedIndex >= 0 && selectedIndex < filteredOptions.length) {
      e.preventDefault();
      handleSelect(filteredOptions[selectedIndex].name);
    }
  };

  const selectedItem = options.find(o => o.name === value);

  return (
    <div className={`relative w-full ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={handleKeyDown}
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
            <span className="text-slate-400 font-normal">{placeholder}</span>
          )}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-teal-500' : ''}`} />
      </button>

      {/* Floating Dropdown Popover */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-[320px] max-w-[90vw] sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          
          {/* Search Header Box */}
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-2">
            <Search className="w-4 h-4 text-teal-500 shrink-0 ml-1" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search 450+ materials..."
              className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none py-1"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Results Count Bar */}
          <div className="px-3 py-1.5 bg-slate-100/70 dark:bg-slate-950/50 border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span>Showing {filteredOptions.length} items</span>
            {searchTerm && (
              <span className="font-mono text-teal-600 dark:text-teal-400">Filter: "{searchTerm}"</span>
            )}
          </div>

          {/* Options Scroll List */}
          <div className="max-h-60 overflow-y-auto p-1 divide-y divide-slate-100 dark:divide-slate-800/40" ref={listRef}>
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                <p>No materials matching "{searchTerm}"</p>
                <button
                  type="button"
                  onClick={() => handleSelect(searchTerm)}
                  className="mt-2 px-3 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 font-bold hover:bg-teal-500/20 text-xs transition"
                >
                  + Use custom name "{searchTerm}"
                </button>
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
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
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                        {opt.unit && <span className="font-mono text-teal-600 dark:text-teal-400">Unit: {opt.unit}</span>}
                        {opt.default_rate !== undefined && (
                          <span className="font-mono text-slate-500 dark:text-slate-400">Rate: ₹{opt.default_rate}</span>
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
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
