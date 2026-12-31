import { auth } from './firebase';
import type { ScreenshotVerificationResult } from '../types';

export function normalizeUtrKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
}

const VERIFY_TIMEOUT_MS = 25_000;

export function warmAuthToken(): void {
  const user = auth.currentUser;
  if (user) {
    void user.getIdToken().catch(() => undefined);
  }
}

export async function verifyPaymentScreenshot(params: {
  imageDataUrl: string;
  expectedUpiId?: string;
  expectedRecipientName?: string;
  expectedCurrency?: string;
  expectedCurrencySymbol?: string;
}): Promise<ScreenshotVerificationResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google before verifying a payment screenshot.');
  }
  const idToken = await user.getIdToken();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);

  try {
    const response = await fetch('/api/payments/verify-screenshot', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => ({}))) as Partial<ScreenshotVerificationResult> & {
      error?: string;
    };
    if (!response.ok) {
      throw new Error(
        payload.error || 'Could not scan the payment screenshot right now. Please try again.'
      );
    }
    return payload as ScreenshotVerificationResult;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Verification took too long. Please try uploading a clearer screenshot again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
