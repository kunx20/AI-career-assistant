/**
 * Converts Firebase Authentication errors into polite, natural Indian English
 * messages with clear next steps instead of raw technical error strings.
 */
export function extractFirebaseAuthCode(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;

  const maybeCode = (err as { code?: unknown }).code;
  if (typeof maybeCode === 'string' && maybeCode.startsWith('auth/')) {
    return maybeCode;
  }

  const maybeMessage = (err as { message?: unknown }).message;
  if (typeof maybeMessage === 'string') {
    const match = maybeMessage.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }

  return null;
}

export function formatFriendlyAuthError(err: unknown): string {
  const code = extractFirebaseAuthCode(err);

  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Please allow pop-ups for this site and try again, or continue with Interactive Preview.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'The Google sign-in window was closed before sign-in finished. You can try again anytime or explore Interactive Preview first.';
    case 'auth/network-request-failed':
      return 'We could not connect to Google right now. Please check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts in a short while. Please wait a moment and try again.';
    case 'auth/unauthorized-domain':
      return 'Google sign-in is not enabled on this preview link yet. Please continue with Interactive Preview to explore the full workspace.';
    default:
      return 'Unable to complete Google sign-in right now. Please try again, or explore Interactive Preview to get started immediately.';
  }
}
