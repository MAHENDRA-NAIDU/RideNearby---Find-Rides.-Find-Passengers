import { useState, useCallback } from 'react';

export type GeolocationStatus =
  | 'IDLE'
  | 'LOCATING'
  | 'GRANTED'
  | 'DENIED'
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'ERROR';

export interface PassengerLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

export function usePassengerLocation() {
  const [location, setLocation] = useState<PassengerLocation | null>(null);
  const [status, setStatus] = useState<GeolocationStatus>('IDLE');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('UNAVAILABLE');
      setErrorMessage('Geolocation is not supported by your browser.');
      return;
    }

    setStatus('LOCATING');
    setErrorMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setLocation({
          lat: latitude,
          lng: longitude,
          accuracy,
        });
        setStatus('GRANTED');
        setErrorMessage(null);
      },
      (error) => {
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setStatus('DENIED');
            setErrorMessage(
              'Location permission denied. You can browse vehicles by selecting your town.'
            );
            break;
          case error.POSITION_UNAVAILABLE:
            setStatus('UNAVAILABLE');
            setErrorMessage('GPS location is currently unavailable on your device.');
            break;
          case error.TIMEOUT:
            setStatus('TIMEOUT');
            setErrorMessage('Location request timed out. Please try again.');
            break;
          default:
            setStatus('ERROR');
            setErrorMessage(error.message || 'Unable to determine your location.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, []);

  const dismissError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  return {
    location,
    status,
    errorMessage,
    requestLocation,
    dismissError,
  };
}

