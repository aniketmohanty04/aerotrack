import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Search, Loader2, MapPin, AlertCircle, X } from 'lucide-react';

interface SearchResult {
  name: string;
  full_name: string;
  latitude: number;
  longitude: number;
  type?: string;
}

interface SearchBarProps {
  onSelect: (lat: number, lon: number, displayName?: string) => void;
}

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Sanitizes user search input against XSS, HTML injection, control characters, and protocol injection.
 * Truncates queries to max 100 characters to prevent buffer and Denial of Service abuses.
 */
export function sanitizeSearchInput(input: string): string {
  if (!input) return '';
  return input
    .slice(0, 100)
    // Strip entire script / style blocks including inner content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    // Strip remaining HTML tags
    .replace(/<[^>]*>/g, '')
    // Strip control / non-printable characters
    .replace(/[\x00-\x1F\x7F-\x9F]/g, '')
    // Strip script pseudo-protocols & inline event handlers
    .replace(/(javascript|data|vbscript):/gi, '')
    .replace(/on\w+\s*=/gi, '')
    // Normalize excessive spaces
    .replace(/\s+/g, ' ');
}

export const SearchBar: React.FC<SearchBarProps> = ({ onSelect }) => {
  const [query, setQuery] = useState<string>('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced API fetch with 500ms delay for Nominatim rate limits
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = sanitizeSearchInput(query).trim();
    if (trimmed.length < 2) {
      setResults([]);
      setIsLoading(false);
      setIsOpen(false);
      setSearchError(null);
      return;
    }

    setIsLoading(true);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        setSearchError(null);
        const cleanQuery = encodeURIComponent(trimmed);
        const url = `${API_BASE}/api/search?q=${cleanQuery}`;
        const res = await axios.get<SearchResult[]>(url, { timeout: 6000 });
        const searchResults = res.data || [];
        setResults(searchResults);
        setIsOpen(true);
      } catch (err: any) {
        // Fall back to direct Open-Meteo geocoding API if backend is unavailable
        try {
          const cleanQuery = encodeURIComponent(trimmed);
          const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${cleanQuery}&count=5&language=en&format=json`;
          const geoRes = await axios.get(geoUrl, { timeout: 4000 });
          const geoData = geoRes.data?.results || [];
          const mapped: SearchResult[] = geoData.map((item: any) => {
            const parts = [item.name, item.admin1, item.country].filter(Boolean);
            return {
              name: item.name,
              full_name: parts.join(', '),
              latitude: item.latitude,
              longitude: item.longitude,
              type: item.feature_code || 'city',
            };
          });
          setResults(mapped);
          setIsOpen(true);
          setSearchError(null);
        } catch {
          setResults([]);
          setIsOpen(true);
          setSearchError('Unable to search places. Please check your connection.');
        }
      } finally {
        setIsLoading(false);
      }
    }, 500);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query]);

  // Handle clicking outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const handleSelectSuggestion = (item: SearchResult) => {
    const displayName = item.full_name || item.name;
    onSelect(item.latitude, item.longitude, displayName);
    setQuery(item.name);
    setIsOpen(false);
    setResults([]);
    setSearchError(null);
  };

  const getFullNameRemainder = (name: string, fullName: string) => {
    if (!fullName) return '';
    if (fullName.toLowerCase().startsWith(name.toLowerCase())) {
      return fullName.slice(name.length).replace(/^[\s,]+/, '').trim();
    }
    const parts = fullName.split(',');
    if (parts.length > 1) {
      return parts.slice(1).join(',').trim();
    }
    return '';
  };

  return (
    <div ref={containerRef} className="relative w-full sm:w-80 md:w-96">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
        <input
          type="text"
          value={query}
          maxLength={100}
          autoComplete="off"
          spellCheck="false"
          onChange={(e) => {
            const clean = sanitizeSearchInput(e.target.value);
            setQuery(clean);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search city, district, or landmark..."
          className="w-full bg-zinc-900/90 border border-zinc-800 focus:border-zinc-500 focus:bg-zinc-900 focus:outline-none rounded-lg pl-9 pr-9 py-1.5 text-xs sm:text-sm text-zinc-100 placeholder-zinc-500 transition-colors"
        />

        {/* Clear Button & Loading Spinner */}
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {query.trim().length > 0 && !isLoading && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setIsOpen(false);
                setSearchError(null);
              }}
              className="p-0.5 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 transition-colors"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {isLoading && <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin" />}
        </div>
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && (results.length > 0 || searchError || (!isLoading && query.trim().length >= 2)) && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#111114] border border-zinc-800 rounded-lg shadow-2xl z-[500] overflow-hidden divide-y divide-zinc-800/70 max-h-80 overflow-y-auto">
          {searchError && (
            <div className="px-3.5 py-2.5 text-xs text-amber-400 flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {!searchError && results.length === 0 && !isLoading && (
            <div className="px-3.5 py-2.5 text-xs text-zinc-400 flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
              <span>No places found for &quot;{query.trim()}&quot;</span>
            </div>
          )}

          {results.map((item, idx) => {
            const remainder = getFullNameRemainder(item.name, item.full_name);

            return (
              <button
                key={`${item.name}-${idx}`}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                className="w-full text-left px-3.5 py-2.5 text-xs text-zinc-200 hover:bg-zinc-800/70 hover:text-white flex items-center justify-between gap-3 transition-colors focus:bg-zinc-800/70 focus:outline-none"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
                  <div className="truncate">
                    <span className="font-medium text-zinc-100">
                      {item.name}
                    </span>
                    {remainder && (
                      <span className="text-zinc-500 ml-1">
                        — {remainder}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {item.type && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-800 text-zinc-400 border border-zinc-700/60 uppercase tracking-wide">
                      {item.type}
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-500 font-mono tabular-nums whitespace-nowrap">
                    {item.latitude.toFixed(2)}°, {item.longitude.toFixed(2)}°
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
