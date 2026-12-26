import React, { useRef, useEffect } from 'react';

export interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  error?: boolean;
}

export const OtpInput: React.FC<OtpInputProps> = ({
  value,
  onChange,
  length = 6,
  disabled = false,
  autoFocus = true,
  error = false,
}) => {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (autoFocus && inputsRef.current[0]) {
      inputsRef.current[0].focus();
    }
  }, [autoFocus]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
    const rawVal = e.target.value;
    const digit = rawVal.replace(/\D/g, '').slice(-1);

    const otpArray = value.padEnd(length, ' ').split('').slice(0, length);
    otpArray[index] = digit || ' ';
    const newOtp = otpArray.join('').trimEnd();

    onChange(newOtp);

    // Auto-advance to next input if digit entered
    if (digit && index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === 'Backspace') {
      if (!value[index] || value[index] === ' ') {
        // Move to previous box on backspace if current is empty
        if (index > 0) {
          inputsRef.current[index - 1]?.focus();
        }
      } else {
        const otpArray = value.padEnd(length, ' ').split('').slice(0, length);
        otpArray[index] = ' ';
        onChange(otpArray.join('').trimEnd());
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (pasteData) {
      onChange(pasteData);
      const focusIndex = Math.min(pasteData.length, length - 1);
      inputsRef.current[focusIndex]?.focus();
    }
  };

  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 w-full max-w-full mx-auto">
      {Array.from({ length }).map((_, index) => {
        const char = value[index] || '';
        return (
          <input
            key={index}
            ref={(el) => (inputsRef.current[index] = el)}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            value={char.trim()}
            disabled={disabled}
            onChange={(e) => handleChange(e, index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onPaste={handlePaste}
            className={`flex-1 min-w-0 max-w-[3rem] h-12 sm:h-14 text-center text-lg sm:text-2xl font-serif font-bold rounded-xl bg-cream-50 border transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-forest-900 focus:border-forest-900 disabled:opacity-50 disabled:bg-cream-200/50 ${
              error
                ? 'border-cherry-600 focus:ring-cherry-600 focus:border-cherry-600 text-cherry-600'
                : char
                ? 'border-forest-900 bg-white text-forest-900 shadow-sm'
                : 'border-warmbrown-500/30 text-forest-900 hover:border-warmbrown-500/50'
            }`}
          />
        );
      })}
    </div>
  );
};

export default OtpInput;
