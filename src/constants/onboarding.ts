export const CREATE_ONBOARDING_STEPS = [
  'Create wallet',
  'Back up key',
  'Fund wallet',
] as const;

export const IMPORT_ONBOARDING_STEPS = [
  'Import wallet',
  'Fund wallet',
] as const;

export type OnboardingStepList = readonly string[];
