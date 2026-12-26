import https from 'https';
import { ISmsProvider, SendOtpResult } from './ISmsProvider';
import { config } from '../../config';

export interface Fast2SmsConfig {
  apiKey?: string;
  senderId?: string;
  messageTemplateId?: string;
}

/**
 * Fast2SMS DLT-Compliant Indian SMS Provider.
 *
 * Implements the official Fast2SMS bulkV2 API supporting TRAI DLT-registered
 * Sender IDs and approved template IDs, as well as the Quick OTP delivery route.
 */
export class Fast2SmsProvider implements ISmsProvider {
  readonly name = 'Fast2SmsProvider';

  private apiKey: string;
  private senderId?: string;
  private templateId?: string;

  constructor(customConfig?: Fast2SmsConfig) {
    this.apiKey = customConfig?.apiKey || config.fast2smsApiKey || '';
    this.senderId = customConfig?.senderId || config.fast2smsSenderId;
    this.templateId = customConfig?.messageTemplateId || config.fast2smsMessageTemplateId;

    if (config.env === 'production' && !this.apiKey) {
      console.warn('⚠️ WARNING: FAST2SMS_API_KEY is not configured for production SMS delivery.');
    }
  }

  /**
   * Helper to mask phone numbers in application logs.
   * Example: +919876543210 -> +9198****3210
   */
  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '******';
    const start = phone.slice(0, 5);
    const end = phone.slice(-4);
    return `${start}****${end}`;
  }

  async sendOtp(phoneNumber: string, otp: string): Promise<SendOtpResult> {
    if (!this.apiKey) {
      return {
        success: false,
        error: 'Fast2SMS API key not configured. Please set FAST2SMS_API_KEY in environment variables.',
      };
    }

    // Sanitize phone number (strip +91 prefix for Fast2SMS Indian 10-digit number requirement)
    const cleanNumber = phoneNumber.replace(/\D/g, '').slice(-10);
    if (cleanNumber.length !== 10) {
      return {
        success: false,
        error: `Invalid Indian 10-digit phone number format: ${this.maskPhone(phoneNumber)}`,
      };
    }

    // Build payload according to whether DLT template credentials are provided
    let postData: string;

    if (this.senderId && this.templateId) {
      // DLT Route: Required for compliant transactional Indian enterprise SMS
      postData = JSON.stringify({
        route: 'dlt',
        sender_id: this.senderId,
        message: this.templateId,
        variables_values: otp,
        flash: 0,
        numbers: cleanNumber,
      });
    } else {
      // Fast2SMS Quick OTP Route (Useful before DLT template approval)
      postData = JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: cleanNumber,
      });
    }

    return new Promise<SendOtpResult>((resolve) => {
      const options: https.RequestOptions = {
        hostname: 'www.fast2sms.com',
        port: 443,
        path: '/dev/bulkV2',
        method: 'POST',
        headers: {
          authorization: this.apiKey,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
        },
        timeout: 10000, // 10-second timeout
      };

      const req = https.request(options, (res) => {
        let responseBody = '';

        res.on('data', (chunk) => {
          responseBody += chunk;
        });

        res.on('end', () => {
          try {
            const parsed = JSON.parse(responseBody);
            if (parsed.return === true) {
              if (config.env !== 'production' && config.env !== 'test') {
                console.log(`[Fast2SMS] OTP dispatched to ${this.maskPhone(phoneNumber)} (RequestId: ${parsed.request_id})`);
              }
              resolve({
                success: true,
                messageId: parsed.request_id || `fast2sms-${Date.now()}`,
              });
            } else {
              const errMsg = Array.isArray(parsed.message)
                ? parsed.message.join(', ')
                : parsed.message || 'SMS delivery failed';
              resolve({
                success: false,
                error: `Fast2SMS rejected: ${errMsg}`,
              });
            }
          } catch (err: any) {
            resolve({
              success: false,
              error: `Invalid response from Fast2SMS: ${err.message}`,
            });
          }
        });
      });

      req.on('error', (err) => {
        resolve({
          success: false,
          error: `Network error connecting to Fast2SMS gateway: ${err.message}`,
        });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({
          success: false,
          error: 'Fast2SMS gateway request timed out after 10 seconds',
        });
      });

      req.write(postData);
      req.end();
    });
  }
}

