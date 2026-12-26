import React, { useState, useEffect } from 'react';
import { RotateCcw } from 'lucide-react';

export interface CountdownTimerProps {
  initialSeconds?: number;
  onResend: () => Promise<void> | void;
  isLoading?: boolean;
}

export const CountdownTimer: React.FC<CountdownTimerProps> = ({
  initialSeconds = 60,
  onResend,
  isLoading = false,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (secondsLeft <= 0) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleResendClick = async () => {
    if (secondsLeft > 0 || isLoading) return;
    await onResend();
    setSecondsLeft(initialSeconds);
  };

  return (
    <div className="flex items-center justify-center gap-2 text-sm text-warmbrown-500 font-medium">
      {secondsLeft > 0 ? (
        <span>
          Resend code in <strong className="font-bold text-forest-900">{secondsLeft}s</strong>
        </span>
      ) : (
        <button
          type="button"
          onClick={handleResendClick}
          disabled={isLoading}
          className="inline-flex items-center gap-2 font-bold text-olive-600 hover:text-forest-900 transition-colors focus:outline-none disabled:opacity-50 text-sm"
        >
          <RotateCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Resend OTP Code</span>
        </button>
      )}
    </div>
  );
};

export default CountdownTimer;
