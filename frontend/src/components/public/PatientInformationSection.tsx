import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList, CalendarCheck, HeartPulse, AlertCircle,
  Clock, Pill, FlaskConical, ArrowRight
} from 'lucide-react';

const guideTopics = [
  {
    id: 'registration',
    title: 'Patient Registration',
    amharicTitle: 'የታካሚ ምዝገባ መመሪያ',
    icon: ClipboardList,
    summary: 'How new and returning patients register at AKEH Reception.',
    steps: [
      'Bring your National ID, Kebele ID, or Community-Based Health Insurance (CBHI) booklet when visiting Reception.',
      'New patients receive a Medical Record Number (MRN) and a secure SHA-256 Patient QR Identification Card / Wristband.',
      'CBHI members and urgent emergency cases follow dedicated intake pathways without unnecessary delays.'
    ]
  },
  {
    id: 'opd',
    title: 'OPD Visit Procedure',
    amharicTitle: 'የተመላላሽ ሕክምና (OPD) ሂደት',
    icon: CalendarCheck,
    summary: 'Step-by-step clinical journey from arrival to pharmacy & discharge.',
    steps: [
      'Stage 1: Reception check-in & registration verification (or CBHI/waiver check).',
      'Stage 2: Nurse Triage & Physiological Vital Signs assessment (BP, Temp, SpO₂, Pulse).',
      'Stage 3: OPD Coordinator room assignment & Physician consultation.',
      'Stage 4: Diagnostic Laboratory or Radiology orders, Cashier billing (Cash, TeleBirr, CBE Birr), and Pharmacy dispensing.'
    ]
  },
  {
    id: 'emergency',
    title: '24/7 Emergency Care',
    amharicTitle: 'የ24 ሰዓት ድንገተኛ ሕክምና',
    icon: AlertCircle,
    summary: 'Immediate stabilization and emergency triage policy.',
    steps: [
      'Emergency patients are triaged immediately upon arrival—clinical stabilization is never delayed by upfront payment.',
      'Dedicated Emergency Triage nurses and on-duty physicians cover trauma, obstetric emergencies, and acute pediatrics 24/7.',
      'Unidentified emergency arrivals receive a temporary emergency wristband so life-saving care begins immediately.'
    ]
  },
  {
    id: 'pharmacy-lab',
    title: 'Pharmacy & Laboratory',
    amharicTitle: 'ፋርማሲ እና ላብራቶሪ አገልግሎት',
    icon: FlaskConical,
    summary: 'Accessing verified prescriptions and diagnostic test results.',
    steps: [
      'E-prescriptions ordered by your physician appear directly at the Hospital Pharmacy queue after billing clearance.',
      'Our Pharmacy dispenses verified batches with printed bilingual dosage instructions (English & Amharic).',
      'Laboratory specimen collection and verified diagnostic test results integrate directly into your clinician consultation chart.'
    ]
  }
];

const PatientInformationSection: React.FC = () => {
  const [activeId, setActiveId] = useState('registration');
  const activeTopic = guideTopics.find((t) => t.id === activeId) || guideTopics[0];
  const ActiveIcon = activeTopic.icon;

  return (
    <section id="patient-info" className="py-20 bg-white border-y border-[#E2E8F0] scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2F8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#123B5D]">
              <HeartPulse className="w-3.5 h-3.5 text-[#0D9488]" />
              Patient Information &amp; Health Education
            </span>
            <h2 className="mt-2.5 text-2xl sm:text-4xl font-black text-[#123B5D] tracking-tight">
              Hospital Visit &amp; Care Guide
            </h2>
            <p className="mt-1.5 text-sm text-[#64748B] max-w-2xl">
              Clear bilingual instructions to help patients and families navigate registration, outpatient consultation, laboratory, pharmacy, and emergency care.
            </p>
          </div>

          <Link
            to="/book-appointment"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold px-5 py-3 shadow-sm transition shrink-0"
          >
            <span>Book Outpatient Visit</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left selector tabs */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            {guideTopics.map((topic) => {
              const Icon = topic.icon;
              const selected = topic.id === activeId;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setActiveId(topic.id)}
                  className={`p-4 rounded-2xl border text-left transition flex items-start gap-3.5 cursor-pointer ${
                    selected
                      ? 'bg-[#123B5D] text-white border-[#123B5D] shadow-md'
                      : 'bg-[#F4F7FA] hover:bg-[#EAF2F8] text-[#1E293B] border-[#E2E8F0]'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selected ? 'bg-[#0D9488] text-white' : 'bg-white text-[#0D9488] border border-[#E2E8F0]'
                  }`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm">{topic.title}</div>
                    <div className={`text-[11px] font-amharic mt-0.5 ${selected ? 'text-[#5EEAD4]' : 'text-[#0D9488]'}`}>
                      {topic.amharicTitle}
                    </div>
                    <p className={`text-xs mt-1 line-clamp-2 ${selected ? 'text-slate-300' : 'text-[#64748B]'}`}>
                      {topic.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right active details panel */}
          <div className="lg:col-span-7 bg-[#F4F7FA] rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3.5 border-b border-[#E2E8F0] pb-4">
              <div className="w-12 h-12 rounded-2xl bg-[#123B5D] text-[#5EEAD4] flex items-center justify-center shrink-0">
                <ActiveIcon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-black text-[#123B5D]">{activeTopic.title}</h3>
                <p className="text-xs font-amharic font-semibold text-[#0D9488] mt-0.5">
                  {activeTopic.amharicTitle}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {activeTopic.steps.map((step, idx) => (
                <div key={idx} className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex items-start gap-3 shadow-sm">
                  <span className="w-6 h-6 rounded-full bg-[#EAF2F8] text-[#123B5D] font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <p className="text-xs sm:text-sm text-[#1E293B] leading-relaxed">{step}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 flex items-center gap-3">
                <Clock className="w-5 h-5 text-[#0D9488] shrink-0" />
                <div className="text-xs">
                  <span className="font-bold text-[#123B5D] block">Outpatient &amp; Visiting</span>
                  <span className="text-[#64748B]">Mon – Sat: 8:00 AM – 8:00 PM</span>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 flex items-center gap-3">
                <Pill className="w-5 h-5 text-[#2563EB] shrink-0" />
                <div className="text-xs">
                  <span className="font-bold text-[#123B5D] block">Emergency Triage</span>
                  <span className="text-[#DC2626] font-semibold">Open 24 Hours / 7 Days</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default PatientInformationSection;
