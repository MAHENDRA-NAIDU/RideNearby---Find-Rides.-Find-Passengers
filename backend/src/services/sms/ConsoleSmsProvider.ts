import { ISmsProvider, SendOtpResult } from './ISmsProvider';
import { config } from '../../config';

export class ConsoleSmsProvider implements ISmsProvider {
  readonly name = 'ConsoleSmsProvider';

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '******';
    return `${phone.slice(0, 5)}****${phone.slice(-4)}`;
  }

  async sendOtp(phoneNumber: string, otp: string): Promise<SendOtpResult> {
    if (config.env === 'production') {
      // In production, real credentials are required and OTPs must never be logged to console
      return {
        success: false,
        error: 'Production SMS provider not configured. Configure FAST2SMS_API_KEY or TWILIO credentials.',
      };
    }

    if (config.env !== 'test') {
      console.log(`\n============================`);
      console.log(`[SMS Gateway (Dev)] Delivering to: ${this.maskPhone(phoneNumber)}`);
      console.log(`[SMS Gateway (Dev)] Your RideNearby code is: ${otp}`);
      console.log(`============================\n`);
    }

    return {
      success: true,
      messageId: `console-${Date.now()}`,
    };
  }
}
