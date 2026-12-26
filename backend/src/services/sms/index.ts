import { ISmsProvider } from './ISmsProvider';
import { MockSmsProvider } from './MockSmsProvider';
import { ConsoleSmsProvider } from './ConsoleSmsProvider';
import { Fast2SmsProvider } from './Fast2SmsProvider';
import { TwilioSmsProvider } from './TwilioSmsProvider';
import { config } from '../../config';

let smsProviderInstance: ISmsProvider | null = null;

export function getSmsProvider(): ISmsProvider {
  if (smsProviderInstance) {
    return smsProviderInstance;
  }

  const providerType = config.smsProvider?.toLowerCase();

  // In production, mock OTP is completely forbidden
  if (config.env === 'production') {
    if (providerType === 'twilio') {
      smsProviderInstance = new TwilioSmsProvider();
    } else if (providerType === 'fast2sms' || providerType === 'indian_dlt') {
      smsProviderInstance = new Fast2SmsProvider();
    } else {
      // Default production provider is Fast2SMS (Indian DLT compliant)
      smsProviderInstance = new Fast2SmsProvider();
    }
    return smsProviderInstance;
  }

  // Non-production environments
  if (providerType === 'mock' || config.mockOtp) {
    smsProviderInstance = new MockSmsProvider();
  } else if (providerType === 'fast2sms') {
    smsProviderInstance = new Fast2SmsProvider();
  } else if (providerType === 'twilio') {
    smsProviderInstance = new TwilioSmsProvider();
  } else {
    smsProviderInstance = new ConsoleSmsProvider();
  }

  return smsProviderInstance;
}

export function setSmsProvider(provider: ISmsProvider): void {
  smsProviderInstance = provider;
}

export function resetSmsProvider(): void {
  smsProviderInstance = null;
}

export * from './ISmsProvider';
export * from './MockSmsProvider';
export * from './ConsoleSmsProvider';
export * from './Fast2SmsProvider';
export * from './TwilioSmsProvider';
