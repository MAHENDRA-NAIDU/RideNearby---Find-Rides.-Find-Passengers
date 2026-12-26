import L from 'leaflet';

/**
 * Creates a distinctive DivIcon for a waiting passenger pin.
 * Uses cherry-red (#B7473D) with a pulsing ring animation indicating presence.
 */
export function createWaitingPinIcon(isOwn = false): L.DivIcon {
  const outerSize = isOwn ? 44 : 36;
  const innerSize = isOwn ? 28 : 22;
  const dotSize = isOwn ? 8 : 6;
  const pinColor = '#B7473D';
  const borderColor = '#F3EBDD';
  const ringColor = isOwn ? 'rgba(183,71,61,0.35)' : 'rgba(183,71,61,0.22)';

  return L.divIcon({
    className: 'custom-waiting-pin-marker',
    html: `
      <div style="position:relative;width:${outerSize}px;height:${outerSize}px;display:flex;align-items:center;justify-content:center;">
        <!-- Pulsing outer ring -->
        <div style="position:absolute;width:${outerSize}px;height:${outerSize}px;border-radius:50%;background-color:${ringColor};animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></div>
        <!-- Pin body circle -->
        <div style="position:absolute;width:${innerSize}px;height:${innerSize}px;border-radius:50%;background-color:${pinColor};border:3px solid ${borderColor};box-shadow:0 4px 8px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;">
          <!-- Person silhouette dot -->
          <div style="width:${dotSize}px;height:${dotSize}px;border-radius:50%;background-color:${borderColor};"></div>
        </div>
      </div>
    `,
    iconSize: [outerSize, outerSize],
    iconAnchor: [outerSize / 2, outerSize / 2],
    popupAnchor: [0, -(outerSize / 2)],
  });
}


/**
 * Creates a custom pulsing DivIcon for passenger location.
 */
export function createPassengerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'custom-passenger-marker',
    html: `
      <div style="position: relative; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center;">
        <div style="position: absolute; width: 36px; height: 36px; border-radius: 50%; background-color: rgba(43, 29, 22, 0.2); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
        <div style="position: absolute; width: 22px; height: 22px; border-radius: 50%; background-color: #2B1D16; border: 3px solid #F6F0E6; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.2);"></div>
        <div style="position: absolute; width: 6px; height: 6px; border-radius: 50%; background-color: #F6F0E6;"></div>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

/**
 * Creates a custom brand DivIcon for auto-rickshaw or local vehicles.
 * Includes heading orientation arrow and registration plate snippet.
 */
export function createVehicleIcon(options: {
  vehicleType: string;
  registrationNumber: string;
  heading?: number;
  isSelected?: boolean;
}): L.DivIcon {
  const { registrationNumber, heading = 0, isSelected = false } = options;
  const shortPlate = registrationNumber ? registrationNumber.split('-').slice(-2).join('-') : 'AUTO';
  const rotation = heading || 0;
  const borderColor = isSelected ? '#B7473D' : '#F6F0E6';
  const borderWidth = isSelected ? '3px' : '2px';
  const scale = isSelected ? 'scale(1.15)' : 'scale(1)';

  return L.divIcon({
    className: 'custom-vehicle-marker',
    html: `
      <div style="
        display: flex;
        flex-direction: column;
        align-items: center;
        transform: ${scale};
        transition: transform 0.2s ease, filter 0.2s ease;
      ">
        <!-- Floating plate pill -->
        <div style="
          background-color: #2B1D16;
          color: #F6F0E6;
          font-family: 'Plus Jakarta Sans', sans-serif;
          font-size: 11px;
          font-weight: 700;
          padding: 1px 7px;
          border-radius: 9999px;
          white-space: nowrap;
          box-shadow: 0 2px 4px rgba(0,0,0,0.25);
          border: 1px solid rgba(246, 240, 230, 0.4);
          margin-bottom: 2px;
        ">
          ${shortPlate}
        </div>

        <!-- Vehicle pin with heading arrow -->
        <div style="
          position: relative;
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: linear-gradient(135deg, #2B1D16 0%, #1D130E 100%);
          border: ${borderWidth} solid ${borderColor};
          box-shadow: 0 4px 10px rgba(43, 29, 22, 0.35);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <!-- Heading direction indicator -->
          ${
            heading !== undefined && heading !== null
              ? `
            <div style="
              position: absolute;
              top: -6px;
              width: 0;
              height: 0;
              border-left: 5px solid transparent;
              border-right: 5px solid transparent;
              border-bottom: 7px solid #B7473D;
              transform: rotate(${rotation}deg);
              transform-origin: 5px 25px;
            "></div>
          `
              : ''
          }

          <!-- Auto-Rickshaw SVG icon -->
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F6F0E6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 17h14" />
            <path d="M19 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
            <path d="M5 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
            <path d="M5 13l2-8h8l3 5v6" />
            <path d="M14 5l1 4" />
            <circle cx="12" cy="14" r="1" fill="#F6F0E6" />
          </svg>
        </div>
      </div>
    `,
    iconSize: [48, 56],
    iconAnchor: [24, 48],
    popupAnchor: [0, -48],
  });
}

