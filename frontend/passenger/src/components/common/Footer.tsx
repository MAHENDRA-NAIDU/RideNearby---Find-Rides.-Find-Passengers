import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Heart } from 'lucide-react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  const { t } = useTranslation();

  return (
    <footer className="bg-forest-950 text-cream-100/90 pt-16 pb-12 border-t border-forest-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-12 border-b border-forest-800/80">
          {/* Brand Info */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-forest-800 flex items-center justify-center p-2">
                <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
                  <circle cx="16" cy="34" r="5" fill="#F6F0E6" />
                  <circle cx="16" cy="34" r="2.5" fill="#2B1D16" />
                  <circle cx="32" cy="34" r="5" fill="#F6F0E6" />
                  <circle cx="32" cy="34" r="2.5" fill="#2B1D16" />
                  <path d="M12 28 L14 18 C14.5 15 16.5 14 20 14 L28 14 C32 14 34.5 16 35.5 19 L37 28 Z" fill="#BA8252" />
                  <circle cx="38" cy="27" r="2" fill="#B7473D" />
                </svg>
              </div>
              <div>
                <span className="font-serif text-3xl font-extrabold tracking-tight text-cream-100">
                  {t('brand.name')}
                </span>
                <p className="text-sm text-sage-400 font-semibold tracking-wide">{t('brand.tagline')}</p>
              </div>
            </div>
            <p className="text-base text-cream-200/80 max-w-md leading-relaxed">
              {t('footer.mission')}
            </p>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-forest-900 border border-forest-800 text-sm text-sage-400 font-medium">
              <ShieldCheck className="w-4 h-4 text-sage-400" />
              <span>Real-world town operations • No algorithmic surge • Zero commission</span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="font-serif text-lg font-semibold text-cream-100">
              {t('footer.quickLinks')}
            </h4>
            <ul className="space-y-2 text-sm text-cream-200/70">
              <li>
                <Link to="/ride" className="hover:text-cream-100 transition-colors">
                  {t('nav.findRide')}
                </Link>
              </li>
              <li>
                <Link to="/map" className="hover:text-cream-100 transition-colors">
                  Live Map
                </Link>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-cream-100 transition-colors">
                  {t('nav.howItWorks')}
                </a>
              </li>
              <li>
                <a href="#benefits" className="hover:text-cream-100 transition-colors">
                  {t('nav.benefits')}
                </a>
              </li>
              <li>
                <a href="#safety" className="hover:text-cream-100 transition-colors">
                  {t('nav.safety')}
                </a>
              </li>
              <li>
                <Link to="/login" className="hover:text-cream-100 transition-colors">
                  Passenger Sign In
                </Link>
              </li>
              <li>
                <Link to="/driver/login" className="hover:text-cream-100 transition-colors">
                  Driver Login
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-cream-200/70 font-medium">
          <p>{t('footer.copyright')}</p>
          <div className="flex items-center gap-1.5">
            <span>Built for local communities with</span>
            <Heart className="w-4 h-4 text-cherry-500 fill-cherry-500 inline" />
            <span>in India</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

