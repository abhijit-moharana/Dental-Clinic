export type ServiceIconName =
  | 'shield'
  | 'sparkles'
  | 'scan'
  | 'smile'
  | 'heart'
  | 'align'
  | 'layers'
  | 'stethoscope'
  | 'zap';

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
    headline: string;
    supportingText: string;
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
    googleReviewsUrl: string;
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
    mapEmbedUrl: string;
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
  clinicName: 'Raj Multispeciality Dental Care',
  clinicShortName: 'Raj Dental Care',
  tagline: 'Calm, evidence-based dentistry designed around your comfort.',
  copyrightYear: 2026,
  openingHero: {
    imageUrl: '/images/opening-hero.jpg',
    imageAlt:
      'Smiling female patient seated comfortably in a sunlit modern dental suite talking with her dentist',
    headline: 'A better smile begins with feeling comfortable.',
    supportingText:
      'Thoughtful dentistry, modern treatments and personalised attention to make every visit a comfortable experience.',
    scrollCueLabel: 'Scroll to explore Raj Multispeciality Dental Care',
  },
  hero: {
    eyebrow: 'Modern Preventive & Cosmetic Dentistry',
    headline: 'Gentle dental care built on clarity and trust.',
    subheadline:
      'Unrushed appointments, transparent guidance, and hospital-grade sterilization in a calm, sunlit studio. Book your visit online at no cost.',
    primaryCta: 'Book Free Appointment',
    secondaryCta: 'Explore Services',
    imageUrl: '/images/clinic-treatment-room.jpg',
    imageAlt:
      'Modern dental treatment room at Raj Multispeciality Dental Care with dual ergonomic dental chairs, marble flooring, and natural daylight',
    trustMarkers: [
      { label: '15+ Years Experience', detail: 'Board-certified care' },
      { label: 'Hospital-Grade Hygiene', detail: 'ADA & CDC protocols' },
      { label: '100% Free Booking', detail: 'No booking fees ever' },
    ],
    ratingBadge: {
      score: '5.0 / 5',
      label: '162 verified Google reviews',
    },
  },
  dentist: {
    sectionLabel: 'Meet Your Dentist',
    name: 'DR RAJESH KUMAR ROUTRAY',
    credentials: 'MDS (Periodontist & Implantologist)',
    role: 'Lead Periodontist, Implantologist & Studio Founder',
    portraitUrl: '/images/dentist-portrait.jpg',
    portraitAlt:
      'Portrait of Dr. Rajesh Kumar Routray, MDS (Periodontist & Implantologist) in his dental studio',
    bio: 'Dr. Rajesh Kumar Routray holds a Master of Dental Surgery (MDS) in Periodontology and Oral Implantology, specializing in gentle gum care, precision 3D-guided dental implants, and minimally invasive restorative treatments. Over the past 15 years, he has helped thousands of anxious and routine patients feel completely at ease.',
    approachQuote:
      'Every appointment starts with listening—explaining your options clearly, respecting your comfort, and never recommending treatment you do not need.',
    qualifications: [
      'MDS in Periodontology & Oral Implantology',
      'BDS, Bachelor of Dental Surgery',
      'Specialist in 3D-Guided Dental Implants & Periodontics',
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
        id: 'general-dentistry',
        name: 'General Dentistry',
        durationMinutes: 45,
        summary: 'Check-ups, fillings, sealants and teeth cleaning.',
        icon: 'shield',
      },
      {
        id: 'cosmetic-dentistry',
        name: 'Cosmetic Dentistry',
        durationMinutes: 60,
        summary: 'Teeth whitening, bonding and cosmetic procedures.',
        icon: 'sparkles',
      },
      {
        id: 'dental-implants-prosthetics',
        name: 'Dental Implants & Prosthetics',
        durationMinutes: 60,
        summary: 'Dental implants, dentures, bridges, veneers and crowns.',
        icon: 'scan',
      },
      {
        id: 'orthodontics',
        name: 'Orthodontics',
        durationMinutes: 45,
        summary: 'Orthodontic treatment and teeth alignment.',
        icon: 'align',
      },
      {
        id: 'root-canal-treatment',
        name: 'Root Canal Treatment',
        durationMinutes: 60,
        summary: 'Root canal procedures.',
        icon: 'layers',
      },
      {
        id: 'oral-surgery-extractions',
        name: 'Oral Surgery & Extractions',
        durationMinutes: 50,
        summary: 'Oral surgery, extractions and flap surgery.',
        icon: 'stethoscope',
      },
      {
        id: 'gum-periodontal-treatments',
        name: 'Gum & Periodontal Treatments',
        durationMinutes: 50,
        summary: 'Mucogingival surgeries and root coverage procedures.',
        icon: 'heart',
      },
      {
        id: 'paediatric-dentistry',
        name: 'Paediatric Dentistry',
        durationMinutes: 40,
        summary: 'Specialised dental care for children.',
        icon: 'smile',
      },
      {
        id: 'emergency-advanced-care',
        name: 'Emergency & Advanced Dental Care',
        durationMinutes: 40,
        summary: 'Emergency care, laser dentistry, mouth guards and dental X-rays.',
        icon: 'zap',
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
        id: 'operatory-suite',
        imageUrl: '/images/gallery-1.jpg',
        alt: 'Spacious dental operatory suite with ergonomic terracotta dental chair, sterilization bay, and marble flooring',
        title: 'Modern Operatory Suites',
        caption: 'Spacious treatment bays equipped with dedicated sterilization and precision lighting.',
        aspectVariant: 'landscape',
      },
      {
        id: 'primary-bay',
        imageUrl: '/images/gallery-2.jpg',
        alt: 'Primary dental chair and operator stool beside natural courtyard windows',
        title: 'Daylight-Lit Care Bays',
        caption: 'Ergonomic seating and lush greenery views designed to put every patient at ease.',
        aspectVariant: 'portrait',
      },
      {
        id: 'sterilization-bay',
        imageUrl: '/images/gallery-3.jpg',
        alt: 'Teal dental treatment unit facing stone accent wall with sterilization equipment and cabinetry',
        title: 'Hospital-Grade Sterilization',
        caption: 'Autoclave sterilization and spotless sealed cabinetry behind every clinical station.',
        aspectVariant: 'square',
      },
      {
        id: 'comfort-station',
        imageUrl: '/images/gallery-4.jpg',
        alt: 'Secondary treatment chair beside panoramic glass window overlooking trees',
        title: 'Unhurried Comfort & Care',
        caption: 'Quiet, private chairside setup built for gentle restorative and preventive visits.',
        aspectVariant: 'portrait',
      },
      {
        id: 'clinic-exterior',
        imageUrl: '/images/gallery-5.jpg',
        alt: 'Exterior view of the multi-specialty dental clinic building with convenient front parking',
        title: 'Accessible Clinic & Parking',
        caption: 'Easy-to-find storefront entrance with dedicated off-street patient parking.',
        aspectVariant: 'landscape',
      },
    ],
  },
  reviewsSection: {
    eyebrow: 'Patient Stories',
    headline: 'Trusted by patients across Bhubaneswar',
    subheadline:
      '5.0 ★ overall rating across 162 verified Google Maps reviews.',
    googleReviewsUrl: 'https://maps.app.goo.gl/XYGNNzEgDe9ZAm7H8',
    items: [
      {
        id: 'rev-1',
        patientName: 'Anyesa Mohapatra',
        treatment: 'Tooth Gap Filling',
        rating: 5,
        quote:
          "Consulted Dr. Rajesh Ku. Routray for my sister's tooth gap filling. He was courteous, thorough, and did a neat job. Satisfied with the treatment.",
        visitLabel: '3 weeks ago',
      },
      {
        id: 'rev-2',
        patientName: 'Pratyush Panigrahi',
        treatment: 'Dental Care',
        rating: 5,
        quote:
          'Dr. Rajesh kumar routray is an excellent dentist knowledgeable, caring, and very attentive to patient comfort. The treatment was explained clearly, done with great precision, and the results exceeded my expectations. Highly recommend for anyone looking for quality dental care.',
        visitLabel: '1 year ago',
      },
      {
        id: 'rev-3',
        patientName: 'Vivek Viswanath',
        treatment: 'Patient Comfort',
        rating: 5,
        quote:
          'My experience was fantastic! Throughout the entire appointment I felt at ease and the whole experience was brilliant and educational. After many years of feeling afraid and nervous I have found great comfort and expertise. All of the staff were kind and friendly. Highly recommended.',
        visitLabel: '1 year ago',
      },
    ],
  },
  contact: {
    eyebrow: 'Visit Our Clinic',
    headline: 'Conveniently located in Bhubaneswar',
    addressLine1: 'Plot no- 84/280, Patashanipur, Retang Road Mahura',
    addressLine2: 'Near C V Raman Global University',
    cityStateZip: 'Bhubaneswar, Odisha 752054',
    phoneDisplay: '080744 54409',
    phoneHref: 'tel:+918074454409',
    email: 'care@rajdentalcare.in',
    accessibilityNote:
      'Wheelchair-accessible car park & convenient front parking.',
    directionsUrl: 'https://maps.app.goo.gl/XYGNNzEgDe9ZAm7H8',
    mapEmbedUrl:
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3899.907456605622!2d85.73244299999999!3d20.2210125!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a19a9831539a77b%3A0x8741113ee85f4d4!2sRaj%20Multispeciality%20Dental%20Care!5e1!3m2!1sen!2sin!4v1797944343700!5m2!1sen!2sin',
    hours: [
      { days: 'Monday – Friday', time: '9:30 AM – 9:00 PM' },
      { days: 'Saturday', time: '9:30 AM – 9:00 PM' },
      { days: 'Sunday', time: '9:30 AM – 9:00 PM' },
    ],
  },
  booking: {
    freeBookingBanner:
      'Appointment reservation is 100% free — no deposit or payment card required.',
    openDaysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    timeSlots: [
      '09:30 AM',
      '10:30 AM',
      '11:30 AM',
      '12:30 PM',
      '02:30 PM',
      '04:00 PM',
      '05:30 PM',
      '07:00 PM',
      '08:00 PM',
      '08:30 PM',
    ],
    maxAdvanceDays: 60,
  },
};
