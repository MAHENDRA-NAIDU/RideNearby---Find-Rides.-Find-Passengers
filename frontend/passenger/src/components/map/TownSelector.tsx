import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, ChevronDown, Check, Search, AlertCircle } from 'lucide-react';
import { Town } from '../../types';

interface TownSelectorProps {
  towns: Town[];
  selectedTown: Town | null;
  onSelectTown: (town: Town) => void;
  isLoading?: boolean;
}

export const TownSelector: React.FC<TownSelectorProps> = ({
  towns,
  selectedTown,
  onSelectTown,
  isLoading = false,
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredTowns = towns.filter((town) =>
    `${town.name} ${town.state}`.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-cream-50/95 backdrop-blur-md border border-warmbrown-500/20 shadow-md hover:bg-cream-100 transition-all text-xs font-semibold text-forest-900"
        aria-expanded={isOpen}
      >
        <MapPin className="w-4 h-4 text-forest-900 shrink-0" />
        <span className="truncate max-w-[150px] sm:max-w-[200px]">
          {selectedTown ? `${selectedTown.name}, ${selectedTown.state}` : t('map.selectTown', 'Select Town')}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-warmbrown-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full mt-2 left-0 w-72 sm:w-80 bg-cream-50 rounded-2xl border border-warmbrown-500/20 shadow-2xl z-[1010] p-3 space-y-2 animate-in fade-in zoom-in-95 duration-150">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-warmbrown-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={t('map.searchTowns', 'Search town or state...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-cream-100/80 border border-warmbrown-500/20 text-forest-900 placeholder:text-warmbrown-500/60 focus:outline-none focus:ring-1 focus:ring-forest-900"
              autoFocus
            />
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
            {isLoading ? (
              <div className="py-6 text-center text-xs text-warmbrown-500">
                {t('common.loading', 'Loading towns...')}
              </div>
            ) : filteredTowns.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-2">
                <AlertCircle className="w-6 h-6 text-warmbrown-500/60 mx-auto" />
                <p className="text-xs text-warmbrown-500">
                  {t('map.noTownsFound', 'No operational towns found')}
                </p>
              </div>
            ) : (
              filteredTowns.map((town) => {
                const isSelected = selectedTown?.id === town.id;
                return (
                  <button
                    key={town.id}
                    type="button"
                    onClick={() => {
                      onSelectTown(town);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-forest-900 text-cream-50 font-semibold'
                        : 'hover:bg-cream-200/60 text-forest-900'
                    }`}
                  >
                    <div>
                      <div className="font-semibold">{town.name}</div>
                      <div
                        className={`text-[11px] ${
                          isSelected ? 'text-cream-200' : 'text-warmbrown-500'
                        }`}
                      >
                        {town.state}, {town.country}
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-cream-50" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

