import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { authService, maskPhoneNumber } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import OtpInput from '../components/common/OtpInput';
import CountdownTimer from '../components/common/CountdownTimer';

export const OtpVerifyPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();

  // State passed from Login or Register page
  const phoneNumber = (location.state as any)?.phoneNumber || '';
  const registrationName = (location.state as any)?.name;
  const isRegistration = (location.state as any)?.isRegistration || false;
  const requestedRole: 'PASSENGER' | 'DRIVER' =
    (location.state as any)?.role === 'DRIVER' ? 'DRIVER' : 'PASSENGER';
  const fromLocation = (location.state as any)?.from;

  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);

  // If no phone number in state, prompt to return to login
  if (!phoneNumber) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <Card variant="elevated" padding="lg" className="space-y-4">
          <h2 className="font-serif text-2xl font-bold text-forest-900">
            {t('auth.noPhoneProvided')}
          </h2>
          <p className="text-xs text-warmbrown-500">
            {t('auth.noPhoneDesc')}
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={() => navigate(requestedRole === 'DRIVER' ? '/driver/login' : '/login')}
          >
            {t('auth.backToSignIn')}
          </Button>
        </Card>
      </div>
    );
  }

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (otp.length < 6) {
      setError(t('auth.otpIncomplete'));
      return;
    }

    setIsLoading(true);

    try {
      const data = await authService.verifyOtp(phoneNumber, otp, registrationName, requestedRole);
      setSession(data.user, data.tokens);
      setSuccessMsg(t('auth.authSuccess'));

      // Redirect after short visual confirmation based on role
      setTimeout(() => {
        const defaultDest =
          data.user.role === 'DRIVER'
            ? '/driver'
            : isRegistration
            ? '/profile'
            : '/';
        const destination = fromLocation?.pathname || defaultDest;
        navigate(destination, { replace: true });
      }, 500);
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || t('auth.invalidOtpCode');
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setSuccessMsg('');
    setIsResending(true);

    try {
      await authService.requestOtp(phoneNumber);
      setSuccessMsg(t('auth.otpResentSuccess'));
      setOtp('');
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || t('auth.resendFailed');
      setError(msg);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16 space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() =>
            navigate(
              requestedRole === 'DRIVER'
                ? isRegistration
                  ? '/driver/register'
                  : '/driver/login'
                : isRegistration
                ? '/register'
                : '/login'
            )
          }
          className="inline-flex items-center gap-2 text-sm font-bold text-forest-900/80 hover:text-forest-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('auth.changeNumber')}</span>
        </button>

        <Badge variant="sage" size="md" dot>
          {t('auth.codeDispatched')}
        </Badge>
      </div>

      <div className="text-center space-y-3">
        <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-forest-900">
          {t('auth.enterVerificationCode')}
        </h1>
        <p className="text-sm sm:text-base text-warmbrown-500">
          {t('auth.sentTo')} <strong className="font-bold text-forest-900">{maskPhoneNumber(phoneNumber)}</strong>
        </p>
      </div>

      <Card variant="elevated" padding="lg" className="space-y-6">
        {error && (
          <div className="p-4 rounded-xl bg-cherry-600/10 border border-cherry-600/30 text-sm font-semibold text-cherry-700 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-cherry-600" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl bg-olive-600/15 border border-olive-600/30 text-sm font-semibold text-olive-700 flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-olive-600" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-6">
          <div className="space-y-2">
            <OtpInput
              value={otp}
              onChange={(val) => {
                setOtp(val);
                if (error) setError('');
              }}
              error={!!error}
              disabled={isLoading}
              autoFocus
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full justify-center text-base font-bold py-3.5"
            isLoading={isLoading}
            disabled={otp.length !== 6 || isLoading}
          >
            {t('auth.verifyAndProceed')}
          </Button>
        </form>

        {/* Resend Countdown */}
        <div className="pt-3 border-t border-warmbrown-500/15">
          <CountdownTimer onResend={handleResend} isLoading={isResending} />
        </div>
      </Card>

      <div className="flex items-center justify-center gap-2 text-sm text-warmbrown-500 font-medium">
        <ShieldCheck className="w-4 h-4 text-sage-600" />
        <span>{t('auth.safeSessionGuarantee')}</span>
      </div>
    </div>
  );
};

export default OtpVerifyPage;
