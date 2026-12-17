const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const app = require('../src/server');
const pool = require('../src/config/database');

jest.mock('../src/config/database', () => {
  const mClient = {
    query: jest.fn().mockResolvedValue({ rows: [{ count: 1 }] }),
    release: jest.fn()
  };
  return {
    query: jest.fn().mockResolvedValue({ rows: [{ count: 1 }] }),
    connect: jest.fn().mockResolvedValue(mClient),
    on: jest.fn()
  };
});

const JWT_SECRET = process.env.JWT_SECRET || 'secret';

describe('Auth & Core API Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.query.mockResolvedValue({ rows: [{ count: 1 }] });
  });

  describe('GET /health', () => {
    it('should return 200 OK status', async () => {
      const response = await request(app).get('/health');
      expect(response.statusCode).toBe(200);
      expect(response.body).toHaveProperty('status', 'OK');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('POST /api/auth/login', () => {
    it('should return 400 if email or password is missing', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: '' });

      expect(response.statusCode).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should return 401 for non-existent user email', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] }); // User not found

      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nonexistent@hospital.com', password: 'Password123!' });

      expect(response.statusCode).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toMatch(/invalid email or password/i);
    });

    it('locks account after 5 consecutive failed logins and blocks subsequent attempts for 15 minutes', async () => {
      const validHash = await bcrypt.hash('Hospital@2024', 10);

      // Simulate 4th failed attempt -> 401
      pool.query
        .mockResolvedValueOnce({
          rows: [{ id: 5, email: 'reception@hospital.com', role: 'receptionist', is_active: true, password_hash: validHash, failed_login_attempts: 3, locked_until: null }]
        })
        .mockResolvedValueOnce({ rows: [] });

      const attempt4 = await request(app)
        .post('/api/auth/login')
        .send({ email: 'reception@hospital.com', password: 'WrongPassword!' });
      expect(attempt4.statusCode).toBe(401);
      expect(attempt4.body.message).toBe('Invalid email or password');

      // Simulate 5th failed attempt -> 423 lockout set
      pool.query
        .mockResolvedValueOnce({
          rows: [{ id: 5, email: 'reception@hospital.com', role: 'receptionist', is_active: true, password_hash: validHash, failed_login_attempts: 4, locked_until: null }]
        })
        .mockResolvedValueOnce({ rows: [] });

      const attempt5 = await request(app)
        .post('/api/auth/login')
        .send({ email: 'reception@hospital.com', password: 'WrongPassword!' });
      expect(attempt5.statusCode).toBe(423);
      expect(attempt5.body.message).toBe('Account locked for 15 minutes due to 5 consecutive failed login attempts.');

      // Simulate 6th attempt while locked (even with correct password!) -> 423 remaining minutes
      const futureLock = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 5, email: 'reception@hospital.com', role: 'receptionist', is_active: true, password_hash: validHash, failed_login_attempts: 5, locked_until: futureLock }]
      });

      const attempt6 = await request(app)
        .post('/api/auth/login')
        .send({ email: 'reception@hospital.com', password: 'Hospital@2024' });
      expect(attempt6.statusCode).toBe(423);
      expect(attempt6.body.message).toBe('Account is temporarily locked due to multiple failed login attempts. Please try again in 15 minute(s).');
    });
  });

  describe('POST /api/admin/users/:id/unlock', () => {
    it('allows super_admin to unlock a locked user account', async () => {
      const adminToken = jwt.sign({ id: 1, role: 'super_admin' }, JWT_SECRET, { expiresIn: '1h' });
      pool.query.mockResolvedValueOnce({ rows: [{ id: 5, email: 'reception@hospital.com' }] });

      const res = await request(app)
        .post('/api/admin/users/5/unlock')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/unlocked/i);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should return 401 if authorization header is missing', async () => {
      const response = await request(app).post('/api/auth/logout');
      expect(response.statusCode).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('should return 401 if invalid token is provided', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Bearer invalid_token_123');

      expect(response.statusCode).toBe(401);
    });

    it('should successfully logout with valid token', async () => {
      const testToken = jwt.sign({ id: 10, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${testToken}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });
});
