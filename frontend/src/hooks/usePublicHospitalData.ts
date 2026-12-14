import { useEffect, useState } from 'react';
import api from '../services/api';

export interface PublicHospitalProfile {
  nameEn: string;
  nameAm: string;
  shortName: string;
  tagline: string;
  addressEn: string;
  addressAm: string;
  telephone: string;
  email: string;
  hours: {
    outpatient: string;
    emergency: string;
  };
}

export interface PublicHospitalMetrics {
  departmentsCount: number;
  doctorsCount: number;
  availableDoctorsCount: number;
  activeServicesCount: number;
  bedsCount: number;
}

export interface PublicDepartment {
  id: number;
  name: string;
  description?: string | null;
  head_doctor_name?: string | null;
  doctor_count?: number;
}

export interface PublicDoctor {
  id: number;
  first_name: string;
  last_name: string;
  specialization?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  qualification?: string | null;
  experience_years?: number | null;
  consultation_fee?: string | number | null;
  is_available?: boolean;
  has_photo?: boolean;
}

export interface PublicService {
  id: number;
  name: string;
  category: string;
  description?: string | null;
  unit_price?: string | number | null;
  department_id?: number | null;
  department_name?: string | null;
}

export const VERIFIED_DEFAULT_HOSPITAL: PublicHospitalProfile = {
  nameEn: 'Alem Ketema Enat General Hospital',
  nameAm: 'አለም ከተማ እናት ጠቅላላ ሆስፒታል',
  shortName: 'AKEH',
  tagline: 'Better Healthcare. Healthier Community.',
  addressEn: 'Alem Ketema, North Shewa Zone, Amhara Region, Ethiopia',
  addressAm: 'ዓለም ከተማ፣ ሰሜን ሸዋ ዞን፣ አማራ ክልል፣ ኢትዮጵያ',
  telephone: '+251 58 226 0123 / +251 91 123 4567',
  email: 'info@alemketemaenat.et',
  hours: {
    outpatient: 'Mon – Sat: 8:00 AM – 8:00 PM',
    emergency: 'Emergency & Triage: 24/7'
  }
};

export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (description) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'description');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', description);
    }
  }, [title, description]);
}

export function usePublicOverview() {
  const [hospital, setHospital] = useState<PublicHospitalProfile>(VERIFIED_DEFAULT_HOSPITAL);
  const [metrics, setMetrics] = useState<PublicHospitalMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get('/public/overview')
      .then((res) => {
        if (!active) return;
        const data = res.data?.data;
        if (data?.hospital) setHospital(data.hospital);
        if (data?.metrics) setMetrics(data.metrics);
      })
      .catch(() => {
        // Keep verified fallback identity if backend unreachable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return { hospital, metrics, loading };
}
