export interface SendOtpResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface ISmsProvider {
  readonly name: string;
  sendOtp(phoneNumber: string, otp: string): Promise<SendOtpResult>;
}

