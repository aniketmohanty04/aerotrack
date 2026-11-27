import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import {
  Search,
  Loader2,
  MapPin,
  AlertCircle,
  X,
  LocateFixed,
  Clock,
  Building2,
  TrainFront,
  GraduationCap,
  Trees,
  Navigation,
} from 'lucide-react';

export interface SearchResult {
  name: string;
  subtitle: string;
  full_name: string;
  latitude: number;
  longitude: number;
  categoryLabel?: string;
  iconType?: 'city' | 'transit' | 'education' | 'park' | 'street' | 'place';
}

interface SearchBarProps {
  onSelect: (lat: number, lon: number, displayName?: string) => void;
  biasLat?: number;
  biasLon?: number;
}

const API_BASE = import.meta.env.VITE_API_URL || '';
const RECENT_STORAGE_KEY = 'aerotrack_recent_searches';
const MAX_RECENT = 4;

/**
 * Sanitizes user search input against XSS, HTML injection, control characters, and protocol injection.
 * Truncates queries to max 100 characters to prevent buffer and Denial of Service abuses.
 */
export function sanitizeSearchInput(input: string): string {
  if (!input) return '';
  return input
    .slice(0, 100)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\x00-\x1F\x7F-\x9F]/g, '')
    .replace(/(javascript|data|vbscript):/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/\s+/g, ' ');
}

function classifyPhotonFeature(props: any): {
  categoryLabel?: string;
  iconType: SearchResult['iconType'];
} {
  const key = String(props?.osm_key || '').toLowerCase();
  const val = String(props?.osm_value || '').toLowerCase();
  const type = String(props?.type || '').toLowerCase();

  if (key === 'railway' || key === 'aeroway' || key === 'public_transport' || val === 'station' || val === 'aerodrome') {
    return {
      categoryLabel: val === 'aerodrome' ? 'Airport' : 'Transit',
      iconType: 'transit',
    };
  }
  if (val === 'university' || val === 'college' || val === 'school') {
    return {
      categoryLabel: val.charAt(0).toUpperCase() + val.slice(1),
      iconType: 'education',
    };
  }
  if (key === 'leisure' || val === 'park' || val === 'garden' || val === 'forest') {
    return { categoryLabel: 'Park', iconType: 'park' };
  }
  if (type === 'city' || val === 'city' || val === 'town' || val === 'village' || type === 'state' || type === 'country') {
    return {
      categoryLabel: val === 'town' || val === 'village' ? val.charAt(0).toUpperCase() + val.slice(1) : 'City',
      iconType: 'city',
    };
  }
  if (key === 'highway' || type === 'street') {
    return { categoryLabel: 'Street', iconType: 'street' };
  }
  if (type === 'district' || type === 'locality' || val === 'suburb' || val === 'neighbourhood') {
    return { categoryLabel: 'Area', iconType: 'place' };
  }
  return { categoryLabel: undefined, iconType: 'place' };
}

function mapPhotonFeatures(features: any[]): SearchResult[] {
  const seen = new Set<string>();
  const mapped: SearchResult[] = [];

  for (const f of features) {
    const coords = f?.geometry?.coordinates;
    const props = f?.props || f?.properties || {};
    if (!Array.isArray(coords) || coords.length < 2) continue;

    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const primaryName =
      props.name ||
      [props.housenumber, props.street].filter(Boolean).join(' ') ||
      props.locality ||
      props.city ||
      props.state ||
      props.country;
    if (!primaryName) continue;

    // Build clean Google-Maps-style hierarchical subtitle without duplicates
    const rawParts = [
      props.street && props.name && props.street !== props.name ? props.street : null,
      props.locality,
      props.district,
      props.city,
      props.county && props.county !== props.city && props.county !== props.district ? props.county : null,
      props.state,
      props.country,
    ].filter(Boolean) as string[];

    const subtitleParts: string[] = [];
    const primaryLower = primaryName.toLowerCase();
    for (const part of rawParts) {
      const lower = part.toLowerCase();
      if (lower === primaryLower) continue;
      if (subtitleParts.some((s) => s.toLowerCase() === lower)) continue;
      subtitleParts.push(part);
    }

    const subtitle = subtitleParts.slice(0, 3).join(', ');
    const fullName = subtitle ? `${primaryName}, ${subtitle}` : primaryName;

    // Deduplicate near-identical entries
    const dedupKey = `${primaryLower}|${subtitleParts.slice(0, 2).join(',').toLowerCase()}|${lat.toFixed(1)},${lon.toFixed(1)}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const { categoryLabel, iconType } = classifyPhotonFeature(props);

    mapped.push({
      name: primaryName,
      subtitle,
      full_name: fullName,
      latitude: lat,
      longitude: lon,
      categoryLabel,
      iconType,
    });
  }

  return mapped.slice(0, 7);
}

const CategoryIcon: React.FC<{ type?: SearchResult['iconType'] }> = ({ type }) => {
  switch (type) {
    case 'city':
      return <Building2 className="w-3.5 h-3.5 text-zinc-400" />;
    case 'transit':
      return <TrainFront className="w-3.5 h-3.5 text-zinc-400" />;
    case 'education':
      return <GraduationCap className="w-3.5 h-3.5 text-zinc-400" />;
    case 'park':
      return <Trees className="w-3.5 h-3.5 text-zinc-400" />;
    case 'street':
      return <Navigation className="w-3.5 h-3.5 text-zinc-400" />;
    default:
      return <MapPin className="w-3.5 h-3.5 text-zinc-400" />;
  }
};

function highlightMatch(text: string, query: string): React.ReactNode {
  const clean = query.trim();
  if (!clean) return text;
  const idx = text.toLowerCase().indexOf(clean.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-white font-semibold">{text.slice(idx, idx + clean.length)}</span>
      {text.slice(idx + clean.length)}
    </>
  );
}

export const SearchBar: React.FC<SearchBarProps> = ({ onSelect, biasLat, biasLon }) => {
  const [query, setQuery] = useState<string>('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [recentSearches, setRecentSearches] = useState<SearchResult[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [searchError, setSearchError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, SearchResult[]>>(new Map());

  const saveRecent = useCallback((item: SearchResult) => {
    setRecentSearches((prev) => {
      const filtered = prev.filter(
        (r) => !(r.name === item.name && Math.abs(r.latitude - item.latitude) < 0.01)
      );
      const next = [item, ...filtered].slice(0, MAX_RECENT);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage quota errors */
      }
      return next;
    });
  }, []);

  // Fast 220ms typeahead search powered by Photon (OSM) with Open-Meteo & backend fallbacks
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = sanitizeSearchInput(query).trim();
    if (trimmed.length < 2) {
      if (abortRef.current) abortRef.current.abort();
      setResults([]);
      setIsLoading(false);
      setSearchError(null);
      setActiveIndex(-1);
      return;
    }

    const cacheKey = `${trimmed.toLowerCase()}|${biasLat?.toFixed(1) ?? ''},${biasLon?.toFixed(1) ?? ''}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setResults(cached);
      setIsLoading(false);
      setSearchError(null);
      setActiveIndex(cached.length > 0 ? 0 : -1);
      return;
    }

    setIsLoading(true);

    debounceTimerRef.current = setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        setSearchError(null);
        const encoded = encodeURIComponent(trimmed);
        let photonUrl = `https://photon.komoot.io/api/?q=${encoded}&limit=8&lang=en`;
        if (typeof biasLat === 'number' && typeof biasLon === 'number') {
          photonUrl += `&lat=${biasLat.toFixed(3)}&lon=${biasLon.toFixed(3)}`;
        }

        const photonRes = await axios.get(photonUrl, {
          signal: controller.signal,
          timeout: 3500,
        });
        let mapped = mapPhotonFeatures(photonRes.data?.features || []);

        // Fallback to Open-Meteo Geocoding if Photon returns empty
        if (mapped.length === 0) {
          const geoRes = await axios.get(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encoded}&count=6&language=en&format=json`,
            { signal: controller.signal, timeout: 3500 }
          );
          const geoData = geoRes.data?.results || [];
          mapped = geoData.map((item: any) => {
            const sub = [item.admin1, item.country].filter(Boolean).join(', ');
            return {
              name: item.name,
              subtitle: sub,
              full_name: sub ? `${item.name}, ${sub}` : item.name,
              latitude: item.latitude,
              longitude: item.longitude,
              categoryLabel: 'City',
              iconType: 'city' as const,
            };
          });
        }

        cacheRef.current.set(cacheKey, mapped);
        setResults(mapped);
        setIsOpen(true);
        setActiveIndex(mapped.length > 0 ? 0 : -1);
      } catch (err: any) {
        if (axios.isCancel(err)) return;

        // Secondary fallback to backend /api/search if Photon is unreachable
        try {
          const encoded = encodeURIComponent(trimmed);
          const backendRes = await axios.get(`${API_BASE}/api/search?q=${encoded}`, {
            signal: controller.signal,
            timeout: 4000,
          });
          const mapped: SearchResult[] = (backendRes.data || []).map((item: any) => {
            const parts = String(item.full_name || '').split(',').map((s: string) => s.trim());
            const sub = parts.slice(1, 4).join(', ');
            return {
              name: item.name,
              subtitle: sub,
              full_name: item.full_name || item.name,
              latitude: item.latitude,
              longitude: item.longitude,
              categoryLabel: item.type ? String(item.type).replace(/_/g, ' ') : undefined,
              iconType: 'place',
            };
          });
          cacheRef.current.set(cacheKey, mapped);
          setResults(mapped);
          setIsOpen(true);
          setActiveIndex(mapped.length > 0 ? 0 : -1);
          setSearchError(null);
        } catch (fallbackErr: any) {
          if (axios.isCancel(fallbackErr)) return;
          setResults([]);
          setIsOpen(true);
          setSearchError('Unable to search places. Check your connection.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 220);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, biasLat, biasLon]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectSuggestion = (item: SearchResult) => {
    const displayName = item.subtitle ? `${item.name}, ${item.subtitle.split(',')[0].trim()}` : item.name;
    onSelect(item.latitude, item.longitude, item.full_name || displayName);
    saveRecent(item);
    setQuery(item.name);
    setIsOpen(false);
    setActiveIndex(-1);
    setSearchError(null);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setSearchError('Geolocation is not supported by your browser.');
      setIsOpen(true);
      return;
    }

    setIsLocating(true);
    setSearchError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const userLat = pos.coords.latitude;
        const userLon = pos.coords.longitude;
        let resolvedName = `${userLat.toFixed(3)}°, ${userLon.toFixed(3)}°`;

        try {
          const bdcRes = await axios.get(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${userLat}&longitude=${userLon}&localityLanguage=en`,
            { timeout: 3500 }
          );
          const d = bdcRes.data || {};
          const parts = [d.city || d.locality, d.principalSubdivision, d.countryName].filter(Boolean);
          if (parts.length > 0) resolvedName = parts.join(', ');
        } catch {
          /* fallback to coordinates */
        }

        onSelect(userLat, userLon, resolvedName);
        setQuery(resolvedName.split(',')[0]);
        setIsLocating(false);
        setIsOpen(false);
      },
      () => {
        setIsLocating(false);
        setSearchError('Location permission denied. Search a place manually.');
        setIsOpen(true);
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  const trimmedQuery = sanitizeSearchInput(query).trim();
  const showRecent = isOpen && trimmedQuery.length < 2 && recentSearches.length > 0;
  const activeList = trimmedQuery.length >= 2 ? results : recentSearches;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
      return;
    }

    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (activeList.length > 0) {
        setActiveIndex((prev) => (prev + 1) % activeList.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeList.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? activeList.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (isOpen && activeList.length > 0) {
        e.preventDefault();
        const target = activeIndex >= 0 && activeIndex < activeList.length ? activeList[activeIndex] : activeList[0];
        handleSelectSuggestion(target);
      }
    }
  };

  const showDropdown = Boolean(
    isOpen &&
    (showRecent ||
      (trimmedQuery.length >= 2 && (results.length > 0 || searchError || !isLoading)) ||
      (trimmedQuery.length < 2 && !searchError))
  );

  return (
    <div ref={containerRef} className="relative w-full sm:w-80 md:w-[400px]">
      <div className="relative flex items-center">
        <Search className="absolute left-3 w-3.5 h-3.5 text-zinc-500 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          maxLength={100}
          autoComplete="off"
          spellCheck="false"
          role="combobox"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          onChange={(e) => {
            const clean = sanitizeSearchInput(e.target.value);
            setQuery(clean);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search city, campus, landmark, or address..."
          className="w-full bg-zinc-900/90 border border-zinc-800 focus:border-zinc-500 focus:bg-zinc-900 focus:outline-none rounded-lg pl-9 pr-16 py-1.5 text-xs sm:text-sm text-zinc-100 placeholder-zinc-500 transition-colors"
        />

        {/* Right Controls: Clear, Loading Spinner, and GPS Locate */}
        <div className="absolute right-2 flex items-center gap-1">
          {query.trim().length > 0 && !isLoading && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setActiveIndex(-1);
                setSearchError(null);
                inputRef.current?.focus();
              }}
              className="p-1 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 transition-colors"
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {isLoading && <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin mr-1" />}
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isLocating}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-teal-400 transition-colors disabled:opacity-50"
            title="Use my current location"
            aria-label="Use my current location"
          >
            {isLocating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-400" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Google-Maps-Style Autocomplete Dropdown */}
      {showDropdown && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#111114] border border-zinc-800 rounded-lg shadow-2xl z-[500] overflow-hidden divide-y divide-zinc-800/70 max-h-80 overflow-y-auto">
          {/* Quick Current Location Row when search is empty */}
          {trimmedQuery.length < 2 && (
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              className="w-full text-left px-3.5 py-2.5 text-xs text-teal-400 hover:bg-zinc-800/70 flex items-center gap-2.5 transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="font-medium">
                {isLocating ? 'Detecting your current location...' : 'Use current location'}
              </span>
            </button>
          )}

          {searchError && (
            <div className="px-3.5 py-2.5 text-xs text-amber-400 flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {!searchError && trimmedQuery.length >= 2 && results.length === 0 && !isLoading && (
            <div className="px-3.5 py-3 text-xs text-zinc-500 flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
              <span>No places found for &quot;{trimmedQuery}&quot;</span>
            </div>
          )}

          {/* Recent Searches Header */}
          {showRecent && (
            <div className="px-3.5 py-1.5 flex items-center justify-between bg-zinc-950/60">
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Recent
              </span>
              <button
                type="button"
                onClick={() => {
                  setRecentSearches([]);
                  try {
                    localStorage.removeItem(RECENT_STORAGE_KEY);
                  } catch {}
                }}
                className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                Clear
              </button>
            </div>
          )}

          {/* Results or Recent Items */}
          {(trimmedQuery.length >= 2 ? results : recentSearches).map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            const isRecentMode = trimmedQuery.length < 2;

            return (
              <button
                key={`${item.name}-${item.latitude}-${idx}`}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelectSuggestion(item)}
                className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 transition-colors focus:outline-none ${
                  isHighlighted ? 'bg-zinc-800/80 text-white' : 'text-zinc-300 hover:bg-zinc-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center flex-shrink-0">
                    {isRecentMode ? (
                      <Clock className="w-3.5 h-3.5 text-zinc-500" />
                    ) : (
                      <CategoryIcon type={item.iconType} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-zinc-200 font-medium">
                      {isRecentMode ? item.name : highlightMatch(item.name, trimmedQuery)}
                    </div>
                    {item.subtitle && (
                      <div className="truncate text-[11px] text-zinc-500 mt-0.5">
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </div>

                {item.categoryLabel && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-900 text-zinc-400 border border-zinc-800 flex-shrink-0">
                    {item.categoryLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
