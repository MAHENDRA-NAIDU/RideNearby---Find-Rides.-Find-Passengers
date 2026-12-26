import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  ShieldCheck,
  Navigation,
  Gauge,
  Clock,
  Compass,
  Users,
  Route as RouteIcon,
} from 'lucide-react';
import { PublicVehicle } from '../../services/locationService';
import Button from '../common/Button';
import Badge from '../common/Badge';

interface VehicleDetailSheetProps {
  vehicle: PublicVehicle | null;
  onClose: () => void;
}

export const VehicleDetailSheet: React.FC<VehicleDetailSheetProps> = ({ vehicle, onClose }) => {
  const { t } = useTranslation();

  if (!vehicle) return null;

  // Calculate relative freshness time
  const recordedTime = vehicle.recordedAt || vehicle.updatedAt;
  let relativeTimeStr = t('map.freshnessJustNow', 'Just now');

  if (recordedTime) {
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - new Date(recordedTime).getTime()) / 1000));
    if (elapsedSeconds < 10) {
      relativeTimeStr = t('map.freshnessJustNow', 'Just now');
    } else if (elapsedSeconds < 60) {
      relativeTimeStr = `${elapsedSeconds} ${t('map.secondsAgo', 'sec ago')}`;
    } else {
      const mins = Math.floor(elapsedSeconds / 60);
      relativeTimeStr = `${mins} ${t('map.minutesAgo', 'min ago')}`;
    }
  }

  // Heading cardinal helper
  const getCardinalDirection = (deg?: number): string => {
    if (deg === undefined || deg === null) return '';
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const index = Math.round(((deg % 360) / 45)) % 8;
    return directions[index];
  };

  const cardinal = getCardinalDirection(vehicle.heading);

  return (
    <aside
      role="dialog"
      aria-labelledby="vehicle-details-title"
      className="absolute bottom-4 left-4 right-4 md:left-auto md:right-6 md:top-20 md:bottom-auto md:w-96 bg-cream-50/95 backdrop-blur-md rounded-2xl border border-warmbrown-500/20 shadow-2xl p-5 z-[1000] space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-forest-900 text-cream-50 flex items-center justify-center font-bold shadow-md">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 17h14" />
              <path d="M19 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
              <path d="M5 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
              <path d="M5 13l2-8h8l3 5v6" />
              <path d="M14 5l1 4" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 id="vehicle-details-title" className="font-serif text-lg font-bold text-forest-900">
                {vehicle.registrationNumber}
              </h2>
              <Badge variant="olive" size="sm" dot>
                {t('map.onDutyBadge', 'On Duty')}
              </Badge>
            </div>
            <p className="text-xs text-warmbrown-500 font-medium capitalize">
              {vehicle.vehicleType.toLowerCase().replace('_', ' ')}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-warmbrown-500 hover:text-forest-900 hover:bg-cream-200/50 transition-colors"
          aria-label={t('common.close', 'Close')}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Corridor & Route Info */}
      {vehicle.routeName && (
        <div className="p-3 rounded-xl bg-cream-100/80 border border-warmbrown-500/10 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-900">
            <RouteIcon className="w-3.5 h-3.5 text-forest-900" />
            <span>{t('map.assignedCorridor', 'Assigned Corridor')}</span>
          </div>
          <p className="text-xs text-forest-900 font-medium pl-5">{vehicle.routeName}</p>
          {vehicle.direction && (
            <div className="flex items-center gap-1 pl-5 text-[11px] text-warmbrown-500">
              <Navigation className="w-3 h-3 rotate-45" />
              <span>{t('map.directionLabel', 'Direction')}: <strong className="text-forest-900 uppercase">{vehicle.direction}</strong></span>
            </div>
          )}
        </div>
      )}

      {/* Telemetry Stats Grid */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2.5 rounded-xl bg-cream-100/50 border border-warmbrown-500/10 flex items-center gap-2">
          <Gauge className="w-4 h-4 text-forest-900" />
          <div>
            <span className="text-[10px] text-warmbrown-500 uppercase font-medium">{t('map.speedLabel', 'Speed')}</span>
            <p className="font-semibold text-forest-900">{Math.round(vehicle.speed || 0)} km/h</p>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-cream-100/50 border border-warmbrown-500/10 flex items-center gap-2">
          <Compass className="w-4 h-4 text-forest-900" />
          <div>
            <span className="text-[10px] text-warmbrown-500 uppercase font-medium">{t('map.headingLabel', 'Heading')}</span>
            <p className="font-semibold text-forest-900">{cardinal ? `${cardinal} (${vehicle.heading || 0}°)` : `${vehicle.heading || 0}°`}</p>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-cream-100/50 border border-warmbrown-500/10 flex items-center gap-2">
          <Clock className="w-4 h-4 text-forest-900" />
          <div>
            <span className="text-[10px] text-warmbrown-500 uppercase font-medium">{t('map.freshnessLabel', 'GPS Ping')}</span>
            <p className="font-semibold text-forest-900">{relativeTimeStr}</p>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-cream-100/50 border border-warmbrown-500/10 flex items-center gap-2">
          <Users className="w-4 h-4 text-forest-900" />
          <div>
            <span className="text-[10px] text-warmbrown-500 uppercase font-medium">{t('map.capacityLabel', 'Capacity')}</span>
            <p className="font-semibold text-forest-900">{vehicle.capacity || 3} {t('map.passengers', 'Passengers')}</p>
          </div>
        </div>
      </div>

      {/* Community Transit Guarantee */}
      <div className="p-3 rounded-xl bg-sage-500/10 border border-sage-500/20 text-xs text-forest-900 space-y-1">
        <div className="flex items-center gap-1.5 font-semibold text-forest-900">
          <ShieldCheck className="w-4 h-4 text-forest-900" />
          <span>{t('map.verifiedNoticeTitle', 'Community-Direct Transit')}</span>
        </div>
        <p className="text-[11px] text-warmbrown-500 leading-relaxed">
          {t('map.verifiedNoticeDesc', 'No booking fees or surge markups. Wave to board or pay standard local meter rates via cash or UPI directly to the driver.')}
        </p>
      </div>

      <div className="pt-1">
        <Button variant="secondary" size="sm" className="w-full text-xs" onClick={onClose}>
          {t('common.dismiss', 'Dismiss Details')}
        </Button>
      </div>
    </aside>
  );
};
