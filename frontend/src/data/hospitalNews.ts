export interface NewsArticle {
  id: number;
  title: string;
  category: string;
  date: string;
  author: string;
  readTime: string;
  image?: string;
  summary: string;
  content: string[];
  isFeatured?: boolean;
}

export const hospitalNewsArticles: NewsArticle[] = [
  {
    id: 1,
    title: 'Alem Ketema Enat General Hospital Operates Integrated 24/7 Triage & Electronic Medical Records',
    category: 'Hospital Updates',
    date: 'October 2026',
    author: 'Hospital Administration',
    readTime: '4 min read',
    image: '/images/hospital.jpg.webp',
    isFeatured: true,
    summary: 'Connecting Reception, Triage, Vitals, OPD Coordination, Doctor Consultations, Laboratory, Pharmacy, and Cashier services across one hospital platform.',
    content: [
      'Alem Ketema Enat General Hospital operates an integrated Hospital Management System linking every clinical and administrative station in North Shewa Zone.',
      'Patients checked in at Reception progress smoothly to Nurse Triage and Vital Signs recording before Physician Consultation, ensuring emergency cases receive immediate stabilization.',
      'Clinicians collaborate directly with Diagnostic Laboratory, Radiology, and Hospital Pharmacy teams while patients receive clear bilingual instructions and transparent billing (CBHI waivers, Cash, TeleBirr, and CBE Birr).'
    ]
  },
  {
    id: 2,
    title: 'How to Prepare for Your Outpatient Visit at AKEH',
    category: 'Patient Guidance',
    date: 'October 2026',
    author: 'Outpatient Coordination Desk',
    readTime: '3 min read',
    summary: 'What to bring for registration, CBHI insurance verification, and follow-up consultations at our Outpatient Department.',
    content: [
      'When visiting Alem Ketema Enat General Hospital for an outpatient consultation, please bring your National/Kebele ID, Community-Based Health Insurance (CBHI) booklet if enrolled, and any prior prescription or laboratory records.',
      'Registered patients may present their AKEH QR Identification Card or MRN at Reception for quick retrieval and appointment verification.',
      'For scheduled follow-ups, you can request an outpatient slot in advance using our Online Appointment Booking form.'
    ]
  },
  {
    id: 3,
    title: '24/7 Emergency Triage Policy: Care Before Payment',
    category: 'Emergency Readiness',
    date: 'September 2026',
    author: 'Emergency & Triage Unit',
    readTime: '2 min read',
    summary: 'Emergency arrivals receive immediate nurse triage and stabilization without waiting for upfront registration fee clearance.',
    content: [
      'Patient safety is our primary commitment. Any patient arriving with urgent trauma, obstetric emergency, acute respiratory distress, or pediatric critical illness is routed immediately into Emergency Triage.',
      'Billing registration fees are deferred during acute stabilization so physicians and emergency nurses can focus 100% on life-saving treatment.'
    ]
  },
  {
    id: 4,
    title: 'Maternal, Child Health & Preventive Screening Guidance',
    category: 'Public Health Education',
    date: 'September 2026',
    author: 'Maternal & Child Health Team',
    readTime: '3 min read',
    summary: 'Importance of regular antenatal checkups, routine child immunizations, blood pressure checks, and early screening for diabetes.',
    content: [
      'Regular antenatal visits help identify high-risk pregnancies early and prepare families for safe facility delivery supported by skilled midwives and obstetricians.',
      'Families in Merhabete Woreda are encouraged to bring infants and young children for scheduled growth monitoring and routine immunizations.',
      'Adults experiencing persistent headaches, blurred vision, or fatigue are encouraged to visit Outpatient Clinics for blood pressure and blood glucose screening.'
    ]
  }
];
