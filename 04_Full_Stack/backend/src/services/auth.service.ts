import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { DataStore } from '../db/repository.js';
import type { PublicUser, UserRole } from '../types/index.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';

export class AuthService {
  constructor(
    private readonly store: DataStore,
    private readonly jwtSecret: string
  ) {}

  private signToken(user: PublicUser): string {
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      this.jwtSecret,
      { expiresIn: '8h' }
    );
  }

  async register(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<{ token: string; user: PublicUser }> {
    const existing = await this.store.findUserByEmail(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.store.createUser({
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash,
      role: input.role,
    });

    const token = this.signToken(user);
    return { token, user };
  }

  async login(input: { email: string; password: string }): Promise<{ token: string; user: PublicUser }> {
    const record = await this.store.findUserByEmail(input.email);
    if (!record) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const matches = await bcrypt.compare(input.password, record.passwordHash);
    if (!matches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const user: PublicUser = {
      id: record.id,
      name: record.name,
      email: record.email,
      role: record.role,
      createdAt: record.createdAt,
    };

    const token = this.signToken(user);
    return { token, user };
  }
}
