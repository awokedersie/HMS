import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import { HOSPITAL_LOGO_SRC } from '../components/HospitalLogo';
import { LanguageProvider } from '../contexts/LanguageContext';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    login: vi.fn(),
    user: null,
    isAuthenticated: false,
    loading: false,
    logout: vi.fn(),
  }),
}));

vi.mock('../contexts/ToastContext', () => ({
  useToast: () => ({
    showToast: vi.fn(),
  }),
}));

vi.mock('../components/AIChatbot', () => ({
  default: () => null,
}));

describe('Consistent Hospital Logo Branding', () => {
  it('renders the canonical hospital emblem in PublicLayout navbar and footer instead of building photo', () => {
    render(
      <LanguageProvider>
        <MemoryRouter initialEntries={['/home']}>
          <PublicLayout>
            <div>Landing Content</div>
          </PublicLayout>
        </MemoryRouter>
      </LanguageProvider>
    );

    const logos = screen.getAllByAltText('Alem Ketema Enat Hospital Logo') as HTMLImageElement[];
    expect(logos.length).toBe(2);
    logos.forEach(img => {
      expect(img.getAttribute('src')).toBe(HOSPITAL_LOGO_SRC);
      expect(img.getAttribute('src')).not.toBe('/images/hospital.jpg.webp');
    });
  });

  it('renders the canonical hospital emblem on LoginPage and RegisterPage', () => {
    const { unmount } = render(
      <LanguageProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </LanguageProvider>
    );

    const loginLogo = screen.getByAltText('Alem Ketema Enat Hospital Logo');
    expect(loginLogo).toHaveAttribute('src', HOSPITAL_LOGO_SRC);
    unmount();

    render(
      <LanguageProvider>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </LanguageProvider>
    );

    const registerLogo = screen.getByAltText('Alem Ketema Enat Hospital Logo');
    expect(registerLogo).toHaveAttribute('src', HOSPITAL_LOGO_SRC);
  });
});
