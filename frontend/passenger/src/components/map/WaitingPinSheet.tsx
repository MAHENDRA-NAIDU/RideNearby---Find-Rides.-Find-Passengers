import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  MapPin,
  Clock,
  AlertCircle,
  Loader2,
  Trash2,
  Navigation,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { WaitingPin } from '../../types';
import { pinService } from '../../services/pinService';
import { PassengerLocation } from '../../hooks/usePassengerLocation';
import { usePinCountdown } from '../../hooks/usePinCountdown';
import { useAuth } from '../../context/AuthContext';
import Button from '../common/Button';
import Badge from '../common/Badge';

interface WaitingPinSheetProps {
  isOpen: boolean;
  onClose: () => void;
  townId?: string;
  townName?: string;
  passengerLocation: PassengerLocation | null;
  activePin: WaitingPin | null;
  onRequestLocation: () => void;
  onPinCreated: (pin: WaitingPin) => void;
  onPinCancelled: (pinId: string) => void;
}

export const WaitingPinSheet: React.FC<WaitingPinSheetProps> = ({
  isOpen,
  onClose,
  townId,
  townName,
  passengerLocation,
  activePin,
  onRequestLocation,
  onPinCreated,
  onPinCancelled,
}) => {
  const { t } = useTranslation();
  const { isAuthenticated, user } = useAuth();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Active pin live countdown
  const remainingSeconds = usePinCountdown(activePin ? activePin.expiresAt : null);

  const totalDurationSeconds = useMemo(() => {
    if (!activePin?.expiresAt || !activePin?.createdAt) return 15 * 60;
    const diff = Math.round(
      (new Date(activePin.expiresAt).getTime() - new Date(activePin.createdAt).getTime()) / 1000
    );
    return diff > 0 ? diff : 15 * 60;
  }, [activePin]);

  if (!isOpen) return null;

  const formatCountdown = (totalSeconds: number): string => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleCreatePin = async () => {
    if (!townId) {
      setErrorMsg(t('pin.selectTownFirst', 'Please select a town first.'));
      return;
    }

    if (!passengerLocation) {
      setErrorMsg(t('pin.locationRequired', 'Location permission is required to place a waiting pin.'));
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      // Backend expects [longitude, latitude] GeoJSON coordinate pair
      const pin = await pinService.createPin(townId, [
        passengerLocation.lng,
        passengerLocation.lat,
      ]);
      onPinCreated(pin);
    } catch (err: any) {
      const backendMessage =
        err?.response?.data?.message || err?.message || t('pin.pinCreatingError', 'Failed to place pin. Please try again.');
      setErrorMsg(backendMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelPin = async () => {
    if (!activePin) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await pinService.cancelPin(activePin.id);
      onPinCancelled(activePin.id);
      setConfirmCancel(false);
    } catch (err: any) {
      const backendMessage =
        err?.response?.data?.message || err?.message || t('pin.pinCancellingError', 'Failed to cancel pin. Please try again.');
      setErrorMsg(backendMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <aside
      role="dialog"
      aria-labelledby="waiting-pin-sheet-title"
      className="absolute bottom-4 left-4 right-4 md:left-auto md:right-6 md:top-20 md:bottom-auto md:w-96 bg-cream-50/95 backdrop-blur-md rounded-2xl border border-warmbrown-500/20 shadow-2xl p-5 z-[1000] space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-cherry-500 text-cream-50 flex items-center justify-center font-bold shadow-md">
            <MapPin className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 id="waiting-pin-sheet-title" className="font-serif text-lg font-bold text-forest-900">
                {activePin ? t('pin.yourActivePin', 'Your Waiting Pin') : t('pin.placePinTitle', 'Place Waiting Pin')}
              </h2>
              {activePin && (
                <Badge variant="cherry" size="sm" dot>
                  {t('pin.pinActive', 'Active')}
                </Badge>
              )}
            </div>
            <p className="text-xs text-warmbrown-500 font-medium">
              {townName || t('brand.name', 'RideNearby')}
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

      {/* Error alert banner */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-forest-900 flex items-start gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="flex-1 leading-relaxed text-[11px] text-warmbrown-500 font-medium">
            {errorMsg}
          </p>
        </div>
      )}

      {/* CASE 1: Passenger has an active waiting pin */}
      {activePin ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-cream-100/90 border border-warmbrown-500/15 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-warmbrown-500 font-medium flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-cherry-500" />
                {t('pin.remainingTime', 'Remaining Time')}:
              </span>
              <span className="font-mono text-base font-bold text-cherry-500">
                {formatCountdown(remainingSeconds)}
              </span>
            </div>

            <div className="w-full bg-cream-200/60 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-cherry-500 h-1.5 rounded-full transition-all duration-1000"
                style={{
                  width: `${Math.min(100, (remainingSeconds / totalDurationSeconds) * 100)}%`,
                }}
              />
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-warmbrown-500 pt-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-olive-600 shrink-0" />
              <span>{t('pin.driversNotified', 'Nearby drivers on this corridor have been notified.')}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-sage-500/10 border border-sage-500/20 text-xs text-forest-900 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-forest-900">
              <ShieldCheck className="w-4 h-4 text-forest-900" />
              <span>{t('map.verifiedNoticeTitle', 'Community-Direct Transit')}</span>
            </div>
            <p className="text-[11px] text-warmbrown-500 leading-relaxed">
              {t(
                'map.verifiedNoticeDesc',
                'No booking fees or surge markups. Wave to board or pay standard local meter rates via cash or UPI directly to the driver.'
              )}
            </p>
          </div>

          {/* Cancellation section */}
          {!confirmCancel ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs text-cherry-500 hover:text-cherry-600 hover:bg-cherry-500/10 border-cherry-500/30"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => setConfirmCancel(true)}
            >
              {t('pin.cancelPin', 'Cancel Waiting Pin')}
            </Button>
          ) : (
            <div className="space-y-2 p-3 rounded-xl bg-cherry-500/10 border border-cherry-500/20 text-xs">
              <p className="text-[11px] text-forest-900 font-medium">
                {t('pin.confirmCancelPrompt', 'Are you sure you want to cancel your waiting pin?')}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 text-xs bg-cherry-500 hover:bg-cherry-600 border-none"
                  disabled={isSubmitting}
                  onClick={handleCancelPin}
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    t('pin.confirmCancel', 'Yes, Cancel')
                  )}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={() => setConfirmCancel(false)}
                >
                  {t('common.back', 'Back')}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* CASE 2: No active pin yet -> Creation Form */
        <div className="space-y-4">
          <p className="text-xs text-warmbrown-500 leading-relaxed">
            {t(
              'pin.placePinDesc',
              'Signal nearby drivers that you need a ride. Your pin is visible for a limited time along this town corridor.'
            )}
          </p>

          {/* Auth check */}
          {(!isAuthenticated || !user?.isPhoneVerified) ? (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs space-y-2">
              <p className="text-[11px] text-forest-900 font-medium">
                {t('pin.signInToDropPin', 'Sign in and verify your mobile number to drop a waiting pin.')}
              </p>
            </div>
          ) : (
            <>
              {/* Location Status Preview */}
              <div className="p-3 rounded-xl bg-cream-100/90 border border-warmbrown-500/15 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-forest-900 flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-forest-900" />
                    {t('pin.waitingLocation', 'Waiting Location')}
                  </span>
                  {passengerLocation ? (
                    <Badge variant="olive" size="sm" dot>
                      GPS Ready
                    </Badge>
                  ) : (
                    <Badge variant="cherry" size="sm">
                      Location Needed
                    </Badge>
                  )}
                </div>

                {passengerLocation ? (
                  <p className="text-[11px] text-warmbrown-500 font-mono">
                    [{passengerLocation.lat.toFixed(5)}, {passengerLocation.lng.toFixed(5)}]
                    {passengerLocation.accuracy && (
                      <span className="text-[10px] text-warmbrown-500/80 ml-1">
                        (±{Math.round(passengerLocation.accuracy)}m)
                      </span>
                    )}
                  </p>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] text-warmbrown-500">
                      {t('pin.locationRequired', 'Location permission is required to place a waiting pin.')}
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full text-xs"
                      onClick={onRequestLocation}
                    >
                      {t('pin.useCurrentLocation', 'Use My Current Location')}
                    </Button>
                  </div>
                )}
              </div>

              {/* Transit rules reminder */}
              <div className="p-2.5 rounded-xl bg-sage-500/10 border border-sage-500/20 text-[11px] text-warmbrown-500 space-y-1">
                <p>• {t('pin.rule1', 'Pins expire automatically after 15 minutes or when cancelled.')}</p>
                <p>• {t('pin.rule2', 'Approaching drivers receive a proximity alert along this route.')}</p>
                <p>• {t('pin.rule3', 'Direct meter / cash fare. No app booking or ride allocation.')}</p>
              </div>

              {/* Submit Pin Button */}
              <Button
                variant="primary"
                size="md"
                className="w-full text-xs font-semibold bg-cherry-500 hover:bg-cherry-600 border-none shadow-md"
                disabled={isSubmitting || !passengerLocation || !townId}
                onClick={handleCreatePin}
                icon={
                  isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MapPin className="w-4 h-4" />
                  )
                }
              >
                {isSubmitting
                  ? t('common.loading', 'Placing Pin...')
                  : t('pin.dropPinButton', 'Place Waiting Pin')}
              </Button>
            </>
          )}
        </div>
      )}
    </aside>
  );
};

export default WaitingPinSheet;
