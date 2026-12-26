import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Button from './Button';
import Badge from './Badge';

export const Navbar: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);

  const languages = [
    { code: 'en', label: 'English', native: 'English' },
    { code: 'te', label: 'Telugu', native: 'తెలుగు' },
    { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  ];

  const currentLang = languages.find((l) => l.code === i18n.language) || languages[0];

  const handleLanguageChange = (code: string) => {
    i18n.changeLanguage(code);
    setLangDropdownOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  /**
   * Scroll to a section by ID.
   * If we're not on the home page, navigate home first, then scroll after render.
   */
  const handleSectionLink = (sectionId: string, closeMobile = false) => {
    if (closeMobile) setMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 300);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const navLinkClass =
    'text-sm font-semibold text-forest-900/80 hover:text-forest-900 px-3 py-1.5 rounded-lg hover:bg-cream-200/50 transition-colors cursor-pointer select-none';

  return (
    <header className="sticky top-0 z-50 bg-cream-100/95 backdrop-blur-md border-b border-warmbrown-500/15 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          {/* Logo & Brand Identity (Text Only) */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="flex flex-col">
              <span className="font-serif text-2xl sm:text-3xl font-extrabold tracking-tight text-forest-900 leading-none">
                {t('brand.name')}
              </span>
              <span className="text-[11px] sm:text-xs text-warmbrown-500 font-semibold tracking-wide mt-1">
                {t('brand.tagline')}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links — Pure Text, No Icons */}
          <nav className="hidden lg:flex items-center gap-2 xl:gap-4">
            {(!isAuthenticated || user?.role !== 'DRIVER') && (
              <>
                <Link
                  to="/ride"
                  className={navLinkClass}
                >
                  {t('nav.findRide')}
                </Link>
                <Link
                  to="/map"
                  className={navLinkClass}
                >
                  Live Map
                </Link>
              </>
            )}
            {isAuthenticated && user?.role === 'DRIVER' && (
              <Link
                to="/driver"
                className={navLinkClass}
              >
                Driver Console
              </Link>
            )}
            <button
              onClick={() => handleSectionLink('how-it-works')}
              className={navLinkClass}
            >
              {t('nav.howItWorks')}
            </button>
            <button
              onClick={() => handleSectionLink('benefits')}
              className={navLinkClass}
            >
              {t('nav.benefits')}
            </button>
            <button
              onClick={() => handleSectionLink('safety')}
              className={navLinkClass}
            >
              {t('nav.safety')}
            </button>
          </nav>

          {/* Desktop Actions: Language & Auth (Clean Text Only) */}
          <div className="hidden lg:flex items-center gap-3">
            {/* Multi-language Selector */}
            <div className="relative">
              <button
                onClick={() => setLangDropdownOpen(!langDropdownOpen)}
                className="flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold text-forest-900 hover:bg-cream-200/60 border border-warmbrown-500/25 transition-colors"
                aria-label="Select Language"
              >
                <span>{currentLang.native}</span>
              </button>

              {langDropdownOpen && (
                <div className="absolute right-0 mt-2 w-36 bg-white rounded-xl shadow-elevated border border-warmbrown-500/15 py-1 z-50">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => handleLanguageChange(lang.code)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${
                        i18n.language === lang.code
                          ? 'bg-forest-900/5 font-bold text-forest-900'
                          : 'text-forest-900/80 hover:bg-cream-100 font-medium'
                      }`}
                    >
                      <span>{lang.native}</span>
                      <span className="text-[10px] uppercase font-semibold text-warmbrown-500">{lang.code}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Auth Buttons — Pure Text / Profile Link */}
            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 px-2.5 py-1.5 bg-cream-200 hover:bg-cream-300/70 rounded-xl text-xs font-bold text-forest-900 border border-warmbrown-500/20 transition-colors"
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-6 h-6 rounded-full object-cover border border-forest-900/20"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-forest-900 text-cream-100 flex items-center justify-center text-[11px] font-bold">
                      {(user?.name || 'U').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[120px] truncate">
                    {user?.username ? `@${user.username}` : user?.name || user?.phoneNumber}
                  </span>
                  {user?.role === 'ADMIN' && (
                    <Badge variant="cherry" size="sm">Admin</Badge>
                  )}
                </Link>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  {t('nav.logout')}
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs sm:text-sm font-semibold px-3.5 py-2"
                  onClick={() => navigate('/driver/login')}
                >
                  Driver Login
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="text-xs sm:text-sm font-semibold px-4 py-2"
                  onClick={() => navigate('/login')}
                >
                  {t('nav.signIn')}
                </Button>
              </div>
            )}
          </div>

          {/* Mobile menu toggle */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              onClick={() => handleLanguageChange(i18n.language === 'en' ? 'te' : i18n.language === 'te' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 rounded-lg bg-cream-200 text-forest-900 text-xs font-semibold uppercase tracking-wider"
              title="Toggle Language"
            >
              {currentLang.code}
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-forest-900 hover:bg-cream-200 transition-colors"
              aria-label="Open menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer — Pure Text, No Icons */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-warmbrown-500/15 bg-cream-100 px-4 pt-3 pb-6 space-y-1">
          {(!isAuthenticated || user?.role !== 'DRIVER') && (
            <>
              <Link
                to="/ride"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 px-2 text-sm font-semibold text-forest-900 rounded-lg hover:bg-cream-200/50"
              >
                {t('nav.findRide')}
              </Link>
              <Link
                to="/map"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 px-2 text-sm font-medium text-forest-900/80 rounded-lg hover:bg-cream-200/50"
              >
                Live Map
              </Link>
            </>
          )}
          {isAuthenticated && user?.role === 'DRIVER' && (
            <Link
              to="/driver"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 px-2 text-sm font-semibold text-forest-900 rounded-lg hover:bg-cream-200/50"
            >
              Driver Console
            </Link>
          )}
          <button
            onClick={() => handleSectionLink('how-it-works', true)}
            className="w-full text-left block py-2.5 px-2 text-sm font-medium text-forest-900/80 rounded-lg hover:bg-cream-200/50"
          >
            {t('nav.howItWorks')}
          </button>
          <button
            onClick={() => handleSectionLink('benefits', true)}
            className="w-full text-left block py-2.5 px-2 text-sm font-medium text-forest-900/80 rounded-lg hover:bg-cream-200/50"
          >
            {t('nav.benefits')}
          </button>
          <button
            onClick={() => handleSectionLink('safety', true)}
            className="w-full text-left block py-2.5 px-2 text-sm font-medium text-forest-900/80 rounded-lg hover:bg-cream-200/50"
          >
            {t('nav.safety')}
          </button>

          <div className="pt-3 border-t border-warmbrown-500/15 flex flex-col gap-2">
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs text-forest-900 font-bold px-2 py-1.5 rounded-lg hover:bg-cream-200/50"
                >
                  <span>Profile &amp; Settings ({user?.username ? `@${user.username}` : user?.name})</span>
                </Link>
                <Button variant="outline" size="sm" onClick={handleLogout} className="w-full">
                  {t('nav.logout')}
                </Button>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/login');
                  }}
                  className="w-full text-sm font-semibold"
                >
                  {t('nav.signIn')}
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/driver/login');
                  }}
                  className="w-full text-sm font-semibold"
                >
                  Driver Login
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
