import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRoleAccess } from '../hooks/useRoleAccess';

let mockRole = 'receptionist';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, email: `${mockRole}@hospital.com`, role: mockRole },
  }),
}));

describe('Frontend Role Permission Controls (useRoleAccess)', () => {
  it('allows receptionist to view administrative Visit History and register patients, but hides clinical records & OPD assignments', () => {
    mockRole = 'receptionist';
    const { result } = renderHook(() => useRoleAccess());
    expect(result.current.can('visit_history:view')).toBe(true);
    expect(result.current.can('patients:create')).toBe(true);
    expect(result.current.can('clinical_records:view')).toBe(false);
    expect(result.current.can('opd_coordinator:assign')).toBe(false);
    expect(result.current.can('prescriptions:create')).toBe(false);
  });

  it('allows opd_coordinator to view OPD dashboard and assign doctors, but blocks clinical records & doctor creation', () => {
    mockRole = 'opd_coordinator';
    const { result } = renderHook(() => useRoleAccess());
    expect(result.current.can('opd_coordinator:view')).toBe(true);
    expect(result.current.can('opd_coordinator:assign')).toBe(true);
    expect(result.current.can('clinical_records:view')).toBe(false);
    expect(result.current.can('doctors:create')).toBe(false);
    expect(result.current.can('prescriptions:create')).toBe(false);
  });

  it('allows doctor to view clinical records & create prescriptions, but blocks deleting patients or cashier actions', () => {
    mockRole = 'doctor';
    const { result } = renderHook(() => useRoleAccess());
    expect(result.current.can('clinical_records:view')).toBe(true);
    expect(result.current.can('prescriptions:create')).toBe(true);
    expect(result.current.can('patients:delete')).toBe(false);
    expect(result.current.can('invoices:payment')).toBe(false);
  });
});
