/**
 * Shared Role-Based Dashboard Route Map
 * Single source of truth for default landing dashboards across all hospital roles.
 */

export const ROLE_DASHBOARD_ROUTES: Record<string, string> = {
  super_admin: '/dashboard',
  hospital_manager: '/dashboard',
  opd_coordinator: '/opd-dashboard',
  doctor: '/doctor',
  nurse: '/nurse',
  receptionist: '/reception',
  lab_technician: '/lab-dashboard',
  pharmacist: '/pharmacy',
  cashier: '/cashier',
  patient: '/patient-portal',
};

export function getDashboardRouteForRole(role?: string | null): string {
  if (!role) return '/dashboard';
  return ROLE_DASHBOARD_ROUTES[role] || '/dashboard';
}
