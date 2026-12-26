import https from 'https';
import querystring from 'querystring';
import { ISmsProvider, SendOtpResult } from './ISmsProvider';
import { config } from '../../config';

export interface TwilioConfig {
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
}

export class TwilioSmsProvider implements ISmsProvider {
  readonly name = 'TwilioSmsProvider';

  private accountSid: string;
  private authToken: string;
  private fromNumber: string;

  constructor(customConfig?: TwilioConfig) {
    this.accountSid = customConfig?.accountSid || config.twilioAccountSid || '';
    this.authToken = customConfig?.authToken || config.twilioAuthToken || '';
    this.fromNumber = customConfig?.fromNumber || config.twilioFromNumber || '';
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '******';
    return `${phone.slice(0, 5)}****${phone.slice(-4)}`;
  }

  async sendOtp(phoneNumber: string, otp: string): Promise<SendOtpResult> {
    if (!this.accountSid || !this.authToken || !this.fromNumber) {
      return {
        success: false,
        error: 'Twilio credentials not configured (requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).',
      };
    }

    const postData = querystring.stringify({
      To: phoneNumber,
      From: this.fromNumber,
      Body: `Your RideNearby verification code is: ${otp}. Valid for 5 minutes. Do not share this code.`,
    });

    const authHeader = 'Basic ' + Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64');

    return new Promise<SendOtpResult>((resolve) => {
      const options: https.RequestOptions = {
        hostname: 'api.twilio.com',
        port: 443,
        path: `/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(postData),
        },
        timeout: 10000,
      };

      const req = https.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
              resolve({
                success: true,
                messageId: parsed.sid,
              });
            } else {
              resolve({
                success: false,
                error: `Twilio delivery failed (${parsed.code}): ${parsed.message}`,
              });
            }
          } catch (err: any) {
            resolve({
              success: false,
              error: `Invalid Twilio response: ${err.message}`,
            });
          }
        });
      });

      req.on('error', (err) => {
        resolve({
          success: false,
          error: `Network error connecting to Twilio: ${err.message}`,
        });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({
          success: false,
          error: 'Twilio request timed out after 10 seconds',
        });
      });

      req.write(postData);
      req.end();
    });
  }
}

