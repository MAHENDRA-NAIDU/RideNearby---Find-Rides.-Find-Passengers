import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Phone, KeyRound, AlertCircle, Mail, Lock, UserPlus } from 'lucide-react';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import Button from '../components/common/Button';
import Input from '../components/common/Input';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginWithOtp, loginWithEmail, registerAdmin, isAuthenticated } = useAuth();

  const [authMode, setAuthMode] = useState<'EMAIL' | 'REGISTER' | 'PHONE'>('EMAIL');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regInviteCode, setRegInviteCode] = useState('');
  const [regOtp, setRegOtp] = useState('');
  const [regStep, setRegStep] = useState<'FORM' | 'OTP'>('FORM');
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // If already authenticated as admin, redirect to overview or intended destination
  const from = (location.state as any)?.from?.pathname || '/';
  React.useEffect(() => {
    if (isAuthenticated) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, from]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim() || !password) {
      setErrorMsg('Please enter your admin email/username and password');
      return;
    }

    setIsLoading(true);
    try {
      await loginWithEmail(identifier.trim(), password);
      navigate(from, { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Authentication failed';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestAdminRegisterOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await authService.requestAdminRegisterOtp({
        name: regName.trim(),
        username: regUsername.trim().toLowerCase(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        inviteCode: regInviteCode.trim(),
      });
      setRegStep('OTP');
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to send verification code';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyAdminRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (regOtp.trim().length < 6) {
      setErrorMsg('Please enter the full 6-digit email verification code');
      return;
    }

    setIsLoading(true);
    try {
      await registerAdmin({
        name: regName.trim(),
        username: regUsername.trim().toLowerCase(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        inviteCode: regInviteCode.trim(),
        otp: regOtp.trim(),
      });
      navigate(from, { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Admin registration failed';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Basic Indian phone validation
    const cleanPhone = phone.trim();
    if (!/^\+91[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number (+91)');
      return;
    }

    setIsLoading(true);
    try {
      await authService.requestOtp(cleanPhone);
      setStep('OTP');
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to request OTP';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (otp.length < 6) {
      setErrorMsg('Please enter the full 6-digit OTP code');
      return;
    }

    setIsLoading(true);
    try {
      await loginWithOtp(phone.trim(), otp.trim());
      navigate(from, { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Authentication failed';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-cream-50 selection:bg-forest-900 selection:text-cream-50">
      <div className="w-full max-w-md bg-white rounded-3xl border border-warmbrown-500/20 shadow-xl p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-forest-900 text-cream-50 mx-auto flex items-center justify-center shadow-md">
            <ShieldCheck className="w-6 h-6 text-sage-400" />
          </div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight">
            Admin Portal
          </h1>
          <p className="text-xs text-warmbrown-500 font-medium">
            RideNearby Town Transit Administration & Control
          </p>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-forest-900 flex items-start gap-2.5 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="flex-1 text-[11px] text-warmbrown-500 leading-relaxed font-medium">
              {errorMsg}
            </p>
          </div>
        )}

        {/* Auth Mode Switcher */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-cream-100 border border-warmbrown-500/15">
          <button
            type="button"
            onClick={() => {
              setAuthMode('EMAIL');
              setErrorMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
              authMode === 'EMAIL'
                ? 'bg-forest-900 text-cream-50 shadow-sm'
                : 'text-warmbrown-500 hover:text-forest-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('REGISTER');
              setErrorMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
              authMode === 'REGISTER'
                ? 'bg-forest-900 text-cream-50 shadow-sm'
                : 'text-warmbrown-500 hover:text-forest-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('PHONE');
              setErrorMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
              authMode === 'PHONE'
                ? 'bg-forest-900 text-cream-50 shadow-sm'
                : 'text-warmbrown-500 hover:text-forest-900'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>OTP</span>
          </button>
        </div>

        {authMode === 'EMAIL' ? (
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <Input
              label="Admin Email or Username"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin@ridenearby.app"
              disabled={isLoading}
              required
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              helperText="Requires account with ADMIN privileges"
              disabled={isLoading}
              required
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              isLoading={isLoading}
              icon={<Lock className="w-4 h-4" />}
            >
              Sign In to Admin Portal
            </Button>
          </form>
        ) : authMode === 'REGISTER' ? (
          regStep === 'FORM' ? (
            <form onSubmit={handleRequestAdminRegisterOtp} className="space-y-3.5">
              <Input
                label="Full Name"
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Admin Name"
                disabled={isLoading}
                required
              />
              <Input
                label="Username"
                type="text"
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                placeholder="admin_username"
                disabled={isLoading}
                required
              />
              <Input
                label="Admin Email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@gmail.com"
                disabled={isLoading}
                required
              />
              <Input
                label="Password"
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Min 6 characters"
                disabled={isLoading}
                required
              />
              <Input
                label="Admin Invite Key"
                type="password"
                value={regInviteCode}
                onChange={(e) => setRegInviteCode(e.target.value)}
                placeholder="ADMIN_INVITE_SECRET from backend/.env"
                helperText="Prevents unauthorized public admin signups"
                disabled={isLoading}
                required
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                isLoading={isLoading}
                icon={<UserPlus className="w-4 h-4" />}
              >
                Send Email Verification Code
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyAdminRegister} className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs text-warmbrown-500 block">
                  Verification code sent to <strong className="text-forest-900">{regEmail}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRegStep('FORM');
                    setRegOtp('');
                    setErrorMsg(null);
                  }}
                  className="text-xs text-olive-600 hover:text-forest-900 font-semibold"
                >
                  Edit details
                </button>
              </div>
              <Input
                label="6-Digit Email Code"
                type="text"
                maxLength={6}
                value={regOtp}
                onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                disabled={isLoading}
                autoFocus
                required
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                isLoading={isLoading}
                icon={<KeyRound className="w-4 h-4" />}
              >
                Verify & Create Admin Account
              </Button>
            </form>
          )
        ) : step === 'PHONE' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <Input
              label="Admin Mobile Number"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              helperText="Requires account with ADMIN privileges"
              disabled={isLoading}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              isLoading={isLoading}
              icon={<Phone className="w-4 h-4" />}
            >
              Send Verification Code
            </Button>
          </form>
        ) : (
          /* Step 2: OTP Verification */
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="space-y-1">
              <span className="text-xs text-warmbrown-500 block">
                Code sent to <strong className="text-forest-900 font-mono">{phone}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setStep('PHONE');
                  setOtp('');
                  setErrorMsg(null);
                }}
                className="text-xs text-olive-600 hover:text-forest-900 font-semibold"
              >
                Change number
              </button>
            </div>

            <Input
              label="6-Digit Verification Code"
              type="text"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              disabled={isLoading}
              autoFocus
              required
            />

            <div className="space-y-2 pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                isLoading={isLoading}
                icon={<KeyRound className="w-4 h-4" />}
              >
                Verify & Enter Dashboard
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => setStep('PHONE')}
                disabled={isLoading}
              >
                Back
              </Button>
            </div>
          </form>
        )}

        <div className="pt-4 border-t border-warmbrown-500/10 text-center">
          <p className="text-[11px] text-warmbrown-500/80">
            Protected system • Unauthorized access is prohibited and logged.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
