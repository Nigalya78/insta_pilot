import { prisma } from "@/lib/prisma";
import { hashPassword } from "./password";
import { registerSchema, type RegisterInput } from "./validation";

export class AuthError extends Error {
  constructor(message: string, public code: string, public statusCode: number = 400) {
    super(message);
    this.name = "AuthError";
  }
}

export interface SanitizedUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

/**
 * Registers a new user with secure Argon2id password hashing and input validation.
 */
export async function registerUser(input: RegisterInput): Promise<SanitizedUser> {
  const validated = registerSchema.parse(input);
  const normalizedEmail = validated.email.toLowerCase().trim();

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existingUser) {
    throw new AuthError("An account with this email address already exists", "EMAIL_ALREADY_EXISTS", 409);
  }

  const hashedPassword = await hashPassword(validated.password);

  const newUser = await prisma.user.create({
    data: {
      name: validated.name.trim(),
      email: normalizedEmail,
      passwordHash: hashedPassword,
    },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
    },
  });

  return newUser;
}

/**
 * Retrieves a user by email.
 */
export async function getUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      createdAt: true,
    },
  });
}

/**
 * Retrieves a user by id.
 */
export async function getUserById(id: string): Promise<SanitizedUser | null> {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
    },
  });
}

