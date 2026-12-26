import React, { useEffect, useRef, useState } from 'react';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';

interface GoogleSignInButtonProps {
  role: 'PASSENGER' | 'DRIVER';
  onSuccess: () => void;
  onError: (msg: string) => void;
}

declare global {
  interface Window {
    google?: any;
  }
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  role,
  onSuccess,
  onError,
}) => {
  const { setSession } = useAuth();
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  useEffect(() => {
    if (!clientId || !buttonContainerRef.current) return;

    const initializeGoogle = () => {
      if (!window.google?.accounts?.id || !buttonContainerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response: { credential?: string }) => {
          if (!response.credential) {
            onError('Google sign-in did not return a credential.');
            return;
          }
          setIsLoading(true);
          try {
            const data = await authService.loginWithGoogle(response.credential, role);
            setSession(data.user, data.tokens);
            onSuccess();
          } catch (err: any) {
            const msg = err?.response?.data?.error || err?.message || 'Google sign-in failed.';
            onError(msg);
          } finally {
            setIsLoading(false);
          }
        },
      });
      buttonContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonContainerRef.current, {
        theme: 'outline',
        size: 'large',
        width: '100%',
        text: 'continue_with',
        shape: 'pill',
      });
    };

    if (window.google?.accounts?.id) {
      initializeGoogle();
      return;
    }

    const existingScript = document.getElementById('google-gsi-script') as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', initializeGoogle);
      return () => existingScript.removeEventListener('load', initializeGoogle);
    }

    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initializeGoogle;
    document.body.appendChild(script);
  }, [clientId, role, setSession, onSuccess, onError]);

  if (!clientId) {
    return (
      <button
        type="button"
        onClick={() =>
          onError(
            'Google Sign-In requires VITE_GOOGLE_CLIENT_ID in frontend/passenger/.env and GOOGLE_CLIENT_ID in backend/.env.'
          )
        }
        className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-warmbrown-500/30 bg-white hover:bg-cream-100 text-sm font-bold text-forest-900 transition-colors shadow-xs"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
        </svg>
        <span>Continue with Google</span>
      </button>
    );
  }

  return (
    <div className="w-full">
      {isLoading && (
        <div className="text-center text-xs font-semibold text-warmbrown-500 mb-2">
          Signing in with Google...
        </div>
      )}
      <div ref={buttonContainerRef} className="w-full flex justify-center min-h-[42px]" />
    </div>
  );
};

export default GoogleSignInButton;
