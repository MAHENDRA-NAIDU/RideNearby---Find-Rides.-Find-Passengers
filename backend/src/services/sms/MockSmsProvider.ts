import { ISmsProvider, SendOtpResult } from './ISmsProvider';
import { config } from '../../config';

export class MockSmsProvider implements ISmsProvider {
  readonly name = 'MockSmsProvider';

  // In-memory store for unit and integration testing
  private static lastSentOtps: Map<string, string> = new Map();

  constructor() {
    if (config.env === 'production') {
      throw new Error('FATAL: MockSmsProvider cannot be initialized in production!');
    }
  }

  async sendOtp(phoneNumber: string, otp: string): Promise<SendOtpResult> {
    if (config.env === 'production') {
      throw new Error('FATAL: MockSmsProvider cannot deliver OTPs in production!');
    }

    MockSmsProvider.lastSentOtps.set(phoneNumber, otp);

    if (config.env !== 'test') {
      console.log(`[MockSmsProvider] 📱 OTP for ${phoneNumber}: ${otp}`);
    }

    return {
      success: true,
      messageId: `mock-${Date.now()}`,
    };
  }

  static getLastOtp(phoneNumber: string): string | undefined {
    return this.lastSentOtps.get(phoneNumber);
  }

  static clear(): void {
    this.lastSentOtps.clear();
  }
}

