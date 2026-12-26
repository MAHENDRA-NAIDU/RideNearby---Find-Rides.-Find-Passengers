import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ShieldCheck, AlertCircle, Mail, Lock, Phone } from 'lucide-react';
import {
  authService,
  isValidIndianMobileNumber,
  normalizeIndianPhoneNumber,
} from '../services/authService';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/auth/GoogleSignInButton';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import Input from '../components/common/Input';
import Badge from '../components/common/Badge';

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession } = useAuth();

  const [authMode, setAuthMode] = useState<'EMAIL' | 'PHONE' | 'FORGOT'>('EMAIL');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotStep, setForgotStep] = useState<'EMAIL' | 'RESET'>('EMAIL');
  const [successMsg, setSuccessMsg] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const destination = (location.state as any)?.from?.pathname || '/';

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    setSuccessMsg('');
    if (!forgotEmail.trim() || !forgotEmail.includes('@')) {
      setServerError('Please enter your registered email address.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await authService.requestForgotPassword(forgotEmail);
      setSuccessMsg(res.message);
      setForgotStep('RESET');
    } catch (err: any) {
      setServerError(err.response?.data?.error || err.message || 'Failed to send reset code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    setSuccessMsg('');
    if (forgotOtp.length !== 6) {
      setServerError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setServerError('New password must be at least 6 characters.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await authService.resetPassword(forgotEmail, forgotOtp, forgotNewPassword);
      setSuccessMsg(res.message);
      setAuthMode('EMAIL');
      setForgotStep('EMAIL');
      setForgotOtp('');
      setForgotNewPassword('');
    } catch (err: any) {
      setServerError(err.response?.data?.error || err.message || 'Failed to reset password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');

    if (!identifier.trim() || !password) {
      setServerError('Please enter your email/username and password.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await authService.loginWithEmail(identifier, password, 'PASSENGER');
      setSession(data.user, data.tokens);
      navigate(destination, { replace: true });
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Sign in failed.';
      setServerError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    setPhoneError('');

    if (!phoneNumber.trim()) {
      setPhoneError(t('auth.phoneRequired'));
      return;
    }

    if (!isValidIndianMobileNumber(phoneNumber)) {
      setPhoneError(t('auth.phoneInvalid'));
      return;
    }

    setIsLoading(true);
    const normalized = normalizeIndianPhoneNumber(phoneNumber);

    try {
      await authService.requestOtp(normalized);
      navigate('/verify-otp', {
        state: {
          phoneNumber: normalized,
          isRegistration: false,
          role: 'PASSENGER',
          from: location.state?.from,
        },
      });
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || t('auth.otpRequestFailed');
      setServerError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-14 space-y-6">
      <div className="text-center space-y-3">
        <Badge variant="sage" size="md">
          Passenger Portal
        </Badge>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-900">
          {t('auth.signInTitle')}
        </h1>
        <p className="text-sm text-warmbrown-500 max-w-sm mx-auto">
          Sign in with Google, Email/Username &amp; Password, or Mobile OTP.
        </p>
      </div>

      <Card variant="elevated" padding="lg" className="space-y-5">
        {serverError && (
          <div className="p-3.5 rounded-xl bg-cherry-600/10 border border-cherry-600/30 text-xs sm:text-sm font-semibold text-cherry-700 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-cherry-600" />
            <span>{serverError}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-olive-600/15 border border-olive-600/30 text-xs sm:text-sm font-semibold text-olive-700">
            {successMsg}
          </div>
        )}

        {/* Google Sign-In */}
        <GoogleSignInButton
          role="PASSENGER"
          onSuccess={() => navigate(destination, { replace: true })}
          onError={(msg) => setServerError(msg)}
        />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-warmbrown-500/20" />
          <span className="shrink mx-3 text-[11px] font-bold uppercase tracking-wider text-warmbrown-500">
            or
          </span>
          <div className="flex-grow border-t border-warmbrown-500/20" />
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-cream-100 border border-warmbrown-500/15 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setAuthMode('EMAIL');
              setServerError('');
            }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              authMode === 'EMAIL' ? 'bg-forest-900 text-cream-100 shadow-xs' : 'text-forest-900/70'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email / Username</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('PHONE');
              setServerError('');
            }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              authMode === 'PHONE' ? 'bg-forest-900 text-cream-100 shadow-xs' : 'text-forest-900/70'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Phone OTP</span>
          </button>
        </div>

        {authMode === 'FORGOT' ? (
          forgotStep === 'EMAIL' ? (
            <form onSubmit={handleForgotRequest} className="space-y-4">
              <Input
                label="Registered Email Address"
                placeholder="you@gmail.com"
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
                autoFocus
              />
              <Button type="submit" variant="primary" size="lg" className="w-full justify-center font-bold py-3" isLoading={isLoading}>
                Send Reset Code
              </Button>
              <button
                type="button"
                onClick={() => { setAuthMode('EMAIL'); setServerError(''); setSuccessMsg(''); }}
                className="w-full text-center text-xs font-bold text-warmbrown-500 hover:text-forest-900"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotReset} className="space-y-4">
              <Input
                label="6-Digit Email Code"
                placeholder="123456"
                value={forgotOtp}
                onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
              />
              <Input
                label="New Password"
                placeholder="Minimum 6 characters"
                type="password"
                value={forgotNewPassword}
                onChange={(e) => setForgotNewPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4" />}
              />
              <Button type="submit" variant="primary" size="lg" className="w-full justify-center font-bold py-3" isLoading={isLoading}>
                Reset Password
              </Button>
              <button
                type="button"
                onClick={() => { setForgotStep('EMAIL'); setServerError(''); }}
                className="w-full text-center text-xs font-bold text-warmbrown-500 hover:text-forest-900"
              >
                Use another email
              </button>
            </form>
          )
        ) : authMode === 'EMAIL' ? (
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <Input
              label="Email or Username"
              placeholder="you@gmail.com or @username"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              autoFocus
            />

            <Input
              label="Password"
              placeholder="Enter your password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => { setAuthMode('FORGOT'); setForgotStep('EMAIL'); setServerError(''); setSuccessMsg(''); }}
                className="text-xs font-bold text-olive-700 hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full justify-center text-base font-bold py-3"
              isLoading={isLoading}
              icon={<ArrowRight className="w-5 h-5" />}
            >
              Sign In
            </Button>
          </form>
        ) : (
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            {import.meta.env.VITE_SMS_ENABLED !== 'true' && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                Live SMS OTP is not enabled yet. For real accounts use <strong>Google</strong> or <strong>Email</strong>; in test mode enter OTP <code>123456</code>.
              </div>
            )}
            <Input
              label={t('auth.phoneNumberLabel')}
              placeholder="98765 43210"
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              error={phoneError}
              leftIcon={<span className="text-sm font-bold text-forest-900/70">+91</span>}
              helperText={t('auth.phoneHelper')}
              autoFocus
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full justify-center text-base font-bold py-3"
              isLoading={isLoading}
              icon={<ArrowRight className="w-5 h-5" />}
            >
              {t('auth.sendOtpButton')}
            </Button>
          </form>
        )}

        <div className="pt-3 text-center text-sm font-medium text-warmbrown-500 border-t border-warmbrown-500/15 space-y-1.5">
          <div>
            <span>{t('auth.dontHaveAccount')} </span>
            <Link
              to="/register"
              state={location.state}
              className="font-bold text-forest-900 hover:text-olive-600 underline underline-offset-2 ml-1"
            >
              {t('auth.registerLink')}
            </Link>
          </div>
          <div className="text-xs">
            <span>Are you a driver? </span>
            <Link to="/driver/login" className="font-bold text-olive-700 hover:underline">
              Driver Sign In
            </Link>
          </div>
        </div>
      </Card>

      <div className="flex items-center justify-center gap-2 text-xs sm:text-sm text-warmbrown-500 font-medium">
        <ShieldCheck className="w-4 h-4 text-sage-600" />
        <span>Secure Passenger Account</span>
      </div>
    </div>
  );
};

export default LoginPage;
