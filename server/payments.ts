import crypto from 'node:crypto';
import { createId } from './security.ts';

export interface PaymentIntentResult {
  provider: string;
  providerRef: string;
  status: 'verified' | 'requires_config';
  message: string;
  simulated: boolean;
}

export interface PaymentProviderAdapter {
  name: string;
  isConfigured(): boolean;
  verifyPayment(params: { orderId: string; amount: number; currency: string; simulatedOutcome?: 'success' | 'failed' }): PaymentIntentResult;
}

class MockPaymentAdapter implements PaymentProviderAdapter {
  name = 'mock';
  isConfigured(): boolean {
    return true;
  }
  verifyPayment(params: { orderId: string; amount: number; currency: string; simulatedOutcome?: 'success' | 'failed' }): PaymentIntentResult {
    const failed = params.simulatedOutcome === 'failed';
    if (failed) {
      return {
        provider: this.name,
        providerRef: `MOCK_FAIL_${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
        status: 'requires_config',
        message: 'Simulated payment declined for testing.',
        simulated: true,
      };
    }
    return {
      provider: this.name,
      providerRef: `MOCK_TXN_${createId('pay').toUpperCase()}`,
      status: 'verified',
      message: 'Verified via local Mock Payment Simulator (development mode).',
      simulated: true,
    };
  }
}

class StripePlaceholderAdapter implements PaymentProviderAdapter {
  name = 'stripe';
  isConfigured(): boolean {
    return Boolean(process.env.STRIPE_SECRET_KEY);
  }
  verifyPayment(): PaymentIntentResult {
    return {
      provider: this.name,
      providerRef: '',
      status: 'requires_config',
      message: 'Stripe requires STRIPE_SECRET_KEY and webhook verification in production.',
      simulated: false,
    };
  }
}

class PayPalPlaceholderAdapter implements PaymentProviderAdapter {
  name = 'paypal';
  isConfigured(): boolean {
    return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
  }
  verifyPayment(): PaymentIntentResult {
    return {
      provider: this.name,
      providerRef: '',
      status: 'requires_config',
      message: 'PayPal requires PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in production.',
      simulated: false,
    };
  }
}

const adapters: Record<string, PaymentProviderAdapter> = {
  mock: new MockPaymentAdapter(),
  stripe: new StripePlaceholderAdapter(),
  paypal: new PayPalPlaceholderAdapter(),
};

export function getPaymentAdapter(provider = 'mock'): PaymentProviderAdapter {
  return adapters[provider] || adapters.mock;
}

export function listPaymentProviders() {
  return Object.values(adapters).map((a) => ({
    id: a.name,
    configured: a.isConfigured(),
    mode: a.name === 'mock' ? 'simulator' : 'production',
  }));
}
