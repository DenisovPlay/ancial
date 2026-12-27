export const EMAIL_CONFIRMATION_REQUIRED = 'email_confirmation_required';

export function promptEmailConfirmation() {
  window.dispatchEvent(new Event(EMAIL_CONFIRMATION_REQUIRED));
}

export function handleEmailRequirement(error: unknown): boolean {
  if (!(error instanceof Error) || error.message !== EMAIL_CONFIRMATION_REQUIRED) return false;
  promptEmailConfirmation();
  return true;
}
