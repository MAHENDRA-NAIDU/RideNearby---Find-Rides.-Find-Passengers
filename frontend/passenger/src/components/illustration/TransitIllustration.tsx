import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, RotateCcw } from 'lucide-react';
import Badge from '../common/Badge';

export const TransitIllustration: React.FC = () => {
  const { t } = useTranslation();
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0.2); // 0 to 1 along corridor

  // Simulation animation loop for the illustration
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 0.85) return 0.15;
        return Number((prev + 0.005).toFixed(3));
      });
    }, 50);

    return () => clearInterval(interval);
  }, [isPlaying]);

  // Interpolate auto position along path: start [100, 240] -> stop [420, 160] -> end [700, 100]
  // Path points:
  // P0 = (100, 240) - City Bus Stand
  // P1 = (350, 210) - Kalsanka Junction
  // P2 = (520, 150) - Innanje Cross / Passenger Wait Point
  // P3 = (720, 100) - Manipal Tiger Circle
  const autoX = 100 + progress * 620;
  // Curve equation:
  const autoY = 240 - progress * 140 + Math.sin(progress * Math.PI) * 20;

  // Passenger location is at progress = 0.65 -> x = 503, y = 160
  const passengerX = 505;
  const passengerY = 165;
  const isNearPassenger = Math.abs(autoX - passengerX) < 90;

  return (
    <div className="relative w-full rounded-3xl bg-cream-50 border border-warmbrown-500/20 p-5 sm:p-8 shadow-elevated overflow-hidden">
      {/* Mandatory Disclaimer Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-warmbrown-500/15">
        <div>
          <Badge variant="cherry" size="md" dot className="mb-2">
            {t('illustration.badge')}
          </Badge>
          <h3 className="font-serif text-2xl sm:text-3xl font-bold text-forest-900">
            {t('illustration.title')}
          </h3>
          <p className="text-sm sm:text-base text-warmbrown-500">
            {t('illustration.subtitle')}
          </p>
        </div>

        {/* Play/Pause controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cream-200 hover:bg-cream-300 text-forest-900 text-sm font-bold border border-warmbrown-500/20 transition-colors"
          >
            {isPlaying ? (
              <>
                <span className="w-2.5 h-2.5 rounded-sm bg-forest-900 inline-block" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Animate</span>
              </>
            )}
          </button>
          <button
            onClick={() => setProgress(0.15)}
            className="p-2 rounded-xl bg-cream-200 hover:bg-cream-300 text-forest-900 text-sm border border-warmbrown-500/20"
            title="Reset Illustration"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* SVG Canvas Map Graphic */}
      <div className="relative mt-4 w-full aspect-[16/8] min-h-[260px] sm:min-h-[320px] max-h-[400px] bg-[#EAE2D2] rounded-2xl border border-warmbrown-500/15 overflow-hidden">
        {/* Subtle Map Grid lines */}
        <svg
          viewBox="0 0 800 360"
          className="w-full h-full object-cover select-none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#DCCFBC" strokeWidth="0.75" />
            </pattern>
            <linearGradient id="routeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2B1D16" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#A0522D" stopOpacity="1" />
              <stop offset="100%" stopColor="#BA8252" stopOpacity="0.9" />
            </linearGradient>
            <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2B1D16" floodOpacity="0.25" />
            </filter>
          </defs>

          {/* Background Grid */}
          <rect width="100%" height="100%" fill="url(#grid)" />

          {/* Local Land Areas / Warm Sandy Earth */}
          <path
            d="M 50,40 Q 150,20 220,70 T 380,50 T 480,90 T 580,30 L 780,40 L 780,0 L 50,0 Z"
            fill="#EADECB"
            opacity="0.7"
          />
          <path
            d="M 20,320 Q 160,340 300,300 T 550,330 T 750,310 L 800,360 L 0,360 Z"
            fill="#EADECB"
            opacity="0.7"
          />

          {/* Minor local cross roads */}
          <path d="M 240,60 L 260,320" stroke="#D6CAB5" strokeWidth="6" strokeLinecap="round" />
          <path d="M 480,40 L 510,320" stroke="#D6CAB5" strokeWidth="6" strokeLinecap="round" />

          {/* Main Transit Corridor Route Line */}
          <path
            id="corridorPath"
            d="M 100,240 C 260,240 360,200 505,165 C 620,135 660,115 720,100"
            fill="none"
            stroke="url(#routeGrad)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 100,240 C 260,240 360,200 505,165 C 620,135 660,115 720,100"
            fill="none"
            stroke="#F6F0E6"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeLinecap="round"
          />

          {/* Start Terminal: City Bus Stand */}
          <g transform="translate(100, 240)">
            <circle r="14" fill="#2B1D16" filter="url(#shadow)" />
            <circle r="6" fill="#F6F0E6" />
            <text x="-15" y="34" className="text-[13px] font-sans font-bold fill-[#2B1D16]">
              Udupi City Stand
            </text>
          </g>

          {/* End Terminal: Manipal Tiger Circle */}
          <g transform="translate(720, 100)">
            <circle r="14" fill="#2B1D16" filter="url(#shadow)" />
            <circle r="6" fill="#F6F0E6" />
            <text x="-40" y="32" className="text-[13px] font-sans font-bold fill-[#2B1D16]">
              Manipal Tiger Circle
            </text>
          </g>

          {/* PASSENGER LOCATION & TEMPORARY WAITING PIN */}
          <g transform={`translate(${passengerX}, ${passengerY})`}>
            {/* Pulsing radius circle when auto approaches */}
            <circle
              r={isNearPassenger ? 40 : 25}
              fill="#B7473D"
              opacity={isNearPassenger ? 0.25 : 0.12}
              className="transition-all duration-300"
            />
            {/* Pin shadow */}
            <ellipse cx="0" cy="8" rx="8" ry="4" fill="#2B1D16" opacity="0.3" />
            {/* Pin body */}
            <path
              d="M 0,-24 C -8,-24 -12,-18 -12,-10 C -12,2 0,8 0,8 C 0,8 12,2 12,-10 C 12,-18 8,-24 0,-24 Z"
              fill="#B7473D"
              filter="url(#shadow)"
            />
            <circle cx="0" cy="-12" r="4.5" fill="#F6F0E6" />

            {/* Pin Callout Box */}
            <g transform="translate(18, -26)">
              <rect
                width="165"
                height="48"
                rx="8"
                fill="#FDFBF7"
                stroke="#B7473D"
                strokeWidth="1.5"
                filter="url(#shadow)"
              />
              <text x="10" y="19" className="text-[12px] font-sans font-bold fill-[#B7473D]">
                Passenger Waiting Pin
              </text>
              <text x="10" y="36" className="text-[11px] font-sans font-medium fill-[#7C5D47]">
                Valid for 15 min • No surge
              </text>
            </g>
          </g>

          {/* MOVING AUTO-RICKSHAW ICON */}
          <g transform={`translate(${autoX}, ${autoY})`}>
            {/* Auto shadow */}
            <ellipse cx="0" cy="14" rx="18" ry="6" fill="#2B1D16" opacity="0.35" />

            {/* Vehicle graphic container */}
            <g transform="translate(-20, -18)">
              <rect width="40" height="28" rx="7" fill="#2B1D16" filter="url(#shadow)" />
              {/* Wheels */}
              <circle cx="10" cy="27" r="4" fill="#F6F0E6" />
              <circle cx="30" cy="27" r="4" fill="#F6F0E6" />
              {/* Auto Canopy Roof */}
              <path d="M 6,14 L 10,5 L 28,5 L 34,14 Z" fill="#BA8252" />
              {/* Windshield */}
              <polygon points="28,7 34,14 26,14 22,7" fill="#F6F0E6" opacity="0.95" />
              {/* Headlight yellow glow */}
              <polygon points="38,14 65,8 65,22 38,18" fill="#F7DC6F" opacity="0.4" />
              <circle cx="38" cy="16" r="2.5" fill="#B7473D" />
            </g>

            {/* Alert beam when approaching passenger */}
            {isNearPassenger && (
              <g transform="translate(0, -32)">
                <rect
                  x="-75"
                  y="-20"
                  width="150"
                  height="26"
                  rx="6"
                  fill="#2B1D16"
                  filter="url(#shadow)"
                />
                <text x="0" y="-3" textAnchor="middle" className="text-[11px] font-sans font-bold fill-[#FDFBF7]">
                  Driver: Alert on Corridor!
                </text>
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* Explanatory Legend & Details */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-6 text-sm">
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-cream-100 border border-warmbrown-500/15">
          <div className="w-5 h-5 rounded-full bg-forest-900 border-2 border-cream-100 shrink-0" />
          <div>
            <span className="font-bold text-forest-900 block text-sm">{t('illustration.routeLegend')}</span>
            <span className="text-xs text-warmbrown-500 font-medium">Official transit corridor</span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-cream-100 border border-warmbrown-500/15">
          <div className="w-5 h-5 rounded-full bg-cherry-600 border-2 border-cream-100 shrink-0" />
          <div>
            <span className="font-bold text-forest-900 block text-sm">{t('illustration.pinLegend')}</span>
            <span className="text-xs text-warmbrown-500 font-medium">Automatic 15-min expiry</span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-cream-100 border border-warmbrown-500/15">
          <div className="w-5 h-5 rounded-lg bg-olive-600 border border-cream-100 shrink-0 flex items-center justify-center text-xs text-white font-bold">
            A
          </div>
          <div>
            <span className="font-bold text-forest-900 block text-sm">{t('illustration.autoLegend')}</span>
            <span className="text-xs text-warmbrown-500 font-medium">Verified on-duty driver</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransitIllustration;
