/**
 * Global Navigation Component
 * Alem Ketema Enat Hospital Management System
 *
 * Single reusable global navigation component, fully controlled by user role and screen size.
 *
 * Responsibilities:
 * - Desktop: Collapsible left sidebar with role-filtered links, workload badges, and collapse toggle.
 * - Universal: Responsive top bar with hospital branding, duty status, notifications, and profile menu.
 * - Mobile: Slide-over navigation drawer with complete module hierarchy, duty toggle, and logout.
 */

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useRoleAccess } from '../../hooks/useRoleAccess';
import { useTheme } from '../../contexts/ThemeContext';
import { getDashboardRouteForRole } from '../../utils/roleRoutes';
import PrinterSettingsModal from '../common/PrinterSettingsModal';
import WristbandScannerModal from '../WristbandScannerModal';
import CriticalAlertChimeModal from '../CriticalAlertChimeModal';
import ProfileAvatar from '../ProfileAvatar';
import api from '../../services/api';
import { getUserDisplayName, getUserInitials } from '../../utils/format';
import {
  LayoutDashboard, Users, User, Stethoscope, Calendar, Clock, LogOut, Menu, X,
  Activity, Pill, FlaskConical, Bed, FileText, Shield, ShieldCheck,
  BarChart2, CreditCard, Settings, Bell,
  Palette, Sun, Moon, RefreshCw,
  UserCheck, Building2, Receipt, Package, Scan,
  ChevronLeft, ChevronRight, ChevronDown, Printer, KeyRound,
  Baby, GraduationCap, BookOpen, Radio, Landmark, History
} from 'lucide-react';

export interface NavItem {
  id: string;
  name: string;
  href: string;
  icon: React.ElementType;
  group: 'Daily Workbench' | 'Records & Schedule' | 'Duty & Account' | string;
  permission?: string;
  translationKey: string;
  children?: NavItem[];
}

interface Notification {
  id: number;
  patient_id?: number;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

export interface GlobalNavigationProps {
  children?: React.ReactNode;
}

export const GlobalNavigation: React.FC<GlobalNavigationProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const { isDark, setIsDark, hue, saturation, setHue, setSaturation, resetTheme } = useTheme();
  const { can } = useRoleAccess();
  const location = useLocation();
  const navigate = useNavigate();

  // Navigation UI States
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    institutional_affairs: location.pathname.startsWith('/board')
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [dutyModalOpen, setDutyModalOpen] = useState(false);
  const [patientScannerOpen, setPatientScannerOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);

  // Notifications State
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Live Workload & Authoritative Duty State
  const [workloadCounts, setWorkloadCounts] = useState({
    triage: 0,
    doctorQueue: 0,
    labPending: 0,
    pharmacyPending: 0,
    cashierPending: 0,
    activeAdmissions: 0
  });

  const [dutyStatus, setDutyStatus] = useState<{
    isOnDuty: boolean;
    hasScheduledShift: boolean;
    shiftId: number | null;
    shiftType: string;
    shiftLabel: string;
    startTime: string | null;
    endTime: string | null;
    department: string | null;
  } | null>(null);
  const [dutyToggling, setDutyToggling] = useState(false);

  // Close mobile drawer on route change & auto-expand active submenu parent
  useEffect(() => {
    setSidebarOpen(false);
    if (location.pathname.startsWith('/board')) {
      setExpandedMenus(prev => (prev.institutional_affairs ? prev : { ...prev, institutional_affairs: true }));
    }
  }, [location.pathname]);

  // Poll notifications & duty status
  useEffect(() => {
    fetchNotifications();
    fetchDutyStatus();
    fetchWorkloadMetrics();
    const interval = setInterval(() => {
      setCurrentDate(new Date());
      fetchNotifications();
      fetchDutyStatus();
      fetchWorkloadMetrics();
    }, 60000);
    return () => clearInterval(interval);
  }, [user]);

  // Click outside listener for popovers
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;
      if (!target.closest('[data-notif-panel]')) setNotifOpen(false);
      if (!target.closest('[data-theme-panel]')) setThemeOpen(false);
      if (!target.closest('[data-profile-panel]')) setProfileOpen(false);
      if (!target.closest('[data-settings-panel]')) setSettingsOpen(false);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      const list = res.data.data.notifications || [];
      setNotifications(list);
      setUnreadCount(list.filter((n: Notification) => !n.is_read).length);
    } catch {
      // offline or unauthenticated fallback
    }
  };

  const fetchDutyStatus = async () => {
    if (!user || user.role === 'patient') return;
    try {
      const res = await api.get('/shifts/my-duty-status');
      if (res.data?.success && res.data?.data) {
        setDutyStatus(res.data.data);
      }
    } catch {
      // duty endpoint fallback
    }
  };

  const fetchWorkloadMetrics = async () => {
    if (!user || user.role === 'patient') return;
    try {
      const res = await api.get('/dashboard');
      const d = res.data?.data || {};
      setWorkloadCounts({
        triage: Number(d.waitingPatients || d.triageQueue || 0),
        doctorQueue: Number(d.waitingForDoctor || 0),
        labPending: Number(d.pendingLabTests || 0),
        pharmacyPending: Number(d.pendingPrescriptions || 0),
        cashierPending: Number(d.unpaidInvoices || 0),
        activeAdmissions: Number(d.occupiedBeds || 0)
      });
    } catch {
      // dashboard offline fallback
    }
  };

  const toggleClockInOut = async () => {
    if (dutyToggling) return;
    setDutyToggling(true);
    try {
      const action = dutyStatus?.isOnDuty ? 'clock_out' : 'clock_in';
      const res = await api.post('/shifts/toggle-clock', {
        action,
        department: dutyStatus?.department || undefined
      });
      if (res.data?.success) {
        await fetchDutyStatus();
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Failed to update duty status');
    } finally {
      setDutyToggling(false);
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error(e);
    }
  };

  const formatNotificationTitle = (n: Notification): string => {
    if (n.title === 'ABNORMAL Lab Result Available') return 'Abnormal Lab Result';
    if (n.title === 'Lab Result Available') return 'Lab Result Ready';
    return n.title;
  };

  const formatNotificationSummary = (n: Notification): string => {
    const msg = (n.message || '').trim();
    const legacyMatch = msg.match(/(?:result recorded for|Lab result for)\s+(.+?)\s*\(Patient:\s*([^)]+)\)/i);
    if (legacyMatch) {
      return `${legacyMatch[1].trim()} — ${legacyMatch[2].trim()}`;
    }
    return msg;
  };

  const getNotificationRoute = (n: Notification): string | null => {
    switch (n.type) {
      case 'lab_result':
        return n.patient_id
          ? `/lab-tests?patient_id=${n.patient_id}&open_result=1`
          : '/lab-tests';
      case 'appointment':
        return '/appointments';
      case 'prescription':
        return '/prescriptions';
      case 'payment':
        return user?.role === 'patient' ? '/invoices' : '/payments';
      case 'admission':
      case 'discharge':
        return '/admissions';
      default:
        return null;
    }
  };

  const handleNotificationClick = async (n: Notification) => {
    if (!n.is_read) {
      setNotifications(prev => prev.map(item => (item.id === n.id ? { ...item, is_read: true } : item)));
      setUnreadCount(prev => Math.max(0, prev - 1));
      api.put(`/notifications/${n.id}/read`).catch(() => {});
    }
    setNotifOpen(false);
    const target = getNotificationRoute(n);
    if (target) {
      navigate(target);
    }
  };

  const formatRoleName = (role?: string) => {
    if (!role) return '';
    if (role === 'hospital_manager') return 'Medical Director';
    if (role === 'opd_coordinator') return 'OPD Coordinator';
    if (role === 'super_admin') return 'Super Admin';
    if (role === 'doctor') return 'Doctor';
    if (role === 'nurse') return 'Nurse';
    if (role === 'pharmacist') return 'Pharmacist';
    if (role === 'lab_technician') return 'Lab Technician';
    if (role === 'cashier') return 'Cashier';
    if (role === 'receptionist') return 'Receptionist';
    if (role === 'patient') return 'Patient';
    return role.replace(/_/g, ' ');
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'super_admin': return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300';
      case 'hospital_manager': return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300';
      case 'opd_coordinator': return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
      case 'doctor': return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
      case 'nurse': return 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300';
      case 'receptionist': return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
      case 'lab_technician': return 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300';
      case 'pharmacist': return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
      case 'cashier': return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
    }
  };

  // Nav building blocks
  const QUEUE_NAV_ITEM: NavItem = {
    id: 'queue_management',
    name: 'Smart Patient Queue',
    href: '/queue-management',
    icon: Radio,
    group: 'Daily Workbench',
    translationKey: 'nav.queue_management'
  };

  const QR_SCANNER_NAV_ITEM: NavItem = {
    id: 'qr_scanner',
    name: 'Patient QR Scanner',
    href: '/qr-scanner',
    icon: Scan,
    group: 'Daily Workbench',
    translationKey: 'nav.qr_scanner'
  };

  const allBoardItems: NavItem[] = [
    { id: 'board_birth_certs', name: 'Birth Records & Certs', href: '/board/birth-certificates', icon: Baby, group: 'Duty & Account', translationKey: 'nav.birth_certs' },
    { id: 'board_death_certs', name: 'Death Records & Certs', href: '/board/death-certificates', icon: FileText, group: 'Duty & Account', translationKey: 'nav.death_certs' },
    { id: 'board_scholarships', name: 'Medical Scholarships', href: '/board/scholarships', icon: GraduationCap, group: 'Duty & Account', translationKey: 'nav.scholarships' },
    { id: 'board_specializations', name: 'Clinical Specializations', href: '/board/specializations', icon: Stethoscope, group: 'Duty & Account', translationKey: 'nav.specializations' },
    { id: 'board_training', name: 'Training & Development', href: '/board/training', icon: BookOpen, group: 'Duty & Account', translationKey: 'nav.training' },
    { id: 'board_members', name: 'Hospital Board Members', href: '/board/members', icon: Users, group: 'Duty & Account', translationKey: 'nav.board_members' },
    { id: 'board_meetings', name: 'Board Governance Meetings', href: '/board/meetings', icon: Calendar, group: 'Duty & Account', translationKey: 'nav.board_meetings' },
    { id: 'board_reports', name: 'Executive Board Reports', href: '/board/reports', icon: BarChart2, group: 'Duty & Account', translationKey: 'nav.board_reports' }
  ];

  const INSTITUTIONAL_AFFAIRS_ITEM: NavItem = {
    id: 'institutional_affairs',
    name: 'Institutional Affairs',
    href: '/board',
    icon: Landmark,
    group: 'Duty & Account',
    translationKey: 'nav.institutional_affairs',
    children: allBoardItems
  };

  const allUserMgmtItems: NavItem[] = [
    { id: 'user_management', name: 'Staff Management', href: '/admin/users', icon: Users, group: 'Records & Schedule', permission: 'admin:users', translationKey: 'nav.users' },
    { id: 'role_descriptions', name: 'Staff Roles & Access', href: '/admin/roles', icon: ShieldCheck, group: 'Records & Schedule', permission: 'admin:users', translationKey: 'nav.roles' }
  ];

  const getNavigationByRole = (role: string): NavItem[] => {
    switch (role) {
      case 'receptionist':
        return [
          { id: 'reception_dashboard', name: 'Dashboard', href: '/reception', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          { id: 'reception_workflow', name: 'Patient Intake', href: '/reception-workflow', icon: UserCheck, group: 'Daily Workbench', translationKey: 'nav.reception' },
          QR_SCANNER_NAV_ITEM,
          QUEUE_NAV_ITEM,
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Records & Schedule', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'visit_history', name: 'Visit History', href: '/visit-history', icon: History, group: 'Records & Schedule', permission: 'visit_history:view', translationKey: 'nav.visit_history' },
          { id: 'appointments', name: 'Appointments', href: '/appointments', icon: Calendar, group: 'Records & Schedule', permission: 'appointments:view', translationKey: 'nav.appointments' }
        ];

      case 'nurse':
        return [
          { id: 'nurse_dashboard', name: 'Dashboard', href: '/nurse', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          QR_SCANNER_NAV_ITEM,
          { id: 'vitals', name: 'Vital Signs & Triage', href: '/vitals', icon: Activity, group: 'Daily Workbench', permission: 'vitals:view', translationKey: 'nav.vitals' },
          QUEUE_NAV_ITEM,
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Records & Schedule', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'beds', name: 'Ward & Bed Management', href: '/beds', icon: Bed, group: 'Records & Schedule', permission: 'beds:view', translationKey: 'nav.beds' },
          { id: 'admissions', name: 'Inpatient Admissions', href: '/admissions', icon: Bed, group: 'Records & Schedule', permission: 'admissions:view', translationKey: 'nav.admissions' },
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Duty & Account', translationKey: 'nav.shifts' }
        ];

      case 'doctor':
        return [
          { id: 'doctor_dashboard', name: 'Dashboard', href: '/doctor', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          { id: 'consultation', name: 'Clinical Consultations', href: '/consultation', icon: Stethoscope, group: 'Daily Workbench', translationKey: 'nav.consultations' },
          QR_SCANNER_NAV_ITEM,
          QUEUE_NAV_ITEM,
          { id: 'vitals', name: 'Vital Signs & Triage', href: '/vitals', icon: Activity, group: 'Daily Workbench', permission: 'vitals:view', translationKey: 'nav.vitals' },
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Records & Schedule', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'prescriptions', name: 'Prescriptions', href: '/prescriptions', icon: Pill, group: 'Records & Schedule', permission: 'prescriptions:view', translationKey: 'nav.prescriptions' },
          { id: 'lab_tests', name: 'Laboratory Orders', href: '/lab-tests', icon: FlaskConical, group: 'Records & Schedule', permission: 'lab_tests:view', translationKey: 'nav.lab_tests' },
          { id: 'radiology', name: 'Radiology & Imaging', href: '/radiology', icon: Scan, group: 'Records & Schedule', permission: 'radiology:view', translationKey: 'nav.radiology' },
          { id: 'appointments', name: 'Appointments', href: '/appointments', icon: Calendar, group: 'Records & Schedule', permission: 'appointments:view', translationKey: 'nav.appointments' },
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Duty & Account', translationKey: 'nav.shifts' }
        ];

      case 'lab_technician':
        return [
          { id: 'lab_dashboard', name: 'Dashboard', href: '/lab-dashboard', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          QR_SCANNER_NAV_ITEM,
          { id: 'lab_tests', name: 'Laboratory Orders', href: '/lab-tests', icon: FlaskConical, group: 'Records & Schedule', permission: 'lab_tests:view', translationKey: 'nav.lab_tests' },
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Records & Schedule', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Duty & Account', translationKey: 'nav.shifts' }
        ];

      case 'pharmacist':
        return [
          { id: 'pharmacy_dashboard', name: 'Dashboard', href: '/pharmacy', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          QR_SCANNER_NAV_ITEM,
          QUEUE_NAV_ITEM,
          { id: 'prescriptions', name: 'Prescriptions', href: '/prescriptions', icon: Pill, group: 'Records & Schedule', permission: 'prescriptions:view', translationKey: 'nav.prescriptions' },
          { id: 'medicines', name: 'Pharmaceutical Catalog', href: '/medicines', icon: Pill, group: 'Records & Schedule', permission: 'medicines:view', translationKey: 'nav.medicines' },
          { id: 'inventory', name: 'Stock & Inventory', href: '/inventory', icon: Package, group: 'Records & Schedule', permission: 'inventory:view', translationKey: 'nav.inventory' },
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Duty & Account', translationKey: 'nav.shifts' }
        ];

      case 'cashier':
        return [
          { id: 'cashier_dashboard', name: 'Dashboard', href: '/cashier', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          { id: 'cashier_pos', name: 'Cashier POS & Register', href: '/cashier-workflow', icon: Receipt, group: 'Daily Workbench', translationKey: 'nav.cashier' },
          QR_SCANNER_NAV_ITEM,
          { id: 'invoices', name: 'Patient Invoices', href: '/invoices', icon: FileText, group: 'Records & Schedule', permission: 'invoices:view', translationKey: 'nav.invoices' },
          { id: 'payments', name: 'Payment Transactions', href: '/payments', icon: CreditCard, group: 'Records & Schedule', permission: 'payments:view', translationKey: 'nav.payments' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Duty & Account', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' }
        ];

      case 'opd_coordinator':
        return [
          { id: 'opd_dashboard', name: 'OPD Dashboard', href: '/opd-dashboard', icon: LayoutDashboard, group: 'WORKSPACE', permission: 'opd_coordinator:view', translationKey: 'nav.opd_dashboard' },
          { id: 'opd_smart_queue', name: 'Smart Patient Queue', href: '/opd/smart-queue', icon: Activity, group: 'WORKSPACE', permission: 'opd_coordinator:view', translationKey: 'nav.queue_management' },
          { id: 'opd_vitals_completed', name: 'Vitals Completed Queue', href: '/opd/vitals-completed', icon: ShieldCheck, group: 'WORKSPACE', permission: 'opd_coordinator:view', translationKey: 'nav.vitals' },
          { id: 'opd_assignment_queue', name: 'OPD Assignment Queue', href: '/opd/assignment', icon: UserCheck, group: 'WORKSPACE', permission: 'opd_coordinator:assign', translationKey: 'nav.opd_coordinator' },
          { id: 'opd_doctor_queues', name: 'Active Doctor Queue & Calls', href: '/opd/doctor-queues', icon: Stethoscope, group: 'WORKSPACE', permission: 'opd_coordinator:view', translationKey: 'nav.consultations' },
          { id: 'opd_departments', name: 'Department Overview', href: '/opd/departments', icon: Building2, group: 'DEPARTMENT OPERATIONS', permission: 'opd_coordinator:view', translationKey: 'nav.departments' },
          { id: 'opd_doctor_availability', name: 'Doctor Availability', href: '/opd/doctor-availability', icon: Calendar, group: 'DEPARTMENT OPERATIONS', permission: 'opd_coordinator:view', translationKey: 'nav.doctors' },
          { id: 'opd_staff_roster', name: 'Staff Shifts & Roster', href: '/opd/staff-roster', icon: Clock, group: 'DEPARTMENT OPERATIONS', permission: 'opd_coordinator:view', translationKey: 'nav.shifts' },
          { id: 'opd_reports', name: 'OPD Reports', href: '/opd/reports', icon: FileText, group: 'REPORTS & AUDIT', permission: 'opd_coordinator:view', translationKey: 'nav.reports' },
          { id: 'opd_analytics', name: 'Operational Analytics', href: '/opd/analytics', icon: BarChart2, group: 'REPORTS & AUDIT', permission: 'opd_coordinator:view', translationKey: 'nav.reports' },
          { id: 'opd_assignment_audit', name: 'Assignment Audit', href: '/opd/assignment-audit', icon: Shield, group: 'REPORTS & AUDIT', permission: 'opd_coordinator:view', translationKey: 'nav.audit' },
        ];

      case 'hospital_manager':
        return [
          { id: 'dashboard', name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          QR_SCANNER_NAV_ITEM,
          QUEUE_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Rosters', href: '/shifts', icon: Clock, group: 'Records & Schedule', translationKey: 'nav.shifts' },
          { id: 'departments_admin', name: 'Hospital Departments', href: '/departments-admin', icon: Building2, group: 'Records & Schedule', permission: 'admin:departments', translationKey: 'nav.departments' },
          { id: 'admissions', name: 'Inpatient Admissions', href: '/admissions', icon: Bed, group: 'Records & Schedule', permission: 'admissions:view', translationKey: 'nav.admissions' },
          { id: 'beds', name: 'Ward & Bed Management', href: '/beds', icon: Bed, group: 'Records & Schedule', permission: 'beds:view', translationKey: 'nav.beds' },
          INSTITUTIONAL_AFFAIRS_ITEM,
          { id: 'reports', name: 'Operational Analytics', href: '/reports', icon: BarChart2, group: 'Duty & Account', permission: 'reports:view', translationKey: 'nav.reports' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Duty & Account', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' }
        ];

      case 'super_admin':
        return [
          { id: 'dashboard', name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.dashboard' },
          QR_SCANNER_NAV_ITEM,
          QUEUE_NAV_ITEM,
          ...allUserMgmtItems,
          { id: 'shifts', name: 'Staff Shifts & Rosters', href: '/shifts', icon: Clock, group: 'Records & Schedule', translationKey: 'nav.shifts' },
          { id: 'departments_admin', name: 'Hospital Departments', href: '/departments-admin', icon: Building2, group: 'Records & Schedule', permission: 'admin:departments', translationKey: 'nav.departments' },
          { id: 'services_admin', name: 'Clinical Services', href: '/services-admin', icon: Package, group: 'Records & Schedule', permission: 'admin:departments', translationKey: 'nav.services' },
          INSTITUTIONAL_AFFAIRS_ITEM,
          { id: 'audit', name: 'Audit Trail & Security', href: '/audit', icon: Shield, group: 'Duty & Account', permission: 'audit:view', translationKey: 'nav.audit' },
          { id: 'qr_audit', name: 'Patient QR & Safety Audit', href: '/admin/qr-audit', icon: ShieldCheck, group: 'Duty & Account', translationKey: 'nav.qr_audit' },
          { id: 'reports', name: 'Operational Analytics', href: '/reports', icon: BarChart2, group: 'Duty & Account', permission: 'reports:view', translationKey: 'nav.reports' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Duty & Account', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' }
        ];

      case 'patient':
      default:
        return [
          { id: 'patient_portal', name: 'Dashboard', href: '/patient-portal', icon: LayoutDashboard, group: 'Daily Workbench', translationKey: 'nav.patient_portal' },
          { id: 'appointments', name: 'Appointments', href: '/appointments', icon: Calendar, group: 'Records & Schedule', permission: 'appointments:view', translationKey: 'nav.appointments' },
          { id: 'prescriptions', name: 'Prescriptions', href: '/prescriptions', icon: Pill, group: 'Records & Schedule', permission: 'prescriptions:view', translationKey: 'nav.prescriptions' },
          { id: 'invoices', name: 'Patient Invoices', href: '/invoices', icon: FileText, group: 'Records & Schedule', permission: 'invoices:view', translationKey: 'nav.invoices' }
        ];
    }
  };

  const getWorkloadBadge = (itemId: string, href: string): number | null => {
    const role = user?.role || '';
    if (role === 'nurse' && (itemId === 'nurse_dashboard' || href === '/nurse')) {
      return workloadCounts.triage > 0 ? workloadCounts.triage : null;
    }
    if (role === 'doctor' && (itemId === 'consultation' || href === '/consultation')) {
      return workloadCounts.doctorQueue > 0 ? workloadCounts.doctorQueue : null;
    }
    if (role === 'lab_technician' && (itemId === 'lab_dashboard' || href === '/lab-dashboard')) {
      return workloadCounts.labPending > 0 ? workloadCounts.labPending : null;
    }
    if (role === 'pharmacist' && (itemId === 'pharmacy_dashboard' || href === '/pharmacy')) {
      return workloadCounts.pharmacyPending > 0 ? workloadCounts.pharmacyPending : null;
    }
    if (role === 'cashier' && (itemId === 'cashier_pos' || href === '/cashier-workflow')) {
      return workloadCounts.cashierPending > 0 ? workloadCounts.cashierPending : null;
    }
    return null;
  };

  const canScanPatientQr = !!user && [
    'super_admin', 'hospital_manager', 'receptionist',
    'doctor', 'nurse', 'lab_technician', 'pharmacist', 'cashier'
  ].includes(user.role);

  const navItems = getNavigationByRole(user?.role || 'patient').filter(item => {
    if (!item.permission) return true;
    return can(item.permission);
  });

  const isCollapsed = sidebarCollapsed && !sidebarHovered;

  const isPathActive = (pathname: string, href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));

  const renderNavLinks = (isDrawer = false) => {
    let lastGroup = '';

    return (
      <nav className="p-3 space-y-1">
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          const hasChildren = !!(item.children && item.children.length > 0);
          const showGroupHeader =
            (!isCollapsed || isDrawer) &&
            item.group !== lastGroup &&
            (idx > 0 || item.group !== 'Daily Workbench');
          lastGroup = item.group;

          const groupDivider = showGroupHeader ? (
            <div className="pt-3 pb-1.5 px-3">
              <div className="h-px mb-2.5" style={{ backgroundColor: 'var(--sidebar-border)' }} />
              <span
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--sidebar-fg-muted)' }}
              >
                {item.group}
              </span>
            </div>
          ) : null;

          if (hasChildren && item.children) {
            const visibleChildren = item.children.filter(child => !child.permission || can(child.permission));
            if (visibleChildren.length === 0) return null;

            const hasActiveChild = visibleChildren.some(
              child => isPathActive(location.pathname, child.href)
            );
            const isExpanded = !!expandedMenus[item.id];

            return (
              <React.Fragment key={item.id}>
                {groupDivider}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => setExpandedMenus(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                    aria-expanded={isExpanded}
                    style={{
                      backgroundColor: hasActiveChild ? 'rgba(255, 255, 255, 0.22)' : undefined,
                      color: hasActiveChild ? 'var(--sidebar-active-fg)' : 'var(--sidebar-fg-muted)',
                    }}
                    className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-fg)] ${
                      hasActiveChild ? 'font-bold shadow-sm ring-1 ring-teal-300/35' : ''
                    }`}
                    title={isCollapsed && !isDrawer ? item.name : undefined}
                  >
                    {hasActiveChild && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-teal-300 dark:bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.5)]" />
                    )}
                    <Icon className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-105 ${hasActiveChild ? 'text-teal-200 dark:text-teal-300' : ''}`} />
                    {(!isCollapsed || isDrawer) && (
                      <>
                        <span className="truncate flex-1 text-left">{item.name}</span>
                        <span
                          className="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
                          style={{ backgroundColor: 'var(--sidebar-hover-bg)', color: 'var(--sidebar-fg)' }}
                        >
                          {visibleChildren.length}
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                      </>
                    )}
                  </button>

                  {/* Nested Submenus (Expanded Desktop Sidebar or Mobile Drawer) */}
                  {isExpanded && (!isCollapsed || isDrawer) && (
                    <div
                      className="mt-1 ml-3.5 pl-2.5 space-y-1 border-l"
                      style={{ borderColor: 'var(--sidebar-border)' }}
                    >
                      {visibleChildren.map(child => {
                        const ChildIcon = child.icon;
                        const isChildActive = isPathActive(location.pathname, child.href);
                        return (
                          <Link
                            key={child.id}
                            to={child.href}
                            onClick={() => isDrawer && setSidebarOpen(false)}
                            style={{
                              backgroundColor: isChildActive ? 'rgba(255, 255, 255, 0.22)' : undefined,
                              color: isChildActive ? 'var(--sidebar-active-fg)' : 'var(--sidebar-fg-muted)',
                            }}
                            className={`relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl font-medium text-[11px] transition-all cursor-pointer hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-fg)] ${
                              isChildActive ? 'font-bold shadow-xs ring-1 ring-teal-300/30' : ''
                            }`}
                          >
                            {isChildActive && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-teal-300 dark:bg-teal-400" />
                            )}
                            <ChildIcon className={`w-3.5 h-3.5 shrink-0 ${isChildActive ? 'text-teal-200 dark:text-teal-300' : ''}`} />
                            <span className="truncate">{child.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}

                  {/* Hover Flyout Submenu when Desktop Sidebar is Collapsed */}
                  {isCollapsed && !isDrawer && (
                    <div className="hidden group-hover:flex flex-col absolute left-full top-0 ml-2 w-60 p-2 bg-popover text-popover-foreground rounded-2xl shadow-xl border border-border z-50 space-y-1">
                      <div className="px-2.5 py-1.5 text-[11px] font-extrabold text-primary border-b border-border mb-0.5">
                        {item.name}
                      </div>
                      {visibleChildren.map(child => {
                        const ChildIcon = child.icon;
                        const isChildActive = isPathActive(location.pathname, child.href);
                        return (
                          <Link
                            key={child.id}
                            to={child.href}
                            className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              isChildActive
                                ? 'bg-primary/10 text-primary'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                            }`}
                          >
                            <ChildIcon className="w-3.5 h-3.5 shrink-0 text-primary" />
                            <span className="truncate">{child.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          }

          const isActive = isPathActive(location.pathname, item.href);
          const badgeCount = getWorkloadBadge(item.id, item.href);

          return (
            <React.Fragment key={item.id}>
              {groupDivider}
              <Link
                to={item.href}
                onClick={() => isDrawer && setSidebarOpen(false)}
                style={{
                  backgroundColor: isActive ? 'rgba(255, 255, 255, 0.22)' : undefined,
                  color: isActive ? 'var(--sidebar-active-fg)' : 'var(--sidebar-fg-muted)',
                }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-xs transition-all relative group cursor-pointer hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-fg)] ${
                  isActive ? 'font-bold shadow-sm ring-1 ring-teal-300/35' : ''
                }`}
                title={isCollapsed && !isDrawer ? item.name : undefined}
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-teal-300 dark:bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.5)]" />
                )}
                <Icon className={`w-4 h-4 shrink-0 transition-transform ${isActive ? 'scale-105 text-teal-200 dark:text-teal-300' : 'group-hover:scale-105'}`} />
                {(!isCollapsed || isDrawer) && (
                  <span className="truncate">{item.name}</span>
                )}
                {badgeCount !== null && (
                  <span
                    className="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-black shrink-0"
                    style={{
                      backgroundColor: isActive ? 'var(--sidebar-logo-bg)' : 'var(--sidebar-active-bg)',
                      color: isActive ? 'var(--sidebar-logo-fg)' : 'var(--sidebar-fg)',
                    }}
                  >
                    {badgeCount}
                  </span>
                )}

                {/* Collapsed Tooltip */}
                {isCollapsed && !isDrawer && (
                  <div className="hidden group-hover:flex absolute left-full ml-3 px-3 py-1.5 bg-popover text-popover-foreground text-xs font-bold rounded-xl shadow-xl border border-border whitespace-nowrap z-50 pointer-events-none items-center gap-2">
                    <span>{item.name}</span>
                    {badgeCount !== null && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-primary text-primary-foreground font-mono">
                        {badgeCount}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            </React.Fragment>
          );
        })}
      </nav>
    );
  };

  return (
    <>
      {/* ── DESKTOP COLLAPSIBLE SIDEBAR (>= lg, sits cleanly below top bar) ── */}
      <aside
        onMouseEnter={() => sidebarCollapsed && setSidebarHovered(true)}
        onMouseLeave={() => sidebarCollapsed && setSidebarHovered(false)}
        className={`hidden lg:flex flex-col fixed top-16 bottom-0 left-0 z-40 brand-sidebar border-r transition-all duration-300 select-none shadow-sm ${
          isCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {/* Role Header Strip & Floating Collapse Toggle */}
        <div
          className="px-4 py-3 flex items-center justify-between border-b shrink-0 relative"
          style={{ borderColor: 'var(--sidebar-border)' }}
        >
          {!isCollapsed ? (
            <div className="min-w-0 leading-tight">
              <span
                className="block text-[10px] font-bold uppercase tracking-wider truncate"
                style={{ color: 'var(--sidebar-fg-muted)' }}
              >
                Workspace
              </span>
              <span
                className="block text-xs font-extrabold capitalize truncate mt-0.5"
                style={{ color: 'var(--sidebar-fg)' }}
              >
                {formatRoleName(user?.role)}
              </span>
            </div>
          ) : (
            <div className="w-full flex justify-center">
              <span
                className="text-[10px] font-black uppercase tracking-wider"
                style={{ color: 'var(--sidebar-fg-muted)' }}
              >
                Menu
              </span>
            </div>
          )}

          {/* Floating Circular Collapse Toggle */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(prev => !prev)}
            className="hidden lg:flex items-center justify-center absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-card text-foreground border border-border shadow-md hover:scale-105 transition cursor-pointer z-50"
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Scrollable Navigation List */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-2">
          {renderNavLinks(false)}
        </div>

        {/* Sidebar Footer with Logout */}
        <div
          className="p-3 border-t shrink-0"
          style={{ borderColor: 'var(--sidebar-border)' }}
        >
          <button
            type="button"
            onClick={() => { logout(); navigate('/login'); }}
            className={`w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-center gap-2.5'} px-3 py-2.5 rounded-xl bg-transparent hover:bg-[var(--sidebar-hover-bg)] text-red-300 hover:text-red-200 [html[data-brand='minimal']:not(.dark)_&]:text-red-600 [html[data-brand='minimal']:not(.dark)_&]:hover:text-red-700 transition cursor-pointer text-xs font-bold`}
            title="Logout"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="truncate">Logout</span>}
          </button>
        </div>
      </aside>

      {/* ── TOP NAVIGATION BAR (All screen sizes, full width) ──────── */}
      <header
        className="sticky top-0 z-[80] h-14 sm:h-16 px-3 sm:px-5 bg-card/95 backdrop-blur-md border-b border-border shadow-2xs transition-all duration-300"
      >
        <div className="h-full flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Logo + Hospital Name + Clean Global Search Bar */}
          <div className="flex items-center gap-3 lg:gap-5 min-w-0 flex-1">
            {/* Mobile Enhanced Hospital Logo & Wordmark (< sm) */}
            <Link to={getDashboardRouteForRole(user?.role)} className="sm:hidden flex items-center gap-2.5 min-w-0 select-none group">
              <div className="w-9 h-9 rounded-xl bg-white border border-primary/25 shadow-xs overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src="/images/hospital-emblem.jpg"
                  alt="Alem Ketema Enat Hospital Logo"
                  className="w-full h-full object-cover scale-125"
                />
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-tight min-w-0">
                <span className="font-hospital text-[14px] font-extrabold tracking-tight">
                  <span className="text-foreground">Alem Ketema </span>
                  <span className="bg-gradient-to-r from-primary to-blue-500 bg-clip-text text-transparent">Enat Hospital</span>
                </span>
                <span className="text-[11px] font-semibold text-primary/80 dark:text-blue-300/90 truncate">
                  - Health Management System
                </span>
              </div>
            </Link>

            {/* Desktop Enhanced Hospital Logo & Inline Name Branding (>= sm) */}
            <Link
              to={getDashboardRouteForRole(user?.role)}
              className="hidden sm:flex items-center gap-3 py-1 group min-w-0 shrink"
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-primary/25 shadow-sm group-hover:shadow-md group-hover:border-primary/50 group-hover:scale-105 transition-all overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src="/images/hospital-emblem.jpg"
                  alt="Alem Ketema Enat Hospital Logo"
                  className="w-full h-full object-cover scale-125"
                />
              </div>
              <div className="flex items-baseline gap-2 min-w-0 leading-none">
                <span className="font-hospital text-lg md:text-xl xl:text-[21px] font-extrabold tracking-tight whitespace-nowrap">
                  <span className="text-foreground">Alem Ketema </span>
                  <span className="bg-gradient-to-r from-primary via-blue-600 to-blue-500 dark:from-blue-400 dark:to-blue-300 bg-clip-text text-transparent">
                    Enat Hospital
                  </span>
                </span>
                <span className="hidden xl:inline text-primary/50 dark:text-blue-400/60 font-bold text-base md:text-lg shrink-0">-</span>
                <span className="hidden xl:inline font-hospital text-xs md:text-sm xl:text-[15px] font-semibold tracking-wide text-primary/85 dark:text-blue-300/90 truncate">
                  Health Management System
                </span>
              </div>
            </Link>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

            {/* Current Date Indicator on Nav Bar (>= md) */}
            <div
              className="hidden md:flex items-center gap-2 h-9 px-3.5 mr-1 lg:mr-2 rounded-xl bg-secondary/80 border border-border text-xs lg:text-sm font-bold text-foreground shrink-0 select-none"
              title={currentDate.toDateString()}
            >
              <Calendar className="w-4 h-4 text-primary shrink-0" />
              <span className="whitespace-nowrap">
                {new Intl.DateTimeFormat('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                }).format(currentDate)}
              </span>
            </div>

            {/* Authoritative Duty Status Pill (>= md) */}
            {['doctor', 'nurse', 'lab_technician', 'pharmacist', 'cashier'].includes(user?.role || '') && (
              <button
                type="button"
                onClick={() => setDutyModalOpen(true)}
                className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 ${
                  dutyStatus?.isOnDuty
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    : 'bg-secondary text-muted-foreground border-border'
                }`}
                title="Click to view duty details and clock in / out"
              >
                <span className={`w-2 h-2 rounded-full ${dutyStatus?.isOnDuty ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                <span>
                  {dutyStatus?.isOnDuty
                    ? (dutyStatus?.shiftLabel || 'On Duty')
                    : 'Off Duty'}
                </span>
              </button>
            )}

            {/* Brand & Theme Selection Icon (Circle 1) */}
            <div className="relative shrink-0" data-theme-panel>
              <button
                type="button"
                onClick={() => setThemeOpen(!themeOpen)}
                className={`h-9 w-9 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 border ${
                  themeOpen
                    ? 'bg-primary/10 border-primary/50 text-primary shadow-xs ring-2 ring-primary/20'
                    : 'bg-secondary/70 hover:bg-secondary border-border/80 hover:border-primary/40 text-primary'
                }`}
                title="Select Light/Dark Mode & Color Theme"
                aria-label="Select Light/Dark Mode & Color Theme"
              >
                <Palette className="w-4 h-4" />
              </button>

              {themeOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-popover text-popover-foreground rounded-2xl shadow-2xl border border-border p-4 z-[90]">
                  <div className="flex items-center justify-between pb-2.5 border-b border-border mb-3">
                    <span className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-primary" /> Theme & Appearance
                    </span>
                    <button
                      type="button"
                      onClick={resetTheme}
                      className="text-[11px] font-semibold text-muted-foreground hover:text-primary flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3 text-primary" /> Reset
                    </button>
                  </div>

                  {/* Light / Dark Mode Switch */}
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Display Mode
                  </span>
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => setIsDark(false)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        !isDark
                          ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                          : 'bg-secondary/60 text-foreground border-border hover:border-primary/40'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDark(true)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        isDark
                          ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                          : 'bg-secondary/60 text-foreground border-border hover:border-primary/40'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>Dark</span>
                    </button>
                  </div>

                  {/* Color Hue & Saturation Controls */}
                  <div className="pt-3 border-t border-border space-y-2.5">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[11px] text-muted-foreground font-medium">Color</span>
                        <span className="text-[11px] font-mono font-bold text-primary">{Math.round(hue)}°</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="360"
                        value={hue}
                        onChange={(e) => setHue(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-primary"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[11px] text-muted-foreground font-medium">Saturation</span>
                        <span className="text-[11px] font-mono font-bold text-primary">{Math.round(saturation)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={saturation}
                        onChange={(e) => setSaturation(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-primary"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notification Bell (Circle 2) */}
            <div className="relative shrink-0" data-notif-panel>
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className={`relative h-9 w-9 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 border ${
                  notifOpen
                    ? 'bg-primary/10 border-primary/50 text-primary shadow-xs ring-2 ring-primary/20'
                    : 'bg-secondary/70 hover:bg-secondary border-border/80 hover:border-primary/40 text-primary'
                }`}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-primary" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-rose-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold leading-none animate-pulse">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] bg-popover text-popover-foreground rounded-2xl shadow-2xl border border-border z-[90] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                    <span className="text-xs font-bold text-foreground">Notifications</span>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-[11px] text-primary hover:underline cursor-pointer">Mark all read</button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-border">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No notifications</p>
                    ) : (
                      notifications.map(n => {
                        const target = getNotificationRoute(n);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleNotificationClick(n)}
                            className={`w-full text-left px-3.5 py-2.5 text-xs transition hover:bg-accent/60 cursor-pointer block ${
                              !n.is_read ? 'bg-primary/5' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-bold text-foreground truncate">
                                {formatNotificationTitle(n)}
                              </p>
                              {!n.is_read && (
                                <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                              )}
                            </div>
                            <p className="text-muted-foreground mt-0.5 truncate">
                              {formatNotificationSummary(n)}
                            </p>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-[10px] text-muted-foreground">
                                {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {target && (
                                <span className="text-[10px] font-semibold text-primary">
                                  View Details →
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Workstation Settings Cog (Circle 3) */}
            <div className="relative shrink-0" data-settings-panel>
              <button
                type="button"
                onClick={() => setSettingsOpen(prev => !prev)}
                className={`h-9 w-9 rounded-full border transition flex items-center justify-center cursor-pointer shrink-0 ${
                  settingsOpen
                    ? 'bg-primary/10 border-primary/50 text-primary shadow-xs ring-2 ring-primary/20'
                    : 'bg-secondary/70 hover:bg-secondary border-border/80 hover:border-primary/40 text-primary'
                }`}
                title="Workstation Settings"
                aria-label="Workstation Settings"
              >
                <Settings className={`w-4 h-4 transition-transform duration-200 ${settingsOpen ? 'rotate-90' : ''}`} />
              </button>

              {/* Settings Dropdown Popover */}
              {settingsOpen && (
                <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] bg-popover text-popover-foreground border border-border rounded-2xl shadow-2xl p-2 z-[110]">
                  <div className="px-3 py-2 border-b border-border mb-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                      Workstation Settings
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); navigate(getDashboardRouteForRole(user?.role)); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-primary/10 hover:text-primary text-left cursor-pointer transition-colors"
                  >
                    <LayoutDashboard className="w-4 h-4 text-primary shrink-0" />
                    <span>My Dashboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setDutyModalOpen(true); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-primary/10 hover:text-primary text-left cursor-pointer transition-colors"
                  >
                    <Clock className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Duty Clock In / Out</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setPrinterModalOpen(true); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-primary/10 hover:text-primary text-left cursor-pointer transition-colors"
                  >
                    <Printer className="w-4 h-4 text-primary shrink-0" />
                    <span>Thermal Printer Setup</span>
                  </button>
                </div>
              )}
            </div>

            <div className="hidden sm:block h-6 w-px bg-border mx-1 shrink-0" />

            {/* Account Management — Circular User Avatar + Name & Role + Dropdown */}
            <div className="relative shrink-0" data-profile-panel>
              <button
                type="button"
                onClick={() => {
                  setThemeOpen(false);
                  setNotifOpen(false);
                  setSettingsOpen(false);
                  setProfileOpen(prev => !prev);
                }}
                className={`group flex items-center gap-2.5 py-1 pl-1 pr-2.5 rounded-full border transition-all cursor-pointer shrink-0 active:scale-[0.98] ${
                  profileOpen
                    ? 'bg-primary/10 border-primary/45 shadow-xs ring-2 ring-primary/15'
                    : 'bg-secondary/50 hover:bg-primary/10 border-border/80 hover:border-primary/40 shadow-2xs'
                }`}
                title="Account Management"
                aria-label="Account Management"
                aria-expanded={profileOpen}
              >
                <ProfileAvatar
                  userId={user?.id || 0}
                  hasPhoto={!!user?.profilePhotoUpdatedAt}
                  photoVersion={user?.profilePhotoUpdatedAt}
                  initials={getUserInitials(user)}
                  className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-extrabold text-xs tracking-tight shrink-0 ring-2 ring-primary/15 group-hover:ring-primary/40 shadow-xs transition-all"
                />
                <div className="hidden lg:block text-left leading-tight min-w-0">
                  <span className="block text-xs sm:text-[13px] font-bold text-foreground group-hover:text-primary truncate max-w-[140px] transition-colors">
                    {getUserDisplayName(user)}
                  </span>
                  <span className="block text-[11px] font-medium text-muted-foreground truncate max-w-[140px]">
                    {formatRoleName(user?.role)}
                  </span>
                </div>
                <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-all duration-200 ${profileOpen ? 'rotate-180 text-primary' : ''}`} />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-popover text-popover-foreground border border-border rounded-2xl shadow-2xl p-2 z-[110]">
                  <div className="px-3 py-2.5 rounded-xl bg-secondary/50 border border-border/60 mb-2">
                    <div className="flex items-center gap-2 mb-1">
                      <User className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                        Account Management
                      </span>
                    </div>
                    <p className="text-xs font-bold text-foreground truncate">
                      {getUserDisplayName(user)}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">{user?.email}</p>
                    <span className={`mt-1.5 text-[9px] px-2 py-0.5 rounded-full font-bold uppercase inline-block ${getRoleColor(user?.role || 'patient')}`}>
                      {formatRoleName(user?.role)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <Link
                      to="/my-profile"
                      onClick={() => setProfileOpen(false)}
                      className="group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs text-foreground border border-transparent hover:border-primary/20 hover:bg-primary/10 hover:text-primary active:scale-[0.98] cursor-pointer transition-all"
                    >
                      <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex items-center justify-center shrink-0 transition-colors">
                        <User className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1 text-left">
                        <span className="block font-bold leading-tight">My Profile</span>
                        <span className="block text-[10px] text-muted-foreground group-hover:text-primary/80">
                          View account details
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground/70 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                    </Link>

                    <Link
                      to="/change-password"
                      onClick={() => setProfileOpen(false)}
                      className="group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs text-foreground border border-transparent hover:border-primary/20 hover:bg-primary/10 hover:text-primary active:scale-[0.98] cursor-pointer transition-all"
                    >
                      <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex items-center justify-center shrink-0 transition-colors">
                        <KeyRound className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1 text-left">
                        <span className="block font-bold leading-tight">Change Password</span>
                        <span className="block text-[10px] text-muted-foreground group-hover:text-primary/80">
                          Update security password
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground/70 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Drawer Trigger (< lg, on right so Logo sits first on left) */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-secondary border border-border text-primary active:scale-95 transition cursor-pointer shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* ── MOBILE SLIDE-OVER NAVIGATION DRAWER (< lg) ──────────────── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[95] lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setSidebarOpen(false)}
          />

          {/* Drawer Content */}
          <div className="relative w-72 max-w-[85vw] brand-sidebar h-full flex flex-col shadow-2xl border-r z-10">
            {/* Drawer Header */}
            <div
              className="h-16 px-4 flex items-center justify-between border-b shrink-0"
              style={{ borderColor: 'var(--sidebar-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs overflow-hidden bg-white border border-white/30 shrink-0"
                >
                  <img
                    src="/images/hospital-emblem.jpg"
                    alt="Alem Ketema Enat Hospital"
                    className="w-full h-full object-cover scale-125"
                  />
                </div>
                <span className="font-hospital font-extrabold text-sm truncate" style={{ color: 'var(--sidebar-fg)' }}>
                  Alem Ketema HMS
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--sidebar-hover-bg)] cursor-pointer"
                style={{ color: 'var(--sidebar-fg-muted)' }}
                aria-label="Close Navigation Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer User Card */}
            <div
              className="px-4 py-3 border-b flex items-center gap-3 shrink-0"
              style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-hover-bg)' }}
            >
              <ProfileAvatar
                userId={user?.id || 0}
                hasPhoto={!!user?.profilePhotoUpdatedAt}
                photoVersion={user?.profilePhotoUpdatedAt}
                initials={getUserInitials(user)}
                className="w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center font-extrabold text-xs shrink-0 shadow-xs"
              />
              <div className="min-w-0 flex-1 leading-tight">
                <span className="block text-xs font-extrabold truncate" style={{ color: 'var(--sidebar-fg)' }}>
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="block text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--sidebar-fg-muted)' }}>
                  {formatRoleName(user?.role)}
                </span>
              </div>
            </div>

            {/* Quick Actions in Drawer */}
            {canScanPatientQr && (
              <div className="p-3 border-b flex items-center gap-2 shrink-0" style={{ borderColor: 'var(--sidebar-border)' }}>
                <button
                  type="button"
                  onClick={() => { setSidebarOpen(false); setPatientScannerOpen(true); }}
                  style={{ backgroundColor: 'var(--sidebar-active-bg)', color: 'var(--sidebar-active-fg)' }}
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Scan QR</span>
                </button>
              </div>
            )}

            {/* Navigation Links */}
            <div className="flex-1 overflow-y-auto py-2">
              {renderNavLinks(true)}
            </div>

            {/* Drawer Theme & Appearance Quick Switcher */}
            <div
              className="p-3 border-t space-y-2.5 shrink-0"
              style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-hover-bg)' }}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--sidebar-fg)' }}>
                  <Palette className="w-3.5 h-3.5" />
                  <span>Appearance</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsDark(!isDark)}
                  style={{ backgroundColor: 'var(--sidebar-active-bg)', color: 'var(--sidebar-active-fg)' }}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {isDark ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-300" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5" />
                      <span>Dark</span>
                    </>
                  )}
                </button>
              </div>

              {/* Thermal Printer Setup Shortcut in Drawer */}
              <button
                type="button"
                onClick={() => { setSidebarOpen(false); setPrinterModalOpen(true); }}
                style={{ color: 'var(--sidebar-fg-muted)' }}
                className="w-full py-1.5 px-3 rounded-xl hover:bg-[var(--sidebar-hover-bg)] text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Thermal Printer Setup</span>
              </button>
            </div>

            {/* Drawer Footer with Duty & Logout */}
            <div className="p-3 border-t space-y-2 shrink-0" style={{ borderColor: 'var(--sidebar-border)' }}>
              {['doctor', 'nurse', 'lab_technician', 'pharmacist', 'cashier'].includes(user?.role || '') && (
                <button
                  type="button"
                  onClick={() => { setSidebarOpen(false); setDutyModalOpen(true); }}
                  style={{ backgroundColor: 'var(--sidebar-hover-bg)', color: 'var(--sidebar-fg)' }}
                  className="w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${dutyStatus?.isOnDuty ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
                    <span>Duty Shift Status</span>
                  </span>
                  <span className="text-[11px] font-extrabold">
                    {dutyStatus?.isOnDuty ? 'On Duty' : 'Off Duty'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => { setSidebarOpen(false); logout(); navigate('/login'); }}
                className="w-full py-2.5 px-3 rounded-xl bg-transparent hover:bg-[var(--sidebar-hover-bg)] text-red-300 hover:text-red-200 [html[data-brand='minimal']:not(.dark)_&]:text-red-600 [html[data-brand='minimal']:not(.dark)_&]:hover:text-red-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MAIN CONTENT WORKSPACE WRAPPER ─────────────────────────── */}
      <div className={`transition-all duration-300 min-w-0 ${
        isCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
      }`}>
        {children}
      </div>

      {/* ── Universal Modals ────────────────────────────────────────── */}
      <WristbandScannerModal
        isOpen={patientScannerOpen}
        onClose={() => setPatientScannerOpen(false)}
      />

      <CriticalAlertChimeModal />

      {/* Duty Status Modal */}
      {dutyModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-navy-800">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-cyan-500" /> Shift Duty Status
              </h3>
              <button onClick={() => setDutyModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-navy-950/60 border border-slate-100 dark:border-navy-800">
                <span className="text-slate-500">Current Status:</span>
                <span className={`font-bold px-2 py-0.5 rounded-full ${
                  dutyStatus?.isOnDuty ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-navy-800 dark:text-slate-300'
                }`}>
                  {dutyStatus?.isOnDuty ? 'Active On-Duty' : 'Off-Duty'}
                </span>
              </div>
              {dutyStatus?.shiftLabel && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-navy-950/60 border border-slate-100 dark:border-navy-800">
                  <span className="text-slate-500">Scheduled Shift:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{dutyStatus.shiftLabel}</span>
                </div>
              )}
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-navy-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDutyModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800 rounded-xl transition cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={dutyToggling}
                onClick={toggleClockInOut}
                className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md transition disabled:opacity-50 cursor-pointer ${
                  dutyStatus?.isOnDuty
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {dutyToggling ? 'Updating...' : dutyStatus?.isOnDuty ? 'Clock Out' : 'Clock In Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── THERMAL PRINTER SETTINGS MODAL ────────────────────────── */}
      <PrinterSettingsModal
        isOpen={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
      />
    </>
  );
};

export default GlobalNavigation;
