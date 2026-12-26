import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { User, ArrowRight, ShieldCheck, AlertCircle, Mail, Lock, AtSign, Phone, Camera, ArrowLeft } from 'lucide-react';
import {
  authService,
  isValidIndianMobileNumber,
  normalizeIndianPhoneNumber,
} from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { compressImageFile } from '../utils/imageUpload';
import GoogleSignInButton from '../components/auth/GoogleSignInButton';
import OtpInput from '../components/common/OtpInput';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import Input from '../components/common/Input';
import Badge from '../components/common/Badge';

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession, updateUser } = useAuth();

  const [authMode, setAuthMode] = useState<'EMAIL' | 'PHONE'>('EMAIL');
  const [emailStep, setEmailStep] = useState<'FORM' | 'OTP'>('FORM');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setServerError('');
    try {
      const compressed = await compressImageFile(file);
      setAvatarPreview(compressed);
    } catch (err: any) {
      setServerError(err.message || 'Could not process image.');
    }
  };

  const handleEmailRegisterRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');

    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    if (name.trim().length < 2) {
      setServerError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[a-z0-9_.]{3,30}$/.test(cleanUsername)) {
      setServerError('Username must be 3-30 chars (lowercase letters, numbers, _ or .).');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setServerError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setServerError('Password must be at least 6 characters.');
      return;
    }

    setIsLoading(true);
    try {
      await authService.requestEmailRegisterOtp({
        name: name.trim(),
        username: cleanUsername,
        email: email.trim().toLowerCase(),
        password,
        role: 'PASSENGER',
      });
      setUsername(cleanUsername);
      setEmailStep('OTP');
    } catch (err: any) {
      setServerError(err.response?.data?.error || err.message || 'Failed to send verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    if (emailOtp.length !== 6) {
      setServerError('Please enter the 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await authService.verifyEmailRegister({
        name: name.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
        otp: emailOtp,
        role: 'PASSENGER',
      });
      setSession(data.user, data.tokens);

      if (avatarPreview) {
        try {
          const updated = await authService.uploadProfilePhoto(avatarPreview);
          updateUser(updated);
        } catch {
          // Non-fatal if avatar upload fails
        }
      }

      navigate('/', { replace: true });
    } catch (err: any) {
      setServerError(err.response?.data?.error || err.message || 'Verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');

    if (name.trim().length < 2) {
      setServerError(t('auth.nameMinError'));
      return;
    }
    if (!phoneNumber.trim() || !isValidIndianMobileNumber(phoneNumber)) {
      setServerError(t('auth.phoneInvalid'));
      return;
    }

    setIsLoading(true);
    const normalized = normalizeIndianPhoneNumber(phoneNumber);
    try {
      await authService.requestOtp(normalized);
      navigate('/verify-otp', {
        state: {
          phoneNumber: normalized,
          name: name.trim(),
          isRegistration: true,
          role: 'PASSENGER',
          from: location.state?.from,
        },
      });
    } catch (err: any) {
      setServerError(err.response?.data?.error || err.message || t('auth.otpRequestFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-14 space-y-6">
      <div className="text-center space-y-3">
        <Badge variant="sage" size="md">
          New Passenger
        </Badge>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-900">
          {emailStep === 'OTP' ? 'Verify Your Email' : t('auth.createAccount')}
        </h1>
        <p className="text-sm text-warmbrown-500 max-w-sm mx-auto">
          {emailStep === 'OTP'
            ? `Enter the 6-digit code sent via Brevo to ${email}`
            : 'Sign up with Google, Email + Username + Password, or Mobile OTP.'}
        </p>
      </div>

      <Card variant="elevated" padding="lg" className="space-y-5">
        {serverError && (
          <div className="p-3.5 rounded-xl bg-cherry-600/10 border border-cherry-600/30 text-xs sm:text-sm font-semibold text-cherry-700 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-cherry-600" />
            <span>{serverError}</span>
          </div>
        )}

        {emailStep === 'OTP' ? (
          <form onSubmit={handleEmailOtpVerify} className="space-y-5">
            <button
              type="button"
              onClick={() => {
                setEmailStep('FORM');
                setEmailOtp('');
                setServerError('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-forest-900/75 hover:text-forest-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Edit registration details</span>
            </button>

            <OtpInput value={emailOtp} onChange={setEmailOtp} disabled={isLoading} autoFocus />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full justify-center text-base font-bold py-3"
              isLoading={isLoading}
              disabled={emailOtp.length !== 6 || isLoading}
            >
              Verify &amp; Create Account
            </Button>
          </form>
        ) : (
          <>
            <GoogleSignInButton
              role="PASSENGER"
              onSuccess={() => navigate('/', { replace: true })}
              onError={(msg) => setServerError(msg)}
            />

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-warmbrown-500/20" />
              <span className="shrink mx-3 text-[11px] font-bold uppercase tracking-wider text-warmbrown-500">
                or
              </span>
              <div className="flex-grow border-t border-warmbrown-500/20" />
            </div>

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
                <span>Email &amp; Password</span>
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

            {authMode === 'EMAIL' ? (
              <form onSubmit={handleEmailRegisterRequest} className="space-y-4">
                {/* Optional Profile Photo Picker */}
                <div className="flex items-center gap-3.5">
                  <label className="relative cursor-pointer group shrink-0">
                    {avatarPreview ? (
                      <img
                        src={avatarPreview}
                        alt="Profile preview"
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-forest-900/20"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-cream-200 border border-warmbrown-500/30 flex items-center justify-center text-forest-900/70 group-hover:bg-cream-300 transition-colors">
                        <Camera className="w-5 h-5" />
                      </div>
                    )}
                    <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
                  </label>
                  <div className="text-xs text-warmbrown-500">
                    <span className="font-bold text-forest-900 block">Profile Photo (Optional)</span>
                    <span>Tap to upload a photo (can change anytime in Profile)</span>
                  </div>
                </div>

                <Input
                  label="Full Name"
                  placeholder="e.g. Priya Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  leftIcon={<User className="w-4 h-4" />}
                  autoFocus
                />

                <Input
                  label="Username"
                  placeholder="e.g. priya_sharma"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  leftIcon={<AtSign className="w-4 h-4" />}
                />

                <Input
                  label="Email Address"
                  placeholder="you@gmail.com"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftIcon={<Mail className="w-4 h-4" />}
                />

                <Input
                  label="Password"
                  placeholder="Minimum 6 characters"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leftIcon={<Lock className="w-4 h-4" />}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full justify-center text-base font-bold py-3"
                  isLoading={isLoading}
                  icon={<ArrowRight className="w-5 h-5" />}
                >
                  Send Email Verification Code
                </Button>
              </form>
            ) : (
              <form onSubmit={handlePhoneSubmit} className="space-y-4">
                <Input
                  label={t('auth.fullNameLabel')}
                  placeholder="e.g. Priya Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  leftIcon={<User className="w-4 h-4" />}
                  autoFocus
                />

                <Input
                  label={t('auth.phoneNumberLabel')}
                  placeholder="98765 43210"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  leftIcon={<span className="text-sm font-bold text-forest-900/70">+91</span>}
                  helperText={t('auth.phoneHelper')}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full justify-center text-base font-bold py-3"
                  isLoading={isLoading}
                  icon={<ArrowRight className="w-5 h-5" />}
                >
                  {t('auth.continueWithOtp')}
                </Button>
              </form>
            )}
          </>
        )}

        <div className="pt-3 text-center text-sm font-medium text-warmbrown-500 border-t border-warmbrown-500/15 space-y-1.5">
          <div>
            <span>{t('auth.alreadyRegistered')} </span>
            <Link to="/login" className="font-bold text-forest-900 hover:text-olive-600 underline underline-offset-2 ml-1">
              {t('auth.signInLink')}
            </Link>
          </div>
          <div className="text-xs">
            <span>Want to drive? </span>
            <Link to="/driver/register" className="font-bold text-olive-700 hover:underline">
              Register as Driver
            </Link>
          </div>
        </div>
      </Card>

      <div className="flex items-center justify-center gap-2 text-xs sm:text-sm text-warmbrown-500 font-medium">
        <ShieldCheck className="w-4 h-4 text-sage-600" />
        <span>Zero commission • Direct local rides</span>
      </div>
    </div>
  );
};

export default RegisterPage;
