/**
 * Global Navigation Component
 * Alem Ketema Enat Hospital Management System
 *
 * Single reusable global navigation component, fully controlled by user role and screen size.
 *
 * Responsibilities:
 * - Desktop: Collapsible left sidebar with role-filtered links, workload badges, and collapse toggle.
 * - Universal: Responsive top bar with hospital branding, Ctrl+K quick search, duty status, notifications, and profile menu.
 * - Mobile: Slide-over navigation drawer with complete module hierarchy, search, duty toggle, and logout.
 */

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useRoleAccess } from '../../hooks/useRoleAccess';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { getDashboardRouteForRole } from '../../utils/roleRoutes';
import { useToast } from '../../contexts/ToastContext';
import NetworkSyncStatus from '../common/NetworkSyncStatus';
import PrinterSettingsModal from '../common/PrinterSettingsModal';
import PatientQuickSearchModal from '../PatientQuickSearchModal';
import WristbandScannerModal from '../WristbandScannerModal';
import CriticalAlertChimeModal from '../CriticalAlertChimeModal';
import ProfileAvatar from '../ProfileAvatar';
import api from '../../services/api';
import {
  LayoutDashboard, Users, User, Stethoscope, Calendar, Clock, LogOut, Menu, X,
  Activity, Pill, FlaskConical, Bed, FileText, Shield, ShieldCheck,
  BarChart2, CreditCard, Bell,
  Palette, Sun, Moon, RefreshCw,
  UserCheck, Building2, Receipt, Package, Scan,
  ChevronLeft, ChevronRight, ChevronDown, Search, Printer,
  Baby, GraduationCap, BookOpen, Radio, Landmark, Keyboard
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
  const { showToast } = useToast();
  const { language } = useLanguage();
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dutyModalOpen, setDutyModalOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [patientScannerOpen, setPatientScannerOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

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

  // Keyboard shortcuts: Ctrl+K (Search), Alt+Q (QR Scan), ? (Help), Esc (Close Popovers/Modals)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen(prev => !prev);
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'q' && canScanPatientQr) {
        e.preventDefault();
        setPatientScannerOpen(prev => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setThemeOpen(false);
        setSettingsOpen(false);
        setDutyModalOpen(false);
        setShortcutsOpen(false);
        setSidebarOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      const isEditingText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable;
      if (!isEditingText && e.key === '?' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShortcutsOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user?.role]);

  // Poll notifications & duty status
  useEffect(() => {
    fetchNotifications();
    fetchDutyStatus();
    fetchWorkloadMetrics();
    const interval = setInterval(() => {
      fetchNotifications();
      fetchDutyStatus();
      fetchWorkloadMetrics();
    }, 60000);
    return () => clearInterval(interval);
  }, [user]);

  // Click outside listener for popovers
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-notif-panel]')) setNotifOpen(false);
      if (!target.closest('[data-theme-panel]')) setThemeOpen(false);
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
      const res = await api.get('/opd/dashboard-metrics');
      const d = res.data?.data || {};
      const kpis = d.kpis || {};
      const ws = d.workstationQueues || {};
      setWorkloadCounts({
        triage: Number(kpis.inTriage || 0),
        doctorQueue: Number(kpis.waitingForDoctors || 0),
        labPending: Number(ws.laboratory || 0),
        pharmacyPending: Number(ws.pharmacy || 0),
        cashierPending: Number(ws.cashier || 0),
        activeAdmissions: Number(ws.admissions || 0)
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
        showToast('success', action === 'clock_in' ? 'Clocked in to active hospital duty.' : 'Clocked out of hospital duty.');
      }
    } catch (e: any) {
      showToast('error', e.response?.data?.message || 'Failed to update duty status');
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

  const formatRoleName = (role?: string) => {
    if (!role) return '';
    if (role === 'hospital_manager') return language === 'am' ? 'ሜዲካል ዳይሬክተር' : 'Medical Director';
    if (role === 'super_admin') return language === 'am' ? 'ዋና አስተዳዳሪ' : 'Super Admin';
    if (role === 'admin') return language === 'am' ? 'አስተዳዳሪ' : 'Admin';
    if (role === 'doctor') return language === 'am' ? 'ሀኪም' : 'Doctor';
    if (role === 'nurse') return language === 'am' ? 'ነርስ' : 'Nurse';
    if (role === 'pharmacist') return language === 'am' ? 'ፋርማሲስት' : 'Pharmacist';
    if (role === 'lab_technician') return language === 'am' ? 'ላብራቶሪ ቴክኒሻን' : 'Lab Technician';
    if (role === 'cashier') return language === 'am' ? 'ገንዘብ ተቀባይ' : 'Cashier';
    if (role === 'receptionist') return language === 'am' ? 'እንግዳ ተቀባይ' : 'Receptionist';
    if (role === 'patient') return language === 'am' ? 'ታካሚ' : 'Patient';
    return role.replace(/_/g, ' ');
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'super_admin': return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300';
      case 'admin': return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300';
      case 'hospital_manager': return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300';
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
    group: 'Main',
    translationKey: 'nav.queue_management'
  };

  const QR_SCANNER_NAV_ITEM: NavItem = {
    id: 'qr_scanner',
    name: 'Patient QR Scanner',
    href: '/qr-scanner',
    icon: Scan,
    group: 'Medical Services',
    translationKey: 'nav.qr_scanner'
  };

  const allBoardItems: NavItem[] = [
    { id: 'board_birth_certs', name: 'Birth Records & Certs', href: '/board/birth-certificates', icon: Baby, group: 'Administration', translationKey: 'nav.birth_certs' },
    { id: 'board_death_certs', name: 'Death Records & Certs', href: '/board/death-certificates', icon: FileText, group: 'Administration', translationKey: 'nav.death_certs' },
    { id: 'board_scholarships', name: 'Medical Scholarships', href: '/board/scholarships', icon: GraduationCap, group: 'Administration', translationKey: 'nav.scholarships' },
    { id: 'board_specializations', name: 'Clinical Specializations', href: '/board/specializations', icon: Stethoscope, group: 'Administration', translationKey: 'nav.specializations' },
    { id: 'board_training', name: 'Training & Development', href: '/board/training', icon: BookOpen, group: 'Administration', translationKey: 'nav.training' },
    { id: 'board_members', name: 'Hospital Board Members', href: '/board/members', icon: Users, group: 'Administration', translationKey: 'nav.board_members' },
    { id: 'board_meetings', name: 'Board Governance Meetings', href: '/board/meetings', icon: Calendar, group: 'Administration', translationKey: 'nav.board_meetings' },
    { id: 'board_reports', name: 'Executive Board Reports', href: '/board/reports', icon: BarChart2, group: 'Administration', translationKey: 'nav.board_reports' }
  ];

  const INSTITUTIONAL_AFFAIRS_ITEM: NavItem = {
    id: 'institutional_affairs',
    name: 'Institutional Affairs',
    href: '/board',
    icon: Landmark,
    group: 'Administration',
    translationKey: 'nav.institutional_affairs',
    children: allBoardItems
  };

  const allUserMgmtItems: NavItem[] = [
    { id: 'user_management', name: 'Staff User Directory', href: '/admin/users', icon: Users, group: 'System Management', permission: 'users:view', translationKey: 'nav.users' },
    { id: 'role_descriptions', name: 'Staff Roles & Access', href: '/admin/roles', icon: ShieldCheck, group: 'System Management', permission: 'roles:view', translationKey: 'nav.roles' }
  ];

  const getNavigationByRole = (role: string): NavItem[] => {
    switch (role) {
      case 'receptionist':
        return [
          { id: 'reception_dashboard', name: 'Dashboard', href: '/reception', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Main', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'appointments', name: 'Appointments Schedule', href: '/appointments', icon: Calendar, group: 'Main', permission: 'appointments:view', translationKey: 'nav.appointments' },
          QUEUE_NAV_ITEM,
          { id: 'reception_workflow', name: 'Reception & Intake Desk', href: '/reception-workflow', icon: UserCheck, group: 'Clinical Services', translationKey: 'nav.reception' },
          QR_SCANNER_NAV_ITEM
        ];

      case 'nurse':
        return [
          { id: 'nurse_dashboard', name: 'Dashboard', href: '/nurse', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Main', permission: 'patients:view', translationKey: 'nav.patients' },
          QUEUE_NAV_ITEM,
          { id: 'vitals', name: 'Vital Signs & Triage', href: '/vitals', icon: Activity, group: 'Clinical Services', permission: 'vitals:view', translationKey: 'nav.vitals' },
          { id: 'admissions', name: 'Inpatient Admissions', href: '/admissions', icon: Bed, group: 'Clinical Services', permission: 'admissions:view', translationKey: 'nav.admissions' },
          { id: 'beds', name: 'Ward & Bed Management', href: '/beds', icon: Bed, group: 'Clinical Services', permission: 'beds:view', translationKey: 'nav.beds' },
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' }
        ];

      case 'doctor':
        return [
          { id: 'doctor_dashboard', name: 'Dashboard', href: '/doctor', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Main', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'appointments', name: 'Appointments Schedule', href: '/appointments', icon: Calendar, group: 'Main', permission: 'appointments:view', translationKey: 'nav.appointments' },
          QUEUE_NAV_ITEM,
          { id: 'consultation', name: 'Clinical Consultations', href: '/consultation', icon: Stethoscope, group: 'Clinical Services', translationKey: 'nav.consultations' },
          { id: 'vitals', name: 'Vital Signs & Triage', href: '/vitals', icon: Activity, group: 'Clinical Services', permission: 'vitals:view', translationKey: 'nav.vitals' },
          { id: 'prescriptions', name: 'Prescriptions', href: '/prescriptions', icon: Pill, group: 'Medical Services', permission: 'prescriptions:view', translationKey: 'nav.prescriptions' },
          { id: 'lab_tests', name: 'Laboratory Orders', href: '/lab-tests', icon: FlaskConical, group: 'Medical Services', permission: 'lab_tests:view', translationKey: 'nav.lab_tests' },
          { id: 'radiology', name: 'Radiology & Imaging', href: '/radiology', icon: Scan, group: 'Medical Services', permission: 'radiology:view', translationKey: 'nav.radiology' },
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' }
        ];

      case 'lab_technician':
        return [
          { id: 'lab_dashboard', name: 'Dashboard', href: '/lab-dashboard', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          { id: 'patients', name: 'Patient Directory', href: '/patients', icon: Users, group: 'Main', permission: 'patients:view', translationKey: 'nav.patients' },
          { id: 'lab_tests', name: 'Laboratory Orders', href: '/lab-tests', icon: FlaskConical, group: 'Medical Services', permission: 'lab_tests:view', translationKey: 'nav.lab_tests' },
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' }
        ];

      case 'pharmacist':
        return [
          { id: 'pharmacy_dashboard', name: 'Dashboard', href: '/pharmacy', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          QUEUE_NAV_ITEM,
          { id: 'prescriptions', name: 'Prescriptions', href: '/prescriptions', icon: Pill, group: 'Medical Services', permission: 'prescriptions:view', translationKey: 'nav.prescriptions' },
          { id: 'medicines', name: 'Pharmaceutical Catalog', href: '/medicines', icon: Pill, group: 'Medical Services', permission: 'medicines:view', translationKey: 'nav.medicines' },
          { id: 'inventory', name: 'Stock & Inventory', href: '/inventory', icon: Package, group: 'Medical Services', permission: 'inventory:view', translationKey: 'nav.inventory' },
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Roster', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' }
        ];

      case 'cashier':
        return [
          { id: 'cashier_dashboard', name: 'Dashboard', href: '/cashier', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          QR_SCANNER_NAV_ITEM,
          { id: 'cashier_pos', name: 'Cashier POS & Register', href: '/cashier-workflow', icon: Receipt, group: 'Administration', translationKey: 'nav.cashier' },
          { id: 'invoices', name: 'Patient Invoices', href: '/invoices', icon: FileText, group: 'Administration', permission: 'invoices:view', translationKey: 'nav.invoices' },
          { id: 'payments', name: 'Payment Transactions', href: '/payments', icon: CreditCard, group: 'Administration', permission: 'payments:view', translationKey: 'nav.payments' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Administration', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' }
        ];

      case 'hospital_manager':
        return [
          { id: 'dashboard', name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          QUEUE_NAV_ITEM,
          { id: 'admissions', name: 'Inpatient Admissions', href: '/admissions', icon: Bed, group: 'Clinical Services', permission: 'admissions:view', translationKey: 'nav.admissions' },
          { id: 'beds', name: 'Ward & Bed Management', href: '/beds', icon: Bed, group: 'Clinical Services', permission: 'beds:view', translationKey: 'nav.beds' },
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Rosters', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' },
          { id: 'departments_admin', name: 'Hospital Departments', href: '/departments-admin', icon: Building2, group: 'Administration', permission: 'admin:departments', translationKey: 'nav.departments' },
          INSTITUTIONAL_AFFAIRS_ITEM,
          { id: 'reports', name: 'Operational Analytics', href: '/reports', icon: BarChart2, group: 'Administration', permission: 'reports:view', translationKey: 'nav.reports' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Administration', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' }
        ];

      case 'admin':
        return [
          { id: 'dashboard', name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          QUEUE_NAV_ITEM,
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Rosters', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' },
          { id: 'departments_admin', name: 'Hospital Departments', href: '/departments-admin', icon: Building2, group: 'Administration', permission: 'admin:departments', translationKey: 'nav.departments' },
          { id: 'services_admin', name: 'Clinical Services', href: '/services-admin', icon: Package, group: 'Administration', permission: 'admin:departments', translationKey: 'nav.services' },
          INSTITUTIONAL_AFFAIRS_ITEM,
          { id: 'reports', name: 'Operational Analytics', href: '/reports', icon: BarChart2, group: 'Administration', permission: 'reports:view', translationKey: 'nav.reports' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Administration', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' },
          ...allUserMgmtItems
        ];

      case 'super_admin':
        return [
          { id: 'dashboard', name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.dashboard' },
          QUEUE_NAV_ITEM,
          QR_SCANNER_NAV_ITEM,
          { id: 'shifts', name: 'Staff Shifts & Rosters', href: '/shifts', icon: Clock, group: 'Administration', translationKey: 'nav.shifts' },
          { id: 'departments_admin', name: 'Hospital Departments', href: '/departments-admin', icon: Building2, group: 'Administration', permission: 'admin:departments', translationKey: 'nav.departments' },
          { id: 'services_admin', name: 'Clinical Services', href: '/services-admin', icon: Package, group: 'Administration', permission: 'admin:departments', translationKey: 'nav.services' },
          INSTITUTIONAL_AFFAIRS_ITEM,
          { id: 'reports', name: 'Operational Analytics', href: '/reports', icon: BarChart2, group: 'Administration', permission: 'reports:view', translationKey: 'nav.reports' },
          { id: 'finance_reports', name: 'Financial Reports', href: '/finance-reports', icon: BarChart2, group: 'Administration', permission: 'finance_reports:view', translationKey: 'nav.finance_reports' },
          ...allUserMgmtItems,
          { id: 'audit', name: 'Audit Trail & Security', href: '/audit', icon: Shield, group: 'System Management', permission: 'audit:view', translationKey: 'nav.audit' },
          { id: 'qr_audit', name: 'Patient QR & Safety Audit', href: '/admin/qr-audit', icon: ShieldCheck, group: 'System Management', translationKey: 'nav.qr_audit' }
        ];

      case 'patient':
      default:
        return [
          { id: 'patient_portal', name: 'Dashboard', href: '/patient-portal', icon: LayoutDashboard, group: 'Main', translationKey: 'nav.patient_portal' },
          { id: 'appointments', name: 'Appointments Schedule', href: '/appointments', icon: Calendar, group: 'Main', permission: 'appointments:view', translationKey: 'nav.appointments' },
          { id: 'prescriptions', name: 'Prescriptions', href: '/prescriptions', icon: Pill, group: 'Medical Services', permission: 'prescriptions:view', translationKey: 'nav.prescriptions' },
          { id: 'invoices', name: 'Patient Invoices', href: '/invoices', icon: FileText, group: 'Administration', permission: 'invoices:view', translationKey: 'nav.invoices' }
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
    'super_admin', 'admin', 'hospital_manager', 'receptionist',
    'doctor', 'nurse', 'lab_technician', 'pharmacist', 'cashier'
  ].includes(user.role);

  const navItems = getNavigationByRole(user?.role || 'patient').filter(item => {
    if (!item.permission) return true;
    return can(item.permission);
  });

  const isCollapsed = sidebarCollapsed && !sidebarHovered;

  const groupedNavItems = React.useMemo(() => {
    const order = ['Main', 'Clinical Services', 'Medical Services', 'Administration', 'System Management'];
    const groups: Array<{ group: string; items: NavItem[] }> = [];
    const map = new Map<string, NavItem[]>();
    for (const item of navItems) {
      const g = item.group || 'Main';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(item);
    }
    for (const g of order) {
      const list = map.get(g);
      if (list && list.length > 0) {
        groups.push({ group: g, items: list });
        map.delete(g);
      }
    }
    map.forEach((list, g) => {
      if (list.length > 0) groups.push({ group: g, items: list });
    });
    return groups;
  }, [navItems]);

  const breadcrumbTrail = React.useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const labelMap: Record<string, string> = {
      dashboard: 'Dashboard',
      patients: 'Patients',
      doctors: 'Medical Doctors',
      appointments: 'Appointments',
      vitals: 'Vital Signs',
      prescriptions: 'Prescriptions',
      'lab-tests': 'Laboratory',
      'lab-dashboard': 'Laboratory Dashboard',
      admissions: 'Inpatient (IPD)',
      beds: 'Beds & Wards',
      invoices: 'Billing & Invoices',
      payments: 'Payments',
      reception: 'Reception',
      'reception-workflow': 'Reception & Intake',
      triage: 'Triage Desk',
      nurse: 'Triage & Nursing',
      doctor: 'Doctor Dashboard',
      consultation: 'Doctor Consultation',
      pharmacy: 'Pharmacy',
      medicines: 'Medicines',
      inventory: 'Inventory',
      cashier: 'Cashier',
      'cashier-workflow': 'Cashier POS',
      'finance-reports': 'Financial Reports',
      reports: 'Analytics & Reports',
      insurance: 'Insurance',
      shifts: 'Staff Shifts',
      'departments-admin': 'Departments',
      'services-admin': 'Clinical Services',
      'queue-management': 'Patient Queue',
      'qr-scanner': 'QR Scanner',
      admin: 'System Management',
      users: 'User Management',
      roles: 'Roles & Permissions',
      'qr-audit': 'QR Safety Audit',
      audit: 'Security Audit Logs',
      board: 'Institutional Affairs',
      'birth-certificates': 'Birth Records',
      'death-certificates': 'Death Records',
      scholarships: 'Medical Scholarships',
      specializations: 'Clinical Specializations',
      training: 'Training & Development',
      members: 'Board Members',
      meetings: 'Board Meetings',
      'patient-portal': 'Patient Portal',
    };
    if (segments.length === 0) return [{ label: 'Dashboard', path: '/' }];
    return segments.map((seg, idx) => ({
      label: labelMap[seg] || seg.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      path: '/' + segments.slice(0, idx + 1).join('/')
    }));
  }, [location.pathname]);

  const renderNavLinks = (isDrawer = false) => {
    return (
      <nav className="px-3 py-2 space-y-4">
        {groupedNavItems.map(({ group, items }) => (
          <div key={group} className="space-y-1">
            {(!isCollapsed || isDrawer) ? (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/55 select-none">
                {group}
              </div>
            ) : (
              <div className="mx-2 my-1.5 h-px bg-white/15" />
            )}

            {items.map(item => {
              const Icon = item.icon;
              const hasChildren = !!(item.children && item.children.length > 0);

              if (hasChildren && item.children) {
                const visibleChildren = item.children.filter(child => !child.permission || can(child.permission));
                if (visibleChildren.length === 0) return null;

                const hasActiveChild = visibleChildren.some(
                  child => location.pathname === child.href || (child.href !== '/' && location.pathname.startsWith(child.href))
                );
                const isExpanded = !!expandedMenus[item.id];

                return (
                  <div key={item.id} className="relative group">
                    <button
                      type="button"
                      onClick={() => setExpandedMenus(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                      aria-expanded={isExpanded}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer ${
                        hasActiveChild
                          ? 'bg-[#0D9488] text-white shadow-sm'
                          : 'text-white/85 hover:text-white hover:bg-[#173E5B]'
                      }`}
                      title={isCollapsed && !isDrawer ? item.name : undefined}
                    >
                      <Icon className="w-4 h-4 shrink-0 text-white transition-transform group-hover:scale-105" />
                      {(!isCollapsed || isDrawer) && (
                        <>
                          <span className="truncate flex-1 text-left">{item.name}</span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white/15 text-white">
                            {visibleChildren.length}
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-white/80 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-white' : ''}`} />
                        </>
                      )}
                    </button>

                    {/* Nested Submenus (Expanded Desktop Sidebar or Mobile Drawer) */}
                    {isExpanded && (!isCollapsed || isDrawer) && (
                      <div className="mt-1 ml-3.5 pl-2.5 border-l border-white/20 space-y-1">
                        {visibleChildren.map(child => {
                          const ChildIcon = child.icon;
                          const isChildActive = location.pathname === child.href || (child.href !== '/' && location.pathname.startsWith(child.href));
                          return (
                            <Link
                              key={child.id}
                              to={child.href}
                              onClick={() => isDrawer && setSidebarOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl font-medium text-[11px] transition-all cursor-pointer ${
                                isChildActive
                                  ? 'bg-[#0D9488] text-white font-semibold shadow-2xs'
                                  : 'text-white/80 hover:text-white hover:bg-[#173E5B]'
                              }`}
                            >
                              <ChildIcon className="w-3.5 h-3.5 shrink-0 text-white" />
                              <span className="truncate">{child.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}

                    {/* Hover Flyout Submenu when Desktop Sidebar is Collapsed */}
                    {isCollapsed && !isDrawer && (
                      <div className="hidden group-hover:flex flex-col absolute left-full top-0 ml-2 w-60 p-2 bg-[#123B5D] text-white rounded-2xl shadow-2xl border border-[#173E5B] z-50 space-y-1">
                        <div className="px-2.5 py-1.5 text-[11px] font-bold text-white border-b border-white/15 mb-0.5">
                          {item.name}
                        </div>
                        {visibleChildren.map(child => {
                          const ChildIcon = child.icon;
                          const isChildActive = location.pathname === child.href || (child.href !== '/' && location.pathname.startsWith(child.href));
                          return (
                            <Link
                              key={child.id}
                              to={child.href}
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                isChildActive
                                  ? 'bg-[#0D9488] text-white'
                                  : 'text-white/85 hover:text-white hover:bg-[#173E5B]'
                              }`}
                            >
                              <ChildIcon className="w-3.5 h-3.5 shrink-0 text-white" />
                              <span className="truncate">{child.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const isActive = location.pathname === item.href || (item.href !== '/' && location.pathname.startsWith(item.href));
              const badgeCount = getWorkloadBadge(item.id, item.href);

              return (
                <Link
                  key={item.id}
                  to={item.href}
                  onClick={() => isDrawer && setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs transition-all relative group cursor-pointer ${
                    isActive
                      ? 'bg-[#0D9488] text-white shadow-sm'
                      : 'text-white/85 hover:text-white hover:bg-[#173E5B]'
                  }`}
                  title={isCollapsed && !isDrawer ? item.name : undefined}
                >
                  <Icon className="w-4 h-4 shrink-0 text-white transition-transform group-hover:scale-105" />
                  {(!isCollapsed || isDrawer) && (
                    <span className="truncate">{item.name}</span>
                  )}
                  {badgeCount !== null && (
                    <span className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      isActive
                        ? 'bg-white text-[#123B5D]'
                        : 'bg-[#0D9488] text-white'
                    }`}>
                      {badgeCount}
                    </span>
                  )}

                  {/* Collapsed Tooltip */}
                  {isCollapsed && !isDrawer && (
                    <div className="hidden group-hover:flex absolute left-full ml-3 px-3 py-1.5 bg-[#173E5B] text-white text-xs font-bold rounded-xl shadow-2xl border border-white/15 whitespace-nowrap z-50 pointer-events-none items-center gap-2">
                      <span>{item.name}</span>
                      {badgeCount !== null && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#0D9488] text-white font-mono">
                          {badgeCount}
                        </span>
                      )}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    );
  };

  return (
    <>
      {/* ── DESKTOP COLLAPSIBLE SIDEBAR (>= lg) (#123B5D Navy + #0D9488 Teal Active) ── */}
      <aside
        onMouseEnter={() => sidebarCollapsed && setSidebarHovered(true)}
        onMouseLeave={() => sidebarCollapsed && setSidebarHovered(false)}
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-50 bg-[#123B5D] text-white border-r border-[#173E5B] shadow-lg transition-all duration-300 select-none ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <Link to="/" className="flex items-center gap-3 min-w-0 group">
            <div className="w-9 h-9 rounded-xl bg-[#0D9488] flex items-center justify-center text-white font-black text-xs shadow-sm group-hover:scale-105 transition-transform shrink-0">
              HMS
            </div>
            {!isCollapsed && (
              <div className="min-w-0 leading-tight">
                <span className="block font-bold text-xs text-white truncate">
                  AKEH-HMS
                </span>
                <span className="block text-[10px] font-medium text-teal-200 truncate">
                  {language === 'am' ? 'ዓለም ከተማ ሆስፒታል' : 'Alem Ketema Enat General Hospital'}
                </span>
              </div>
            )}
          </Link>
        </div>

        {/* Scrollable Navigation List */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-2">
          {renderNavLinks(false)}
        </div>

        {/* Sidebar Bottom User Profile & Collapse Section */}
        <div className="p-3 border-t border-white/10 bg-[#173E5B]/60 space-y-2 shrink-0">
          <div className={`flex items-center gap-2.5 ${isCollapsed ? 'justify-center' : 'px-1.5 py-1'}`}>
            <ProfileAvatar
              userId={user?.id || 0}
              hasPhoto={!!user?.profilePhotoUpdatedAt}
              photoVersion={user?.profilePhotoUpdatedAt}
              initials={(user?.firstName?.[0] || 'U').toUpperCase()}
              className="w-8 h-8 rounded-xl bg-[#0D9488] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs"
            />
            {!isCollapsed && (
              <div className="min-w-0 flex-1 leading-tight">
                <span className="block text-xs font-bold text-white truncate">
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="block text-[10px] text-teal-200 font-semibold truncate">
                  {formatRoleName(user?.role)}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(prev => !prev)}
            className="w-full flex items-center justify-center gap-2 p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer text-xs font-semibold"
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span className="truncate">{language === 'am' ? 'ማሳነሻ' : 'Collapse Sidebar'}</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ── MAIN WORKSPACE WRAPPER (Navbar + Page Content) ──────────── */}
      <div className={`flex-1 flex flex-col transition-all duration-300 min-w-0 ${
        isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
      }`}>
      {/* ── CLEAN WHITE TOP NAVBAR (#FFFFFF) ───────────────────────── */}
      <header className="sticky top-0 z-40 h-14 sm:h-16 px-3 sm:px-6 bg-white dark:bg-navy-950 border-b border-[#E2E8F0] dark:border-navy-800 shadow-sm transition-all duration-300">
        <div className="h-full flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Sidebar Toggle, Breadcrumb & Global Search */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center w-9 h-9 rounded-xl bg-[#F4F7FA] hover:bg-[#EAF2F8] border border-[#E2E8F0] text-[#123B5D] transition cursor-pointer shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed(prev => !prev)}
              className="hidden lg:flex items-center justify-center w-9 h-9 rounded-xl bg-[#F4F7FA] dark:bg-navy-900 hover:bg-[#EAF2F8] dark:hover:bg-navy-800 border border-[#E2E8F0] dark:border-navy-700 text-[#123B5D] dark:text-slate-200 transition cursor-pointer shrink-0"
              aria-label="Toggle Sidebar"
              title="Toggle Sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Mobile Logo Brand */}
            <Link to="/" className="lg:hidden flex items-center gap-2 select-none shrink-0">
              <div className="w-8 h-8 rounded-xl bg-[#123B5D] flex items-center justify-center text-white font-black text-xs shadow-xs shrink-0">
                AKEH
              </div>
              <span className="hidden min-[380px]:inline-block font-bold text-xs text-[#123B5D] dark:text-white truncate max-w-[90px] sm:max-w-none">
                Alem Ketema
              </span>
            </Link>

            {/* Breadcrumb Navigation (>= md) */}
            <nav aria-label="Breadcrumb" className="hidden xl:flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400 truncate max-w-xs">
              <Link to="/" className="hover:text-[#123B5D] dark:hover:text-white transition-colors">
                AKEH
              </Link>
              {breadcrumbTrail.map((crumb, idx) => (
                <React.Fragment key={crumb.path}>
                  <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                  <span className={idx === breadcrumbTrail.length - 1 ? 'font-bold text-[#123B5D] dark:text-white truncate' : 'truncate'}>
                    {crumb.label}
                  </span>
                </React.Fragment>
              ))}
            </nav>

            {/* Desktop Patient Search & QR Scanner Pill (>= sm) */}
            <div className="hidden sm:flex items-center rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-[#F4F7FA] dark:bg-navy-900 p-0.5 hover:border-[#0D9488] transition">
              <button
                type="button"
                onClick={() => setQuickSearchOpen(true)}
                className="flex items-center gap-2 px-2.5 py-1 text-[#64748B] dark:text-slate-300 hover:text-[#123B5D] dark:hover:text-white text-xs transition rounded-lg cursor-pointer"
                title="Search patient by Name, Phone, or MRN (Ctrl + K)"
              >
                <Search className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                <span className="truncate max-w-[120px] sm:max-w-[160px] font-medium">
                  {language === 'am' ? 'ታካሚ ፈልግ...' : 'Search patient...'}
                </span>
                <kbd className="hidden md:inline-block font-mono text-[10px] bg-white dark:bg-navy-800 px-1.5 py-0.5 rounded border border-[#E2E8F0] dark:border-navy-700 text-[#64748B]">
                  Ctrl+K
                </kbd>
              </button>

              {canScanPatientQr && (
                <>
                  <div className="h-4 w-px bg-[#E2E8F0] dark:bg-navy-700 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setPatientScannerOpen(true)}
                    className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#0D9488] hover:bg-[#EAF2F8] dark:hover:bg-teal-950/40 rounded-lg transition cursor-pointer"
                    title="Scan Patient QR Wristband"
                  >
                    <Scan className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Scan QR</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Search Button (< sm) */}
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              className="sm:hidden flex items-center justify-center w-8 h-8 rounded-xl border border-[#E2E8F0] dark:border-navy-700 bg-[#F4F7FA] dark:bg-navy-900 text-[#123B5D] dark:text-cyan-400 hover:bg-[#EAF2F8] transition cursor-pointer shrink-0"
              title="Search patient"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Authoritative Duty Status Pill (>= md) */}
            {['doctor', 'nurse', 'lab_technician', 'pharmacist', 'cashier'].includes(user?.role || '') && (
              <button
                type="button"
                onClick={() => setDutyModalOpen(true)}
                className={`hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer shrink-0 ${
                  dutyStatus?.isOnDuty
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-[#16A34A] dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-[#F4F7FA] dark:bg-navy-800 text-[#64748B] dark:text-slate-400 border-[#E2E8F0] dark:border-navy-700'
                }`}
                title="Click to view duty details and clock in / out"
              >
                <span className={`w-2 h-2 rounded-full ${dutyStatus?.isOnDuty ? 'bg-[#16A34A] animate-pulse' : 'bg-[#94A3B8]'}`} />
                <span>
                  {dutyStatus?.isOnDuty
                    ? (dutyStatus?.shiftLabel || 'On Duty')
                    : (language === 'am' ? 'ተረኛ አይደለም' : 'Off Duty')}
                </span>
              </button>
            )}

            {/* Network & Offline Synchronization Status */}
            <NetworkSyncStatus />

            {/* Theme Customizer */}
            <div className="relative shrink-0" data-theme-panel>
              <button
                type="button"
                onClick={() => setThemeOpen(!themeOpen)}
                className={`h-8 w-8 sm:h-9 sm:w-9 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 border ${
                  themeOpen
                    ? 'bg-[#EAF2F8] dark:bg-cyan-500/15 border-[#2563EB]/40 text-[#123B5D] dark:text-cyan-300'
                    : 'bg-[#F4F7FA] dark:bg-navy-900 hover:bg-[#EAF2F8] dark:hover:bg-navy-800 border-[#E2E8F0] dark:border-navy-700 text-[#123B5D] dark:text-cyan-400'
                }`}
                title="Customize Theme Accent & Appearance"
                aria-label="Customize Theme Accent & Appearance"
              >
                <Palette className="w-4 h-4" />
              </button>

              {themeOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#0a1329] rounded-2xl shadow-xl border border-[#E2E8F0] dark:border-cyan-500/30 p-4 z-[90] text-[#1E293B] dark:text-white">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0] dark:border-navy-800 mb-3">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-[#0D9488]" /> Theme Appearance
                    </span>
                    <button
                      type="button"
                      onClick={resetTheme}
                      className="text-[11px] font-semibold text-[#64748B] hover:text-[#123B5D] dark:text-slate-400 dark:hover:text-cyan-400 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-2 rounded-xl bg-[#F4F7FA] dark:bg-navy-950/60 border border-[#E2E8F0] dark:border-navy-800">
                      <div className="flex items-center gap-2">
                        {isDark ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-[#F59E0B]" />}
                        <span className="text-xs font-bold">
                          {isDark ? 'Dark Mode' : 'Enterprise Light'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsDark(!isDark)}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold border border-[#E2E8F0] dark:border-navy-700 bg-white dark:bg-navy-900 hover:bg-[#EAF2F8] transition cursor-pointer flex items-center gap-1.5"
                      >
                        {isDark ? (
                          <>
                            <Sun className="w-3.5 h-3.5 text-amber-500" />
                            <span>Switch Light</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-3.5 h-3.5 text-[#123B5D]" />
                            <span>Switch Dark</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs text-[#64748B] dark:text-slate-300 font-medium">Color Hue</span>
                        <span className="text-xs font-mono font-bold text-[#0D9488]">{Math.round(hue)}°</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="360"
                        value={hue}
                        onChange={(e) => setHue(parseInt(e.target.value))}
                        className="w-full h-2 bg-[#E2E8F0] dark:bg-navy-800 rounded-lg appearance-none cursor-pointer accent-[#0D9488]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs text-[#64748B] dark:text-slate-300 font-medium">Saturation</span>
                        <span className="text-xs font-mono font-bold text-[#0D9488]">{Math.round(saturation)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={saturation}
                        onChange={(e) => setSaturation(parseInt(e.target.value))}
                        className="w-full h-2 bg-[#E2E8F0] dark:bg-navy-800 rounded-lg appearance-none cursor-pointer accent-[#0D9488]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative shrink-0" data-notif-panel>
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className={`relative h-8 w-8 sm:h-9 sm:w-9 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 border ${
                  notifOpen
                    ? 'bg-[#EAF2F8] dark:bg-cyan-500/15 border-[#2563EB]/40 text-[#123B5D] dark:text-cyan-300'
                    : 'bg-[#F4F7FA] dark:bg-navy-900 hover:bg-[#EAF2F8] dark:hover:bg-navy-800 border-[#E2E8F0] dark:border-navy-700 text-[#123B5D] dark:text-slate-200'
                }`}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#DC2626] text-white text-[10px] rounded-full flex items-center justify-center font-bold leading-none">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#0a1329] rounded-2xl shadow-xl border border-[#E2E8F0] dark:border-cyan-500/30 z-[90] overflow-hidden text-[#1E293B] dark:text-white">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] dark:border-navy-800 bg-[#F4F7FA] dark:bg-navy-900/60">
                    <span className="text-xs font-bold text-[#123B5D] dark:text-white">Notifications</span>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-[11px] font-semibold text-[#0D9488] hover:underline cursor-pointer">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-navy-800/80">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-slate-400 text-center py-6">No notifications</p>
                    ) : (
                      notifications.map(n => (
                        <div key={n.id} className={`p-3 text-xs ${!n.is_read ? 'bg-[#EAF2F8]/60 dark:bg-cyan-950/30' : ''}`}>
                          <p className="font-bold text-[#1E293B] dark:text-white">{n.title}</p>
                          <p className="text-[#64748B] dark:text-slate-300 mt-0.5 line-clamp-2">{n.message}</p>
                          <span className="text-[10px] text-[#94A3B8] mt-1 block">{new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Pill & Dropdown */}
            <div className="relative shrink-0" data-settings-panel>
              <button
                type="button"
                onClick={() => setSettingsOpen(prev => !prev)}
                className={`flex items-center gap-2 pl-1.5 pr-2 sm:pr-3 h-9 rounded-xl border transition cursor-pointer shrink-0 ${
                  settingsOpen
                    ? 'bg-[#EAF2F8] dark:bg-cyan-500/15 border-[#0D9488] text-[#123B5D] dark:text-white'
                    : 'bg-[#F4F7FA] dark:bg-navy-900 hover:bg-[#EAF2F8] dark:hover:bg-navy-800 border-[#E2E8F0] dark:border-navy-700 text-[#1E293B] dark:text-white'
                }`}
                title="Account & Settings"
                aria-label="Account Settings"
              >
                <ProfileAvatar
                  userId={user?.id || 0}
                  hasPhoto={!!user?.profilePhotoUpdatedAt}
                  photoVersion={user?.profilePhotoUpdatedAt}
                  initials={(user?.firstName?.[0] || 'U').toUpperCase()}
                  className="w-6 h-6 rounded-lg bg-[#123B5D] text-white flex items-center justify-center font-bold text-[11px] shrink-0"
                />
                <div className="hidden lg:block text-left leading-tight min-w-0">
                  <span className="block text-xs font-bold text-[#1E293B] dark:text-white truncate max-w-[110px]">
                    {user?.firstName} {user?.lastName}
                  </span>
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-[#0D9488]">
                    {formatRoleName(user?.role)}
                  </span>
                </div>
                <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-[#64748B] transition-transform duration-200 ${settingsOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Settings & Profile Dropdown Popover */}
              {settingsOpen && (
                <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#0a1329] border border-[#E2E8F0] dark:border-cyan-500/30 rounded-2xl shadow-xl p-2 z-[90] text-[#1E293B] dark:text-white">
                  <div className="px-3 py-2.5 border-b border-[#E2E8F0] dark:border-navy-800 mb-1">
                    <p className="text-xs font-bold truncate">{user?.firstName} {user?.lastName}</p>
                    <p className="text-[10px] text-[#64748B] dark:text-cyan-400/80 truncate">{user?.email}</p>
                    <span className={`mt-1.5 text-[9px] px-2 py-0.5 rounded-full font-bold uppercase inline-block ${getRoleColor(user?.role || 'patient')}`}>
                      {formatRoleName(user?.role)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); navigate(getDashboardRouteForRole(user?.role)); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[#EAF2F8] dark:hover:bg-navy-800/80 text-left cursor-pointer transition-colors"
                  >
                    <User className="w-4 h-4 text-[#123B5D] dark:text-cyan-400 shrink-0" />
                    <span>Dashboard & Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setDutyModalOpen(true); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[#EAF2F8] dark:hover:bg-navy-800/80 text-left cursor-pointer transition-colors"
                  >
                    <Clock className="w-4 h-4 text-[#0D9488] shrink-0" />
                    <span>{language === 'am' ? 'የተረኝነት ሁኔታ' : 'Duty Clock In / Out'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setPrinterModalOpen(true); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[#EAF2F8] dark:hover:bg-navy-800/80 text-left cursor-pointer transition-colors"
                  >
                    <Printer className="w-4 h-4 text-[#2563EB] dark:text-cyan-400 shrink-0" />
                    <span>{language === 'am' ? 'የፕሪንተር ማስተካከያ' : 'Thermal Printer Setup'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setShortcutsOpen(true); }}
                    className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[#EAF2F8] dark:hover:bg-navy-800/80 text-left cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Keyboard className="w-4 h-4 text-[#0D9488] shrink-0" />
                      <span>Keyboard Shortcuts</span>
                    </span>
                    <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F4F7FA] dark:bg-navy-800 border border-[#E2E8F0] dark:border-navy-700 text-[#64748B]">?</kbd>
                  </button>

                  <div className="h-px bg-[#E2E8F0] dark:bg-navy-800/80 my-1" />

                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); logout(); navigate('/login'); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#DC2626] hover:bg-red-50 dark:hover:bg-rose-950/40 text-left cursor-pointer transition-colors"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>{language === 'am' ? 'ውጣ' : 'Sign Out'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── MOBILE SLIDE-OVER NAVIGATION DRAWER (< lg) (#123B5D) ──────── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[95] lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
            onClick={() => setSidebarOpen(false)}
          />

          <div className="relative w-72 max-w-[85vw] bg-[#123B5D] text-white h-full flex flex-col shadow-2xl border-r border-[#173E5B] z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0D9488] flex items-center justify-center text-white font-black text-xs shadow-xs">
                  AKEH
                </div>
                <span className="font-bold text-sm text-white truncate">
                  {language === 'am' ? 'ዓለም ከተማ ሆስፒታል' : 'Alem Ketema Enat'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg text-white/75 hover:text-white cursor-pointer"
                aria-label="Close Navigation Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-3 border-b border-white/10 bg-[#173E5B]/70 flex items-center gap-3 shrink-0">
              <ProfileAvatar
                userId={user?.id || 0}
                hasPhoto={!!user?.profilePhotoUpdatedAt}
                photoVersion={user?.profilePhotoUpdatedAt}
                initials={(user?.firstName?.[0] || 'U').toUpperCase()}
                className="w-9 h-9 rounded-xl bg-[#0D9488] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs"
              />
              <div className="min-w-0 flex-1 leading-tight">
                <span className="block text-xs font-bold text-white truncate">
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="block text-[10px] text-teal-200 font-semibold uppercase tracking-wider truncate">
                  {formatRoleName(user?.role)}
                </span>
              </div>
            </div>

            <div className="p-3 border-b border-white/10 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => { setSidebarOpen(false); setQuickSearchOpen(true); }}
                className="flex-1 py-2 px-3 bg-[#173E5B] hover:bg-white/15 rounded-xl text-xs font-semibold text-white border border-white/15 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Search className="w-3.5 h-3.5 text-teal-300" />
                <span>Search</span>
              </button>
              {canScanPatientQr && (
                <button
                  type="button"
                  onClick={() => { setSidebarOpen(false); setPatientScannerOpen(true); }}
                  className="flex-1 py-2 px-3 bg-[#0D9488] hover:bg-[#0f766e] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Scan QR</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto py-2">
              {renderNavLinks(true)}
            </div>

            <div className="p-3 border-t border-white/10 bg-[#173E5B]/50 space-y-2 shrink-0">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/90 font-semibold flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-teal-300" />
                  <span>Appearance</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsDark(!isDark)}
                  className="px-2.5 py-1 rounded-lg bg-[#123B5D] border border-white/20 text-xs font-bold flex items-center gap-1.5 text-white cursor-pointer"
                >
                  {isDark ? <><Sun className="w-3.5 h-3.5 text-amber-300" /><span>Light</span></> : <><Moon className="w-3.5 h-3.5 text-teal-200" /><span>Dark</span></>}
                </button>
              </div>
              <button
                type="button"
                onClick={() => { setSidebarOpen(false); setPrinterModalOpen(true); }}
                className="w-full py-1.5 px-3 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5 text-teal-300" />
                <span>Thermal Printer Setup</span>
              </button>
              <button
                type="button"
                onClick={() => { setSidebarOpen(false); logout(); navigate('/login'); }}
                className="w-full py-2 px-3 rounded-xl bg-[#DC2626]/90 hover:bg-[#DC2626] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{language === 'am' ? 'ውጣ' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MAIN CONTENT ───────────────────────────────────────────── */}
      <div className="flex-1 min-w-0">
        {children}
      </div>
      </div>

      {/* ── Universal Modals ────────────────────────────────────────── */}
      <PatientQuickSearchModal
        isOpen={quickSearchOpen}
        onClose={() => setQuickSearchOpen(false)}
      />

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

      {/* ── KEYBOARD SHORTCUTS HELP MODAL (Rule 2: Universal Usability) ── */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-navy-900 border border-[#E2E8F0] dark:border-navy-700 shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 bg-[#123B5D] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-5 h-5 text-teal-300" />
                <h3 id="shortcuts-title" className="text-sm sm:text-base font-bold">
                  Keyboard Shortcuts &amp; Quick Navigation
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts dialog"
                className="p-1 rounded-lg text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              {[
                { keys: 'Ctrl + K', desc: 'Open Global Patient Search (Name, Phone, MRN)' },
                { keys: 'Alt + Q', desc: 'Open Patient QR & Wristband Scanner' },
                { keys: '?', desc: 'Show or Hide Keyboard Shortcuts' },
                { keys: 'Esc', desc: 'Close Active Modal, Drawer, or Dropdown' },
              ].map((s) => (
                <div key={s.keys} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F4F7FA] dark:bg-navy-950 border border-[#E2E8F0] dark:border-navy-800">
                  <span className="text-[#1E293B] dark:text-slate-200 font-medium">{s.desc}</span>
                  <kbd className="font-mono text-[11px] font-bold px-2 py-1 rounded-lg bg-white dark:bg-navy-800 border border-[#E2E8F0] dark:border-navy-700 text-[#123B5D] dark:text-cyan-300 shrink-0">
                    {s.keys}
                  </kbd>
                </div>
              ))}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default GlobalNavigation;
