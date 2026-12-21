export type ServiceIconName =
  | 'shield'
  | 'sparkles'
  | 'scan'
  | 'smile'
  | 'heart'
  | 'align';

export interface DentalService {
  id: string;
  name: string;
  durationMinutes: number;
  summary: string;
  icon: ServiceIconName;
}

export type GalleryAspectVariant = 'landscape' | 'portrait' | 'square';

export interface ClinicGalleryItem {
  id: string;
  imageUrl: string;
  alt: string;
  title: string;
  caption: string;
  aspectVariant?: GalleryAspectVariant;
}

export interface PatientReview {
  id: string;
  patientName: string;
  treatment: string;
  rating: number;
  quote: string;
  visitLabel: string;
}

export interface ClinicHoursRow {
  days: string;
  time: string;
  isClosed?: boolean;
}

export interface ClinicConfig {
  clinicName: string;
  clinicShortName: string;
  tagline: string;
  copyrightYear: number;
  openingHero: {
    imageUrl: string;
    imageAlt: string;
    headlineLines: [string, string, string];
    scrollCueLabel: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    imageUrl: string;
    imageAlt: string;
    trustMarkers: Array<{ label: string; detail: string }>;
    ratingBadge: {
      score: string;
      label: string;
    };
  };
  dentist: {
    sectionLabel: string;
    name: string;
    credentials: string;
    role: string;
    portraitUrl: string;
    portraitAlt: string;
    bio: string;
    approachQuote: string;
    qualifications: string[];
  };
  servicesSection: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    items: DentalService[];
  };
  gallerySection: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    items: ClinicGalleryItem[];
  };
  reviewsSection: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    items: PatientReview[];
  };
  contact: {
    eyebrow: string;
    headline: string;
    addressLine1: string;
    addressLine2: string;
    cityStateZip: string;
    phoneDisplay: string;
    phoneHref: string;
    email: string;
    accessibilityNote: string;
    directionsUrl: string;
    hours: ClinicHoursRow[];
  };
  booking: {
    freeBookingBanner: string;
    /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
    openDaysOfWeek: number[];
    timeSlots: string[];
    maxAdvanceDays: number;
  };
}

/**
 * Centralized Clinic Configuration
 * ---------------------------------------------------------------------------
 * Update clinic name, dentist bio, services, hours, contact info, and image
 * URLs here. Both the public website and backend validation read from this
 * single source of truth.
 */
export const clinicConfig: ClinicConfig = {
  clinicName: 'Lumina Dental Studio',
  clinicShortName: 'Lumina Dental',
  tagline: 'Calm, evidence-based dentistry designed around your comfort.',
  copyrightYear: 2026,
  openingHero: {
    imageUrl: '/images/clinic-lounge.jpg',
    imageAlt:
      'Calm sunlit dental studio lounge with warm oak architectural details and natural travertine stone',
    headlineLines: [
      'Modern dental care',
      'designed for clarity,',
      'comfort, and trust.',
    ],
    scrollCueLabel: 'Scroll to explore Lumina Dental Studio',
  },
  hero: {
    eyebrow: 'Modern Preventive & Cosmetic Dentistry',
    headline: 'Gentle dental care built on clarity and trust.',
    subheadline:
      'Unrushed appointments, transparent guidance, and hospital-grade sterilization in a calm, sunlit studio. Book your visit online at no cost.',
    primaryCta: 'Book Free Appointment',
    secondaryCta: 'Explore Services',
    imageUrl: '/images/hero-clinic.jpg',
    imageAlt:
      'Sunlit modern dental treatment room at Lumina Dental Studio with ergonomic chair and warm natural wood accents',
    trustMarkers: [
      { label: '15+ Years Experience', detail: 'Board-certified care' },
      { label: 'Hospital-Grade Hygiene', detail: 'ADA & CDC protocols' },
      { label: '100% Free Booking', detail: 'No booking fees ever' },
    ],
    ratingBadge: {
      score: '4.9 / 5',
      label: 'Rated by 640+ local patients',
    },
  },
  dentist: {
    sectionLabel: 'Meet Your Dentist',
    name: 'Dr. Elena Vance',
    credentials: 'DDS, MS',
    role: 'Lead Dentist & Studio Founder',
    portraitUrl: '/images/dentist-portrait.jpg',
    portraitAlt: 'Portrait of Dr. Elena Vance, DDS, MS in her dental studio',
    bio: 'Dr. Elena Vance earned her Doctor of Dental Surgery with honors from the University of Michigan and completed advanced restorative training in minimally invasive care. Over the past 15 years, she has helped thousands of anxious and routine patients feel completely at ease.',
    approachQuote:
      'Every appointment starts with listening—explaining your options clearly, respecting your comfort, and never recommending treatment you do not need.',
    qualifications: [
      'DDS, University of Michigan School of Dentistry',
      'MS in Restorative & Biomimetic Dentistry',
      'Member, American Dental Association (ADA)',
      'Certified in Digital 3D Diagnostics & Pain-Free Care',
    ],
  },
  servicesSection: {
    eyebrow: 'Core Dental Services',
    headline: 'Focused treatments for lifelong oral health',
    subheadline:
      'Every visit begins with digital diagnostics and a clear, pressure-free care plan.',
    items: [
      {
        id: 'comprehensive-exam',
        name: 'Comprehensive Checkup & Hygiene',
        durationMinutes: 45,
        summary:
          'Gentle ultrasonic cleaning, digital low-dose X-rays, and a thorough oral health review.',
        icon: 'shield',
      },
      {
        id: 'cosmetic-whitening',
        name: 'Enamel-Safe Whitening',
        durationMinutes: 60,
        summary:
          'Sensitivity-free clinical brightening tailored to lift deep stains evenly.',
        icon: 'sparkles',
      },
      {
        id: 'clear-aligners',
        name: 'Clear Aligner Orthodontics',
        durationMinutes: 45,
        summary:
          '3D-scanned, discreet aligner therapy for balanced bite alignment without brackets.',
        icon: 'align',
      },
      {
        id: 'restorative-fillings',
        name: 'Tooth-Colored Restorations',
        durationMinutes: 50,
        summary:
          'Conservative ceramic inlays and BPA-free composite fillings matched to natural enamel.',
        icon: 'heart',
      },
      {
        id: 'dental-implants',
        name: '3D-Guided Dental Implants',
        durationMinutes: 60,
        summary:
          'Precision digital planning for permanent, natural-feeling single or multi-tooth replacement.',
        icon: 'scan',
      },
      {
        id: 'urgent-care',
        name: 'Same-Week Urgent Dental Care',
        durationMinutes: 40,
        summary:
          'Prompt relief for toothaches, chipped enamel, or lost crowns in a calm setting.',
        icon: 'smile',
      },
    ],
  },
  gallerySection: {
    eyebrow: 'The Studio Experience',
    headline: 'Designed to feel calm from the moment you arrive',
    subheadline:
      'Quiet suites, HEPA medical air filtration, and warm natural light replace clinical stress.',
    items: [
      {
        id: 'lounge',
        imageUrl: '/images/clinic-lounge.jpg',
        alt: 'Calm sunlit patient lounge with travertine stone reception and comfortable armchairs',
        title: 'Unhurried Patient Lounge',
        caption: 'Warm daylight, zero waiting-room chaos, and attentive front-desk care.',
        aspectVariant: 'landscape',
      },
      {
        id: 'guidance',
        imageUrl: '/images/dentist-portrait.jpg',
        alt: 'Dr. Elena Vance smiling warmly inside the sunlit dental studio',
        title: 'Calm, Unhurried Guidance',
        caption: 'Every visit starts with transparent conversation—never rushed.',
        aspectVariant: 'portrait',
      },
      {
        id: 'technology',
        imageUrl: '/images/clinic-equipment.jpg',
        alt: 'Spotless digital 3D dental scanner and sterilized modern instrumentation',
        title: 'Digital 3D Diagnostics',
        caption: 'Impression-free digital scanning and hospital-grade sterilization.',
        aspectVariant: 'square',
      },
      {
        id: 'treatment-suite',
        imageUrl: '/images/hero-clinic.jpg',
        alt: 'Sunlit modern dental treatment suite with cream ergonomic chair and natural wood cabinetry',
        title: 'Sunlit Private Suites',
        caption: 'Acoustic serenity, natural greenery, and ergonomic patient comfort.',
        aspectVariant: 'landscape',
      },
      {
        id: 'patient-care',
        imageUrl: '/images/smiling-patient.jpg',
        alt: 'Smiling patient in the sunlit Lumina Dental Studio lounge after an appointment',
        title: 'Confidence After Every Visit',
        caption: 'Gentle techniques focused on comfort and long-term enamel preservation.',
        aspectVariant: 'portrait',
      },
    ],
  },
  reviewsSection: {
    eyebrow: 'Patient Stories',
    headline: 'Trusted by families and first-time visitors',
    subheadline:
      'Verified feedback from patients who booked their visits right here.',
    items: [
      {
        id: 'rev-1',
        patientName: 'Maya Lin',
        treatment: 'Comprehensive Checkup',
        rating: 5,
        quote:
          'I avoided the dentist for four years because of anxiety. Dr. Vance walked me through every step on screen before touching anything—honestly the calmest medical visit I have ever had.',
        visitLabel: '2 weeks ago',
      },
      {
        id: 'rev-2',
        patientName: 'Daniel Okafor',
        treatment: 'Clear Aligners',
        rating: 5,
        quote:
          'Booking online took thirty seconds with zero upfront fees. The studio is spotless, runs strictly on time, and the 3D scan showed my exact treatment timeline right away.',
        visitLabel: '1 month ago',
      },
      {
        id: 'rev-3',
        patientName: 'Hannah Kowalski',
        treatment: 'Tooth-Colored Restoration',
        rating: 5,
        quote:
          'Replaced an old cracked filling painlessly. Everything feels transparent—no surprise upsells, and the follow-up message the next morning was so thoughtful.',
        visitLabel: '6 weeks ago',
      },
    ],
  },
  contact: {
    eyebrow: 'Visit Our Clinic',
    headline: 'Conveniently located in Midtown',
    addressLine1: '420 Cedarwood Avenue, Suite 210',
    addressLine2: 'Midtown Medical Pavilion',
    cityStateZip: 'Austin, TX 78701',
    phoneDisplay: '(512) 555-0148',
    phoneHref: 'tel:+15125550148',
    email: 'care@luminadental.com',
    accessibilityNote:
      'Step-free elevator access & validated 2-hour patient parking on P1.',
    directionsUrl:
      'https://maps.google.com/?q=420+Cedarwood+Avenue+Austin+TX+78701',
    hours: [
      { days: 'Monday – Friday', time: '9:00 AM – 5:30 PM' },
      { days: 'Saturday', time: '9:00 AM – 2:00 PM' },
      { days: 'Sunday', time: 'Closed', isClosed: true },
    ],
  },
  booking: {
    freeBookingBanner:
      'Appointment reservation is 100% free — no deposit or payment card required.',
    openDaysOfWeek: [1, 2, 3, 4, 5, 6],
    timeSlots: [
      '09:00 AM',
      '09:45 AM',
      '10:30 AM',
      '11:15 AM',
      '12:00 PM',
      '02:00 PM',
      '02:45 PM',
      '03:30 PM',
      '04:15 PM',
      '05:00 PM',
    ],
    maxAdvanceDays: 60,
  },
};
