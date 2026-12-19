import { z } from 'zod';
import { normalizePhoneUriNumber } from '../utils/inviteLinksAndIcs';

export const HOST_UNLOCK_TTL_MS = 5_184_000_000; // 60 dygn
export const OTP_CHALLENGE_TTL_MS = 600_000; // 10 min

export const OtpCodeSchema = z.string().regex(/^\d{6}$/, 'OTP must be exactly 6 digits');

export const HostUnlockSessionSchema = z.object({
  sessionId: z.string().min(1),
  hostPhone: z.string().min(1),
  unlockedAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive(),
}).strict().refine((data) => data.expiresAtMs > data.unlockedAtMs, {
  message: 'expiresAtMs must be greater than unlockedAtMs',
});

export type HostUnlockSession = z.infer<typeof HostUnlockSessionSchema>;

export const InviteScheduleUpdateSchema = z.object({
  startsAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive().optional(),
  generalSpot: z.union([z.string().max(80), z.number().int().max(80)]).optional(),
  greeting: z.string().min(1).max(240).optional(),
}).strict();

export type InviteScheduleUpdate = z.infer<typeof InviteScheduleUpdateSchema>;

export function isAllowedMissionaryPhone(phone: unknown, allowedPhones: string[]): boolean {
  if (typeof phone !== 'string') return false;
  try {
    const formatNumber = (numStr: string) => {
      const norm = normalizePhoneUriNumber(numStr);
      if (norm.startsWith('0') && norm.length === 10) {
        return '+46' + norm.substring(1);
      }
      return norm;
    };
    const normalized = formatNumber(phone);
    return allowedPhones.some((p) => {
      try {
        return formatNumber(p) === normalized;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function createHostUnlockSession(options: {
  sessionId: string;
  hostPhone: string;
  allowedPhones: string[];
  nowMs: number;
}): HostUnlockSession {
  if (!isAllowedMissionaryPhone(options.hostPhone, options.allowedPhones)) {
    throw new Error('Missionary phone is not in the allowed list');
  }

  const sessionRaw = {
    sessionId: options.sessionId,
    hostPhone: normalizePhoneUriNumber(options.hostPhone),
    unlockedAtMs: options.nowMs,
    expiresAtMs: options.nowMs + HOST_UNLOCK_TTL_MS,
  };

  return HostUnlockSessionSchema.parse(sessionRaw);
}

export function isHostUnlockSessionValid(
  session: unknown,
  nowMs: number,
  expectedHostPhone?: string
): boolean {
  const result = HostUnlockSessionSchema.safeParse(session);
  if (!result.success) {
    return false;
  }

  const validSession = result.data;
  if (nowMs < validSession.unlockedAtMs || nowMs >= validSession.expiresAtMs) {
    return false;
  }

  if (expectedHostPhone !== undefined) {
    try {
      if (normalizePhoneUriNumber(validSession.hostPhone) !== normalizePhoneUriNumber(expectedHostPhone)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

export type SendSmsCodeFn = (phone: string, code: string) => void;

interface OtpRecord {
  phone: string;
  code: string;
  createdAtMs: number;
  sessionId: string;
}

export function createInMemoryOtpAuthenticator(options: {
  allowedPhones: string[];
  sendSmsCode?: SendSmsCodeFn;
}) {
  const otpChallenges = new Map<string, OtpRecord>();

  return {
    requestOtp(phone: string, codeToIssue: string, nowMs: number): void {
      if (!isAllowedMissionaryPhone(phone, options.allowedPhones)) {
        throw new Error('Not an allowed missionary phone');
      }

      const parseResult = OtpCodeSchema.safeParse(codeToIssue);
      if (!parseResult.success) {
        throw new Error('Invalid OTP code format');
      }

      const normalizedPhone = normalizePhoneUriNumber(phone);
      const sessionId = 'sess_' + Math.random().toString(36).substring(2, 9) + '_' + nowMs;

      otpChallenges.set(normalizedPhone, {
        phone: normalizedPhone,
        code: parseResult.data,
        createdAtMs: nowMs,
        sessionId,
      });

      if (options.sendSmsCode) {
        options.sendSmsCode(normalizedPhone, parseResult.data);
      }
    },

    verifyOtp(
      phone: string,
      code: string,
      sessionId: string,
      nowMs: number
    ): HostUnlockSession {
      let normalizedPhone: string;
      try {
        normalizedPhone = normalizePhoneUriNumber(phone);
      } catch {
        throw new Error('Invalid phone number format');
      }

      if (!isAllowedMissionaryPhone(normalizedPhone, options.allowedPhones)) {
        throw new Error('Unauthorized phone number');
      }

      const record = otpChallenges.get(normalizedPhone);
      if (!record) {
        throw new Error('No active OTP challenge found for this phone');
      }

      // Rensa oavsett utfall så att den är engångsbruk
      otpChallenges.delete(normalizedPhone);

      if (nowMs < record.createdAtMs || nowMs >= record.createdAtMs + OTP_CHALLENGE_TTL_MS) {
        throw new Error('OTP challenge has expired');
      }

      if (record.code !== code) {
        throw new Error('Invalid OTP code');
      }

      return createHostUnlockSession({
        sessionId,
        hostPhone: record.phone,
        allowedPhones: options.allowedPhones,
        nowMs,
      });
    },
  };
}
