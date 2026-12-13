/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        navy: {
          50: '#f0f5fa',
          100: '#eaf2f8',
          200: '#c8dceb',
          300: '#9bc0db',
          400: '#5e96bf',
          500: '#2e6f9e',
          600: '#1f547d',
          700: '#173E5B',
          750: '#173E5B',
          800: '#123B5D',
          850: '#0f314e',
          900: '#0d2942',
          950: '#091f33',
        },
        healthcare: {
          navy: '#123B5D',
          navyDark: '#173E5B',
          teal: '#0D9488',
          blue: '#2563EB',
          bg: '#F4F7FA',
          card: '#FFFFFF',
          hover: '#EAF2F8',
          border: '#E2E8F0',
          text: '#1E293B',
          textSecondary: '#64748B',
          textMuted: '#94A3B8',
          success: '#16A34A',
          warning: '#F59E0B',
          danger: '#DC2626',
          pending: '#D97706',
        },
        blue: {
          50: "hsl(var(--blue-50) / <alpha-value>)",
          100: "hsl(var(--blue-100) / <alpha-value>)",
          200: "hsl(var(--blue-200) / <alpha-value>)",
          300: "hsl(var(--blue-300) / <alpha-value>)",
          400: "hsl(var(--blue-400) / <alpha-value>)",
          500: "hsl(var(--blue-500) / <alpha-value>)",
          600: "hsl(var(--blue-600) / <alpha-value>)",
          700: "hsl(var(--blue-700) / <alpha-value>)",
          800: "hsl(var(--blue-800) / <alpha-value>)",
          900: "hsl(var(--blue-900) / <alpha-value>)",
        },
        gray: {
          750: "#262f40",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        error: {
          DEFAULT: "hsl(var(--error))",
          foreground: "hsl(var(--error-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
}
