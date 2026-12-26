import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MapPin,
  ShieldCheck,
  Zap,
  Clock,
  Coins,
  Compass,
  CheckCircle2,
  Lock,
  Navigation2,
  Users,
} from 'lucide-react';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import TransitIllustration from '../components/illustration/TransitIllustration';

export const LandingPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="space-y-20 pt-2 pb-10 sm:pt-4 sm:pb-12">
      {/* ─── 1. HERO SECTION ─────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Hero Copy */}
          <div className="lg:col-span-7 space-y-6 text-left">
            <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-forest-900 leading-[1.08]">
              {t('hero.titleLine1')}{' '}
              <span className="italic font-normal text-olive-600 block mt-1">
                {t('hero.titleLine2')}
              </span>
            </h1>

            <p className="text-lg sm:text-xl text-warmbrown-500 max-w-xl leading-relaxed">
              {t('hero.description')}
            </p>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
              <Button
                variant="primary"
                size="lg"
                icon={<MapPin className="w-5 h-5 text-cream-100" />}
                onClick={() => navigate('/ride')}
              >
                {t('hero.ctaPassenger')}
              </Button>

              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  const el = document.getElementById('how-it-works');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                How It Works
              </Button>
            </div>
          </div>

          {/* Hero Visual - Indian Transit Family Illustration */}
          <div className="lg:col-span-5 flex justify-center items-center">
            <div className="relative w-full max-w-md lg:max-w-none flex justify-center">
              <img
                src="/hero-family.png"
                alt="RideNearby - Local town transit community"
                className="w-full max-w-[400px] h-auto object-contain drop-shadow-xl select-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2. TRANSIT CORRIDOR ILLUSTRATION ───────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <TransitIllustration />
      </section>

      {/* ─── 3. HOW IT WORKS ────────────────────────────────────────────────── */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <Badge variant="sage" size="md">
            {t('howItWorks.eyebrow')}
          </Badge>
          <h2 className="font-serif text-3xl sm:text-5xl font-bold text-forest-900">
            {t('howItWorks.title')}
          </h2>
          <p className="text-sm sm:text-base text-warmbrown-500">
            {t('howItWorks.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card variant="default" padding="lg" className="space-y-3.5 relative group hover:border-forest-900/40 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-forest-900/10 flex items-center justify-center text-forest-900">
              <Compass className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-forest-900">
              {t('howItWorks.step1Title')}
            </h3>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('howItWorks.step1Desc')}
            </p>
          </Card>

          <Card variant="default" padding="lg" className="space-y-3.5 relative group hover:border-forest-900/40 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-cherry-600/15 flex items-center justify-center text-cherry-600">
              <MapPin className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-forest-900">
              {t('howItWorks.step2Title')}
            </h3>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('howItWorks.step2Desc')}
            </p>
          </Card>

          <Card variant="default" padding="lg" className="space-y-3.5 relative group hover:border-forest-900/40 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-olive-600/15 flex items-center justify-center text-olive-600">
              <Zap className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-forest-900">
              {t('howItWorks.step3Title')}
            </h3>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('howItWorks.step3Desc')}
            </p>
          </Card>

          <Card variant="default" padding="lg" className="space-y-3.5 relative group hover:border-forest-900/40 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-sage-500/20 flex items-center justify-center text-forest-900">
              <Coins className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-forest-900">
              {t('howItWorks.step4Title')}
            </h3>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('howItWorks.step4Desc')}
            </p>
          </Card>
        </div>
      </section>

      {/* ─── 4. BENEFITS COMPARISON (PASSENGER & DRIVER) ────────────────────── */}
      <section id="benefits" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <Badge variant="forest" size="md">
            {t('benefits.eyebrow')}
          </Badge>
          <h2 className="font-serif text-3xl sm:text-5xl font-bold text-forest-900">
            A Fair Deal for Both Sides
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch benefits-grid">
          {/* Passenger Benefits */}
          <Card variant="elevated" padding="lg" className="space-y-6 border-t-4 border-t-forest-900 flex flex-col h-full">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-forest-900/10 flex items-center justify-center text-forest-900">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl font-bold text-forest-900">
                {t('benefits.passengerTitle')}
              </h3>
            </div>

            <div className="space-y-5 flex-1">
              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-forest-900 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-bold text-forest-900">
                    {t('benefits.p1Title')}
                  </h4>
                  <p className="text-sm sm:text-base text-warmbrown-500 mt-1 leading-relaxed">
                    {t('benefits.p1Desc')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-forest-900 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-bold text-forest-900">
                    {t('benefits.p2Title')}
                  </h4>
                  <p className="text-sm sm:text-base text-warmbrown-500 mt-1 leading-relaxed">
                    {t('benefits.p2Desc')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-forest-900 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-bold text-forest-900">
                    {t('benefits.p3Title')}
                  </h4>
                  <p className="text-sm sm:text-base text-warmbrown-500 mt-1 leading-relaxed">
                    {t('benefits.p3Desc')}
                  </p>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="lg"
              className="w-full text-base font-bold mt-auto"
              onClick={() => navigate('/map')}
            >
              Open Passenger Map
            </Button>
          </Card>

          {/* Driver Benefits */}
          <Card
            id="driver-section"
            variant="forest"
            padding="lg"
            className="space-y-6 border-t-4 border-t-olive-600 flex flex-col h-full"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-cream-100/10 flex items-center justify-center text-cream-100">
                <Navigation2 className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl font-bold text-cream-100">
                {t('benefits.driverTitle')}
              </h3>
            </div>

            <div className="space-y-5 flex-1">
              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-sage-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-bold text-cream-100">
                    {t('benefits.d1Title')}
                  </h4>
                  <p className="text-sm sm:text-base text-cream-200/80 mt-1 leading-relaxed">
                    {t('benefits.d1Desc')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-sage-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-bold text-cream-100">
                    {t('benefits.d2Title')}
                  </h4>
                  <p className="text-sm sm:text-base text-cream-200/80 mt-1 leading-relaxed">
                    {t('benefits.d2Desc')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-sage-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-bold text-cream-100">
                    {t('benefits.d3Title')}
                  </h4>
                  <p className="text-sm sm:text-base text-cream-200/80 mt-1 leading-relaxed">
                    {t('benefits.d3Desc')}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-forest-800 border border-forest-800 text-sm text-cream-200/90 leading-relaxed mt-auto space-y-3">
              <div>
                <span className="font-bold text-cream-100 block mb-1 text-base">
                  Direct Community Transit:
                </span>
                Connect directly with nearby auto, cab, and bike drivers with live route visibility and 0% platform commission.
              </div>
              <Button
                variant="olive"
                size="md"
                className="w-full text-xs font-bold"
                onClick={() => navigate('/ride')}
              >
                Find a Ride Now
              </Button>
            </div>
          </Card>
        </div>
      </section>

      {/* ─── 5. SAFETY & TRUST INFORMATION ─────────────────────────────────── */}
      <section id="safety" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <Badge variant="sage" size="md">
            {t('safety.eyebrow')}
          </Badge>
          <h2 className="font-serif text-3xl sm:text-5xl font-bold text-forest-900">
            {t('safety.title')}
          </h2>
          <p className="text-base sm:text-lg text-warmbrown-500">
            {t('safety.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card variant="default" padding="md" className="space-y-3">
            <ShieldCheck className="w-7 h-7 text-forest-900" />
            <h4 className="font-serif text-lg sm:text-xl font-bold text-forest-900">
              {t('safety.card1Title')}
            </h4>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('safety.card1Desc')}
            </p>
          </Card>

          <Card variant="default" padding="md" className="space-y-3">
            <Clock className="w-7 h-7 text-cherry-600" />
            <h4 className="font-serif text-lg sm:text-xl font-bold text-forest-900">
              {t('safety.card2Title')}
            </h4>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('safety.card2Desc')}
            </p>
          </Card>

          <Card variant="default" padding="md" className="space-y-3">
            <Lock className="w-7 h-7 text-olive-600" />
            <h4 className="font-serif text-lg sm:text-xl font-bold text-forest-900">
              {t('safety.card3Title')}
            </h4>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('safety.card3Desc')}
            </p>
          </Card>

          <Card variant="default" padding="md" className="space-y-3">
            <Navigation2 className="w-7 h-7 text-sage-600" />
            <h4 className="font-serif text-lg sm:text-xl font-bold text-forest-900">
              {t('safety.card4Title')}
            </h4>
            <p className="text-sm sm:text-base text-warmbrown-500 leading-relaxed">
              {t('safety.card4Desc')}
            </p>
          </Card>
        </div>
      </section>

      {/* ─── 6. CALL TO ACTION BANNER ───────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-forest-900 text-cream-100 p-8 sm:p-14 text-center space-y-7 shadow-elevated relative overflow-hidden">
          <div className="max-w-2xl mx-auto space-y-3">
            <span className="text-sm uppercase tracking-widest font-bold text-sage-400 block">
              Ready to find a ride?
            </span>
            <h3 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-cream-100">
              Experience Fair Town Transit Today.
            </h3>
            <p className="text-base sm:text-lg text-cream-200/80 max-w-lg mx-auto leading-relaxed">
              Open RideNearby to discover active vehicles along your route in your town.
            </p>
          </div>

          <div className="pt-2 flex justify-center items-center w-full">
            <button
              onClick={() => navigate('/ride')}
              className="px-8 py-3.5 rounded-xl bg-[#A0522D] hover:bg-[#8B4513] text-cream-100 font-bold text-base sm:text-lg transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Request a Ride</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default LandingPage;

