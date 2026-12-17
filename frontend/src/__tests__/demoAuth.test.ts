import { describe, expect, it } from 'vitest';
import { attemptDemoLogin, getDemoAuthUser, unlockDemoAccount, updateDemoUserPassword } from '../contexts/AuthContext';

describe('demo auth', () => {
  it('returns a nurse user for the demo credentials', () => {
    const user = getDemoAuthUser('nurse@gmail.com', 'Hospital@2024');

    expect(user).not.toBeNull();
    expect(user?.role).toBe('nurse');
    expect(user?.firstName).toBe('Nurse');
    expect(user?.lastName).toBe('Bethlehem');
  });

  it('allows logging in with an updated demo password and rejects the old one', () => {
    updateDemoUserPassword('reception@hospital.com', 'NewSecure@2026');

    expect(getDemoAuthUser('reception@hospital.com', 'Hospital@2024')).toBeNull();
    const updatedUser = getDemoAuthUser('reception@hospital.com', 'NewSecure@2026');
    expect(updatedUser).not.toBeNull();
    expect(updatedUser?.role).toBe('receptionist');
  });

  it('locks demo account after 5 failed attempts and unlocks cleanly', () => {
    unlockDemoAccount('labtech@hospital.com');

    for (let i = 0; i < 4; i++) {
      expect(() => attemptDemoLogin('labtech@hospital.com', 'WrongPass')).toThrow('Invalid email or password');
    }

    expect(() => attemptDemoLogin('labtech@hospital.com', 'WrongPass')).toThrow(
      'Account locked for 15 minutes due to 5 consecutive failed login attempts.'
    );

    expect(() => attemptDemoLogin('labtech@hospital.com', 'Hospital@2024')).toThrow(
      'Account is temporarily locked due to multiple failed login attempts. Please try again in 15 minute(s).'
    );

    unlockDemoAccount('labtech@hospital.com');
    const user = attemptDemoLogin('labtech@hospital.com', 'Hospital@2024');
    expect(user.role).toBe('lab_technician');
  });
});
