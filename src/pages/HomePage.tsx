import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MoveRight,
  Quote,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { clinicConfig, type DentalService, type GalleryAspectVariant, type PatientReview, type ServiceIconName } from '@shared/clinicConfig';
import { ClinicHeader } from '@/components/ClinicHeader';
import { ClinicFooter } from '@/components/ClinicFooter';
import { ServiceIcon } from '@/components/ServiceIcon';
import { apiRequest } from '@/lib/api';
import type { ManagedReviewItem, ManagedServiceItem } from '@/types/clinic';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

function getGalleryCardClasses(variant: GalleryAspectVariant = 'landscape'): {
  cardWidth: string;
  aspect: string;
} {
  switch (variant) {
    case 'portrait':
      return {
        cardWidth: 'w-[54vw] sm:w-[260px] lg:w-[280px]',
        aspect: 'aspect-[3/4]',
      };
    case 'square':
      return {
        cardWidth: 'w-[64vw] sm:w-[310px] lg:w-[335px]',
        aspect: 'aspect-square',
      };
    case 'landscape':
    default:
      return {
        cardWidth: 'w-[74vw] sm:w-[400px] lg:w-[465px]',
        aspect: 'aspect-[16/10]',
      };
  }
}

export function HomePage() {
  const {
    openingHero,
    hero,
    dentist,
    servicesSection,
    gallerySection,
    reviewsSection,
  } = clinicConfig;

  const pageRootRef = useRef<HTMLDivElement | null>(null);
  const openingHeroRef = useRef<HTMLElement | null>(null);
  const heroScrollFrameRef = useRef<HTMLDivElement | null>(null);
  const heroTextOverlayRef = useRef<HTMLDivElement | null>(null);
  const heroCueFadeRef = useRef<HTMLDivElement | null>(null);

  const gallerySectionRef = useRef<HTMLElement | null>(null);
  const galleryViewportRef = useRef<HTMLDivElement | null>(null);
  const galleryTrackRef = useRef<HTMLDivElement | null>(null);

  const [darkContext, setDarkContext] = useState<'none' | 'hero' | 'section'>('hero');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [showAllServices, setShowAllServices] = useState(false);
  const [servicesList, setServicesList] = useState<DentalService[]>(servicesSection.items);
  const [reviewsList, setReviewsList] = useState<PatientReview[]>(reviewsSection.items);

  useEffect(() => {
    let active = true;
    apiRequest<{ services: ManagedServiceItem[] }>('/api/services')
      .then((res) => {
        if (active && Array.isArray(res.services) && res.services.length > 0) {
          setServicesList(
            res.services.map((s) => ({
              id: s.id,
              name: s.name,
              durationMinutes: s.durationMinutes,
              summary: s.summary,
              icon: (s.icon || 'shield') as ServiceIconName,
            }))
          );
        }
      })
      .catch(() => {});

    apiRequest<{ reviews: ManagedReviewItem[] }>('/api/reviews')
      .then((res) => {
        if (active && Array.isArray(res.reviews) && res.reviews.length > 0) {
          setReviewsList(
            res.reviews.map((r) => ({
              id: r.id,
              patientName: r.patientName,
              treatment: r.treatment,
              quote: r.quote,
              rating: r.rating,
              visitLabel: r.visitLabel,
            }))
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Auto-adapt sticky header contrast across light and dark sections (rAF-throttled)
  useEffect(() => {
    const darkSections = Array.from(
      document.querySelectorAll<HTMLElement>('[data-dark-section]')
    );
    let rafId = 0;

    function measureNavbarContrast() {
      rafId = 0;
      let matched: 'none' | 'hero' | 'section' = 'none';

      for (const section of darkSections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= 32 && rect.bottom > 32) {
          matched = section.dataset.darkSection === 'hero' ? 'hero' : 'section';
          break;
        }
      }

      setDarkContext((prev) => (prev === matched ? prev : matched));
    }

    function scheduleMeasure() {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measureNavbarContrast);
    }

    measureNavbarContrast();
    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  // GSAP ScrollTrigger animations (GPU-only transforms + opacity, works on desktop & mobile)
  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(motionQuery.matches);

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add(
        {
          isDesktop: '(min-width: 768px)',
          isMobile: '(max-width: 767px)',
          reduceMotion: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const { isDesktop, reduceMotion } = context.conditions as {
            isDesktop: boolean;
            isMobile: boolean;
            reduceMotion: boolean;
          };

          if (reduceMotion) return;

          // 1. Scroll-Driven Cinematic Opening Hero
          // Pure compositor transforms (scale + y + borderRadius) and opacity, 1:1 scrub
          if (openingHeroRef.current && heroScrollFrameRef.current) {
            gsap.fromTo(
              heroScrollFrameRef.current,
              {
                scale: 1,
                yPercent: 0,
                borderRadius: '0px',
              },
              {
                scale: isDesktop ? 0.91 : 0.94,
                yPercent: isDesktop ? -3 : -2,
                borderRadius: isDesktop ? '28px' : '20px',
                ease: 'none',
                force3D: true,
                scrollTrigger: {
                  trigger: openingHeroRef.current,
                  start: 'top top',
                  end: 'bottom top',
                  scrub: true,
                  invalidateOnRefresh: true,
                },
              }
            );

            const fadeTargets = [
              heroTextOverlayRef.current,
              heroCueFadeRef.current,
            ].filter(Boolean);

            if (fadeTargets.length > 0) {
              gsap.fromTo(
                fadeTargets,
                { opacity: 1, y: 0 },
                {
                  opacity: 0,
                  y: -20,
                  ease: 'none',
                  force3D: true,
                  scrollTrigger: {
                    trigger: openingHeroRef.current,
                    start: 'top top',
                    end: '50% top',
                    scrub: true,
                    invalidateOnRefresh: true,
                  },
                }
              );
            }
          }

          // 2. Interactive Editorial Horizontal Gallery (#clinic)
          // Works across desktop, tablet, and phone viewports via vertical scroll pin + scrub
          const gallerySectionEl = gallerySectionRef.current;
          const galleryViewportEl = galleryViewportRef.current;
          const galleryTrackEl = galleryTrackRef.current;

          if (gallerySectionEl && galleryViewportEl && galleryTrackEl) {
            const getScrollDistance = () =>
              Math.max(0, galleryTrackEl.scrollWidth - galleryViewportEl.clientWidth);

            const horizontalTween = gsap.to(galleryTrackEl, {
              x: () => -getScrollDistance(),
              ease: 'none',
              force3D: true,
              scrollTrigger: {
                trigger: gallerySectionEl,
                start: 'top top',
                end: () => `+=${Math.max(getScrollDistance(), 320)}`,
                pin: true,
                scrub: 0.18,
                anticipatePin: 1,
                invalidateOnRefresh: true,
              },
            });

            // Lightweight GPU opacity reveal only (no expensive per-frame clip-path)
            const cards =
              galleryTrackEl.querySelectorAll<HTMLElement>('[data-gallery-card]');
            cards.forEach((card, index) => {
              if (index === 0) return;
              gsap.fromTo(
                card,
                { opacity: 0.45 },
                {
                  opacity: 1,
                  ease: 'none',
                  scrollTrigger: {
                    trigger: card,
                    containerAnimation: horizontalTween,
                    start: 'left 94%',
                    end: 'left 68%',
                    scrub: true,
                  },
                }
              );
            });
          }
        }
      );
    }, pageRootRef);

    // Single refresh once fonts/images finish loading
    let refreshTimer = 0;
    const scheduleRefresh = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    };
    window.addEventListener('load', scheduleRefresh);

    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      window.removeEventListener('load', scheduleRefresh);
      mm.revert();
      ctx.revert();
    };
  }, []);

  const visibleServices = showAllServices
    ? servicesList
    : servicesList.slice(0, 6);
  const remainingServiceCount = Math.max(0, servicesList.length - 6);

  function handleToggleMoreServices() {
    setShowAllServices((prev) => !prev);
    window.requestAnimationFrame(() => ScrollTrigger.refresh());
  }

  function scrollToSectionTwo() {
    const sectionTwo = document.getElementById('overview');
    sectionTwo?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div
      ref={pageRootRef}
      className="min-h-screen overflow-x-clip bg-[#FAF9F6] text-[#132A2E]"
    >
      <ClinicHeader
        fixedOverlay
        overHero={darkContext === 'hero'}
        darkContext={darkContext}
      />

      <main>
        {/* 1. OPENING FULL-BLEED EDITORIAL HERO (Natural Dentist-Patient Photo + GPU Scroll Shrink) */}
        <section
          ref={openingHeroRef}
          data-dark-section="hero"
          aria-label="Welcome"
          className="relative flex h-screen h-[100svh] min-h-[600px] w-full flex-col justify-end overflow-hidden bg-[#FAF9F6] md:flex-row md:items-center"
        >
          {/* Outer page-load clip reveal */}
          <div className="hero-clip-reveal absolute inset-0">
            {/* Inner GSAP scroll-scrubbed GPU frame (transform + borderRadius only) */}
            <div
              ref={heroScrollFrameRef}
              className="relative flex h-full w-full flex-col overflow-hidden bg-[#EAE4D9] will-change-transform md:block"
            >
              {/* Photo layer: upper ~47% frame on mobile so BOTH patient & dentist fit cleanly; full-bleed 16:9 on desktop */}
              <div className="hero-image-zoom relative h-[47svh] min-h-[260px] w-full shrink-0 overflow-hidden md:h-full md:w-full">
                <img
                  src={openingHero.imageUrl}
                  alt={openingHero.imageAlt}
                  fetchPriority="high"
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-cover object-[70%_20%] md:object-center"
                />

                {/* Mobile-only bottom feather blending photo smoothly into the warm plaster base */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 md:hidden"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(234, 228, 217, 0) 0%, #EAE4D9 100%)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Left-Aligned Editorial Headline & Supporting Text */}
          <div
            ref={heroTextOverlayRef}
            className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-16 pt-3 will-change-transform sm:px-8 md:px-10 md:pb-0 md:pt-12"
          >
            <div className="hero-text-glide max-w-[350px] sm:max-w-[390px] md:max-w-[360px] lg:max-w-[405px]">
              <h1 className="font-hero-serif text-[40px] font-medium leading-[1.08] tracking-[-0.02em] text-[#292C28] md:text-[68px]">
                {openingHero.headline}
              </h1>
              <p className="font-hero-sans mt-3.5 max-w-[340px] text-[15px] font-normal leading-[1.55] text-[#292C28]/85 md:mt-6 md:max-w-[375px] md:text-[17px] md:leading-[1.6]">
                {openingHero.supportingText}
              </p>
            </div>
          </div>

          {/* Minimal Bottom-Center Scroll Cue */}
          <div
            ref={heroCueFadeRef}
            className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 will-change-transform md:bottom-5"
          >
            <button
              type="button"
              onClick={scrollToSectionTwo}
              aria-label={openingHero.scrollCueLabel}
              className="hero-scroll-cue group flex flex-col items-center gap-1 rounded-full px-3 py-1.5 text-[#292C28]/75 transition-colors hover:text-[#292C28] focus-visible:outline-[#292C28]"
            >
              <span className="hover-pop-nav flex flex-col items-center gap-1">
                <span
                  aria-hidden="true"
                  className="scroll-line-pulse h-5 w-px bg-[#292C28]/60 transition-colors group-hover:bg-[#292C28] md:h-6"
                />
                <ChevronDown
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-y-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          </div>
        </section>

        {/* 2. INTRO & CTA SECTION — Warm Off-White (#FAF9F6) */}
        <section
          id="overview"
          className="relative scroll-mt-16 overflow-x-clip bg-[#FAF9F6] pb-16 pt-14 sm:pb-24 sm:pt-20 lg:pt-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-6">
                <div className="hover-pop-nav inline-flex items-center gap-2 rounded-full border border-[#0D6E6E]/20 bg-[#E8F3F1] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-[#095252]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hero.eyebrow}</span>
                </div>

                <h2 className="mt-5 font-display text-4xl font-bold leading-[1.12] tracking-tight text-[#0F292E] sm:text-5xl">
                  {hero.headline}
                </h2>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  {hero.subheadline}
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    to="/portal"
                    className="hover-pop-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-6 text-base font-semibold text-white shadow-sm hover:bg-[#095252]"
                  >
                    <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
                    <span>{hero.primaryCta}</span>
                  </Link>

                  <a
                    href="#services"
                    className="hover-pop-btn inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-5 text-base font-medium text-[#0F292E] hover:border-[#0D6E6E]/40 hover:bg-stone-50"
                  >
                    <span>{hero.secondaryCta}</span>
                    <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  </a>
                </div>

                {/* Credibility Markers */}
                <div className="mt-10 grid grid-cols-1 gap-3 border-t border-stone-200/90 pt-6 sm:grid-cols-3">
                  {hero.trustMarkers.map((marker) => (
                    <div
                      key={marker.label}
                      className="hover-pop-card rounded-2xl border border-transparent p-3 hover:border-stone-200/80 hover:bg-white"
                    >
                      <p className="text-sm font-semibold text-[#0F292E]">
                        {marker.label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{marker.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Editorial Clinic Photo */}
              <div className="lg:col-span-6">
                <div className="relative">
                  <div className="hover-pop-photo overflow-hidden rounded-3xl border border-stone-200/80 bg-stone-100 shadow-lg shadow-stone-900/5">
                    <img
                      src={hero.imageUrl}
                      alt={hero.imageAlt}
                      className="hover-pop-photo-img aspect-[4/3] w-full object-cover"
                    />
                  </div>

                  {/* Clean Rating Overlay Card */}
                  <div className="hover-pop-card mt-4 flex items-center gap-3.5 rounded-2xl border border-stone-200/90 bg-white px-4 py-3 shadow-md shadow-stone-900/5 sm:absolute sm:-bottom-5 sm:left-6 sm:mt-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                      <Star className="h-5 w-5 fill-amber-500 text-amber-500" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0F292E]">
                        {hero.ratingBadge.score}
                      </p>
                      <p className="text-xs text-slate-500">{hero.ratingBadge.label}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. ABOUT THE DENTIST — Soft Secondary Tint (#F1EFE9) */}
        <section
          id="about"
          className="scroll-mt-16 border-y border-stone-200/80 bg-[#F1EFE9] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="lg:col-span-5">
                <div className="hover-pop-photo overflow-hidden rounded-3xl border border-stone-300/70 bg-stone-100 shadow-sm">
                  <img
                    src={dentist.portraitUrl}
                    alt={dentist.portraitAlt}
                    className="hover-pop-photo-img aspect-[4/5] w-full object-cover object-top"
                  />
                </div>
              </div>

              <div className="lg:col-span-7">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6E6E]">
                  {dentist.sectionLabel}
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0F292E] sm:text-4xl">
                  {dentist.name},{' '}
                  <span className="font-medium text-[#0D6E6E]">
                    {dentist.credentials}
                  </span>
                </h2>
                <p className="mt-1 text-sm font-medium text-slate-600">{dentist.role}</p>

                <p className="mt-5 text-base leading-relaxed text-slate-700">
                  {dentist.bio}
                </p>

                <blockquote className="mt-6 rounded-2xl border-l-4 border-[#0D6E6E] bg-[#FAF9F6] px-5 py-4 text-sm italic leading-relaxed text-[#0F292E] shadow-xs">
                  “{dentist.approachQuote}”
                </blockquote>

                <ul className="mt-7 grid gap-3 sm:grid-cols-2">
                  {dentist.qualifications.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-slate-700"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E1EFEA] text-[#0D6E6E]">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 4. CORE DENTAL SERVICES — Warm Off-White (#FAF9F6) */}
        <section id="services" className="scroll-mt-16 bg-[#FAF9F6] py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6E6E]">
                  {servicesSection.eyebrow}
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0F292E] sm:text-4xl">
                  {servicesSection.headline}
                </h2>
                <p className="mt-3 text-base text-slate-600">
                  {servicesSection.subheadline}
                </p>
              </div>
              <Link
                to="/portal"
                className="hover-pop-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-5 text-sm font-semibold text-white hover:bg-[#095252]"
              >
                <span>Reserve Free Visit</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleServices.map((service) => (
                <article
                  key={service.id}
                  className="hover-pop-card flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-6 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="hover-pop-nav flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3F1] text-[#0D6E6E]">
                        <ServiceIcon name={service.icon} />
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {service.durationMinutes} min
                      </span>
                    </div>

                    <h3 className="mt-5 font-display text-lg font-semibold text-[#0F292E]">
                      {service.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {service.summary}
                    </p>
                  </div>

                  <div className="mt-5 pt-3">
                    <Link
                      to={`/portal?service=${encodeURIComponent(service.id)}`}
                      className="hover-pop-nav inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D6E6E] hover:text-[#095252]"
                    >
                      <span>Book this visit</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {remainingServiceCount > 0 && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  aria-expanded={showAllServices}
                  onClick={handleToggleMoreServices}
                  className="hover-pop-btn inline-flex h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-6 text-sm font-semibold text-[#0F292E] shadow-xs hover:border-[#0D6E6E]/40 hover:bg-stone-50"
                >
                  <span>
                    {showAllServices
                      ? 'Show fewer treatments'
                      : `More treatments (+${remainingServiceCount})`}
                  </span>
                  {showAllServices ? (
                    <ChevronUp className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 5. CLINIC EXPERIENCE GALLERY — Deep Teal-Charcoal (#0E2220) + Lag-Free Horizontal Editorial Track */}
        <section
          id="clinic"
          ref={gallerySectionRef}
          data-dark-section="section"
          className="relative flex min-h-[100svh] scroll-mt-16 flex-col justify-center overflow-hidden bg-[#0E2220] pb-10 pt-20 text-[#FAF9F6] touch-pan-y sm:pb-14 sm:pt-24"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7ED4C8]">
                  {gallerySection.eyebrow}
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {gallerySection.headline}
                </h2>
                <p className="mt-2 text-sm text-[#B8CCC8] sm:text-base">
                  {gallerySection.subheadline}
                </p>
              </div>

              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#9FB8B3]">
                <span>Scroll to explore</span>
                <MoveRight className="h-4 w-4 text-[#7ED4C8]" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Horizontal Editorial Track */}
          <div
            ref={galleryViewportRef}
            className={`no-scrollbar mt-6 w-full sm:mt-8 ${
              prefersReducedMotion
                ? 'overflow-x-auto snap-x snap-mandatory touch-pan-x'
                : 'overflow-hidden'
            }`}
          >
            <div
              ref={galleryTrackRef}
              className="flex w-max items-end gap-5 pl-4 pr-8 will-change-transform sm:gap-8 sm:pl-6 sm:pr-12 lg:pl-[max(2rem,calc((100vw-72rem)/2+2rem))] lg:pr-24"
            >
              {gallerySection.items.map((item) => {
                const { cardWidth, aspect } = getGalleryCardClasses(
                  item.aspectVariant
                );
                return (
                  <figure
                    key={item.id}
                    data-gallery-card
                    className={`shrink-0 snap-start overflow-hidden rounded-2xl border border-white/12 bg-[#142D2A] ${cardWidth}`}
                  >
                    <div className="overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.alt}
                        decoding="async"
                        className={`hover-pop-photo-img w-full object-cover ${aspect}`}
                      />
                    </div>
                    <figcaption className="p-4 sm:p-5">
                      <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#B8CCC8] sm:text-sm">
                        {item.caption}
                      </p>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. PATIENT REVIEWS — Warm Off-White (#FAF9F6) */}
        <section id="reviews" className="scroll-mt-16 bg-[#FAF9F6] py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D6E6E]">
                  {reviewsSection.eyebrow}
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0F292E] sm:text-4xl">
                  {reviewsSection.headline}
                </h2>
                <p className="mt-3 text-base text-slate-600">
                  {reviewsSection.subheadline}
                </p>
              </div>
              <a
                href={reviewsSection.googleReviewsUrl}
                target="_blank"
                rel="noreferrer"
                className="hover-pop-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-semibold text-[#0F292E] shadow-xs hover:border-[#0D6E6E]/40 hover:bg-stone-50"
              >
                <span>View Google Reviews</span>
                <ExternalLink className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
              </a>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {reviewsList.map((review) => (
                <article
                  key={review.id}
                  className="hover-pop-card flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-6 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div
                        className="flex items-center gap-1"
                        aria-label={`${review.rating} out of 5 stars`}
                      >
                        {Array.from({ length: review.rating }).map((_, idx) => (
                          <Star
                            key={idx}
                            className="h-4 w-4 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      <Quote className="h-5 w-5 text-stone-300" aria-hidden="true" />
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-slate-700">
                      “{review.quote}”
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-stone-100 pt-4">
                    <div>
                      <p className="text-sm font-semibold text-[#0F292E]">
                        {review.patientName}
                      </p>
                      <p className="text-xs text-slate-500">{review.treatment}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0D6E6E]">
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      {review.visitLabel}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* Clean Pre-Footer Booking Callout */}
            <div className="mt-14 flex flex-col items-start justify-between gap-6 rounded-3xl bg-[#0E2220] p-8 text-white sm:flex-row sm:items-center sm:p-10">
              <div className="max-w-xl">
                <h3 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  Ready for a calm, transparent dental visit?
                </h3>
                <p className="mt-2 text-sm text-[#B8CCC8] sm:text-base">
                  Reserve your preferred date and time online in under a minute—always 100% free to book.
                </p>
              </div>
              <Link
                to="/portal"
                className="hover-pop-btn inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-[#0E2220] shadow-sm hover:bg-stone-100"
              >
                <CalendarCheck2 className="h-4 w-4 text-[#0D6E6E]" aria-hidden="true" />
                <span>Book Free Appointment</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <ClinicFooter />
    </div>
  );
}
