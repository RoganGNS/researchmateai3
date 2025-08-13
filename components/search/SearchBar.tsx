//File: /components/search/SearchBar.tsx
// ============================================================================
// SearchBar Component - Intelligent Academic Search Input
// ============================================================================

import React, { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { Search, Loader2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface SearchBarProps {
  onSearch: (query: string) => void;
  isLoading: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  onClear?: () => void;
  // Future: For search suggestions
  suggestions?: string[];
  onSuggestionSelect?: (suggestion: string) => void;
}

const SearchBar: React.FC<SearchBarProps> = ({
  onSearch,
  isLoading,
  placeholder = 'Search for papers, topics, or research questions...',
  autoFocus = true,
  onClear,
  suggestions = [],
  onSuggestionSelect,
}) => {
  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLUListElement>(null);
  const suggestionRefs = useRef<(HTMLLIElement | null)[]>([]);

  // Initialize suggestionRefs array when suggestions change
  useEffect(() => {
    suggestionRefs.current = suggestionRefs.current.slice(0, suggestions.length);
  }, [suggestions.length]);

  // Auto-focus on mount
  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  // Auto-scroll to selected suggestion
  useEffect(() => {
    if (selectedSuggestionIndex >= 0 && suggestionRefs.current[selectedSuggestionIndex]) {
      suggestionRefs.current[selectedSuggestionIndex]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [selectedSuggestionIndex]);

  const handleSubmit = (e?: React.FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    
    // If a suggestion is selected, use it
    if (selectedSuggestionIndex >= 0 && suggestions[selectedSuggestionIndex]) {
      handleSuggestionClick(suggestions[selectedSuggestionIndex]);
      return;
    }
    
    // Otherwise, submit the query
    if (query.trim() && !isLoading) {
      onSearch(query.trim());
      setShowSuggestions(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (suggestions.length > 0 && showSuggestions) {
      // Arrow key navigation for suggestions
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIndex(prev => prev > -1 ? prev - 1 : -1);
      } else if (e.key === 'Escape') {
        setShowSuggestions(false);
        setSelectedSuggestionIndex(-1);
      }
    }
  };

  const handleClear = () => {
    setQuery('');
    setShowSuggestions(false);
    setSelectedSuggestionIndex(-1);
    if (onClear) onClear();
    inputRef.current?.focus();
  };

  const handleSuggestionClick = (suggestion: string) => {
    setQuery(suggestion);
    setShowSuggestions(false);
    setSelectedSuggestionIndex(-1);
    if (onSuggestionSelect) {
      onSuggestionSelect(suggestion);
    } else {
      onSearch(suggestion);
    }
  };

  // Safe ref callback for suggestion items
  const setSuggestionRef = (index: number) => (el: HTMLLIElement | null) => {
    suggestionRefs.current[index] = el;
  };

  return (
    <form onSubmit={handleSubmit} className="relative w-full max-w-4xl mx-auto">
      <div className="relative">
        {/* Search Icon */}
        <div className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none">
          <Search className="w-5 h-5 text-gray-400" aria-hidden="true" />
        </div>

        {/* Input Field */}
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowSuggestions(e.target.value.length > 0);
            setSelectedSuggestionIndex(-1); // Reset selection on input change
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowSuggestions(query.length > 0 && suggestions.length > 0)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          placeholder={placeholder}
          disabled={isLoading}
          className={`
            w-full pl-12 pr-32 py-4 text-lg
            bg-white dark:bg-gray-800 
            border-2 border-gray-200 dark:border-gray-700
            rounded-xl shadow-sm
            focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
            disabled:opacity-50 disabled:cursor-not-allowed
            transition-all duration-200
            ${isLoading ? 'pl-12' : ''}
          `}
          aria-label="Search query"
          aria-describedby="search-hint"
          aria-autocomplete="list"
          aria-controls="search-suggestions"
          aria-activedescendant={
            selectedSuggestionIndex >= 0 ? `suggestion-${selectedSuggestionIndex}` : undefined
          }
          autoComplete="off"
          spellCheck="false"
        />

        {/* Clear Button */}
        {query && !isLoading && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-28 top-1/2 -translate-y-1/2 p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
            aria-label="Clear search"
          >
            <X className="w-4 h-4 text-gray-400" />
          </button>
        )}

        {/* Search Button */}
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className={`
            absolute right-2 top-1/2 -translate-y-1/2
            px-6 py-2.5 
            bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-600
            text-white font-medium
            rounded-lg
            transition-all duration-200
            disabled:cursor-not-allowed
            focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
            flex items-center gap-2
          `}
          aria-label={isLoading ? 'Searching...' : 'Search'}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching</span>
            </>
          ) : (
            'Search'
          )}
        </button>
      </div>

      {/* Helper Text */}
      <p id="search-hint" className="mt-2 text-sm text-gray-500 dark:text-gray-400 text-center">
        Press Enter to search • Use quotes for exact phrases
      </p>

      {/* Search Suggestions Dropdown */}
      <AnimatePresence>
        {showSuggestions && suggestions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
            className="absolute z-10 w-full mt-2 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden"
          >
            <ul 
              ref={suggestionsRef}
              id="search-suggestions"
              className="py-2 max-h-64 overflow-y-auto" 
              role="listbox"
            >
              {suggestions.map((suggestion, index) => (
                <li
                  key={`${suggestion}-${index}`}
                  ref={setSuggestionRef(index)}
                  id={`suggestion-${index}`}
                  onClick={() => handleSuggestionClick(suggestion)}
                  className={`
                    px-4 py-3 cursor-pointer transition-colors
                    ${index === selectedSuggestionIndex 
                      ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' 
                      : 'hover:bg-gray-50 dark:hover:bg-gray-700'}
                  `}
                  role="option"
                  aria-selected={index === selectedSuggestionIndex}
                >
                  <div className="flex items-center gap-3">
                    <Search className="w-4 h-4 text-gray-400" />
                    <span className="text-sm">{suggestion}</span>
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
};

export default SearchBar;