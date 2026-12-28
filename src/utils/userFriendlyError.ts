export function formatUserFriendlyError(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (!error) return fallback;

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : fallback;

  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;

  // Detect structured FirestoreErrorInfo JSON thrown by handleFirestoreError
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      const inner = typeof parsed.error === 'string' ? parsed.error : '';
      const lower = inner.toLowerCase();
      if (lower.includes('permission') || lower.includes('insufficient')) {
        return 'Your session could not be verified. Sign out and sign back in, then try again.';
      }
      if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
        return 'Network unavailable. Check your connection and retry.';
      }
      if (lower.includes('quota')) {
        return 'Service capacity reached. Please retry shortly.';
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'Permission denied for this account. Ensure your email is verified and try again.';
  }
  if (lower.includes('unavailable') || lower.includes('client is offline') || lower.includes('network-request-failed')) {
    return 'Network connection lost. Please reconnect and try again.';
  }
  if (lower.includes('deadline-exceeded') || lower.includes('timeout')) {
    return 'Request timed out. Please try again.';
  }

  return trimmed;
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is disabled in Firebase Console. Use Continue with Google below.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using another sign-in method.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting. Check your internet connection.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/requires-recent-login':
      return 'Please sign in again to continue.';
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return 'This verification or reset link has expired. Request a new one.';
    default:
      return formatUserFriendlyError(error, 'Authentication failed. Please try again.');
  }
}
