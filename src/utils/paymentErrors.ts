/**
 * Payment error categorization and recovery guidance.
 *
 * Maps Stellar Horizon error codes (and common network errors) to
 * user-friendly messages with actionable next steps.
 *
 * Raw SDK / service error text is never surfaced to the user so that
 * sensitive values (keys, addresses, seeds) cannot leak through errors.
 */

/**
 * Shown when submission throws but we can't tell whether the transaction
 * actually reached the ledger (e.g. a client-side timeout) — claiming
 * "Failed" here could be wrong, since Horizon may have accepted it anyway.
 */
export const UNCONFIRMED_SUBMISSION_MESSAGE =
  'Could not confirm submission. Check your transaction history before retrying.';

/** High-level failure category used to pick recovery actions. */
export type PaymentFailureType =
  | 'invalid_recipient'
  | 'insufficient_balance'
  | 'unfunded_account'
  | 'network'
  | 'transaction_rejected'
  | 'unknown';

/** Recovery actions that the UI can offer for a failed payment. */
export type PaymentRecoveryActionType =
  | 'edit_details'
  | 'retry'
  | 'fund_account'
  | 'view_help'
  | 'dismiss';

export interface PaymentRecoveryAction {
  /** Machine-readable action identifier. */
  type: PaymentRecoveryActionType;
  /** Human-readable button label. */
  label: string;
  /** Suggested button emphasis. */
  variant?: 'primary' | 'secondary' | 'outline';
}

export interface RecoveryGuidance {
  /** Short, human-readable error title. */
  title: string;
  /** One-sentence explanation of what went wrong. */
  message: string;
  /** Suggested next action for the user. */
  action: string;
  /** Whether the user should try again with the same inputs. */
  canRetry: boolean;
  /** Whether the user should navigate back / fix inputs. */
  shouldNavigateBack: boolean;
  /** Failure category for recovery UI. */
  failureType: PaymentFailureType;
  /** Ordered recovery actions to present to the user. */
  actions: PaymentRecoveryAction[];
}

const action = (
  type: PaymentRecoveryActionType,
  label: string,
  variant: PaymentRecoveryAction['variant'],
): PaymentRecoveryAction => ({ type, label, variant });

const EDIT_DETAILS = action('edit_details', 'Edit Details', 'outline');
const RETRY = action('retry', 'Try Again', 'primary');
const RETRY_OUTLINE = action('retry', 'Try Again', 'outline');
const FUND_ACCOUNT = action('fund_account', 'Fund Account', 'primary');
const FUND_ACCOUNT_OUTLINE = action('fund_account', 'Fund Account', 'outline');
const VIEW_HELP = action('view_help', 'View Help', 'outline');

/** Default guidance shown for unrecognised errors. */
const DEFAULT_GUIDANCE: RecoveryGuidance = {
  title: 'Transaction Failed',
  message: 'Something went wrong while sending your payment.',
  action: 'Please try again. If the problem persists, check your connection or view help.',
  canRetry: true,
  shouldNavigateBack: false,
  failureType: 'unknown',
  actions: [RETRY, VIEW_HELP],
};

const INVALID_RECIPIENT_GUIDANCE: RecoveryGuidance = {
  title: 'Invalid Recipient',
  message: 'The recipient address is not valid or could not be found on the Stellar network.',
  action: 'Edit the recipient address and try again.',
  canRetry: false,
  shouldNavigateBack: true,
  failureType: 'invalid_recipient',
  actions: [action('edit_details', 'Edit Details', 'primary'), VIEW_HELP],
};

const INSUFFICIENT_BALANCE_GUIDANCE: RecoveryGuidance = {
  title: 'Insufficient Balance',
  message:
    'Your account does not have enough XLM to cover this payment plus the network reserve.',
  action: 'Fund your wallet or reduce the amount, then try again.',
  canRetry: false,
  shouldNavigateBack: true,
  failureType: 'insufficient_balance',
  actions: [FUND_ACCOUNT, EDIT_DETAILS],
};

const UNFUNDED_ACCOUNT_GUIDANCE: RecoveryGuidance = {
  title: 'Unfunded Account',
  message: 'Your wallet account has not been funded on the Stellar network yet.',
  action: 'Fund your wallet with Friendbot (Testnet) or deposit XLM, then try again.',
  canRetry: false,
  shouldNavigateBack: false,
  failureType: 'unfunded_account',
  actions: [FUND_ACCOUNT, VIEW_HELP],
};

const NETWORK_ERROR_GUIDANCE: RecoveryGuidance = {
  title: 'Network Error',
  message: 'Could not reach the Stellar network.',
  action: 'Check your internet connection and try again.',
  canRetry: true,
  shouldNavigateBack: false,
  failureType: 'network',
  actions: [RETRY, VIEW_HELP],
};

/**
 * Stellar Horizon transaction result codes that map to
 * specific recovery guidance.
 */
const RESULT_CODE_MAP: Record<string, RecoveryGuidance> = {
  // ── Invalid recipient ──────────────────────────────────────────
  op_no_destination: {
    title: 'Invalid Recipient',
    message: 'The destination account does not exist on the Stellar network yet.',
    action: 'Edit the recipient address and make sure it is correct, then try again.',
    canRetry: false,
    shouldNavigateBack: true,
    failureType: 'invalid_recipient',
    actions: [action('edit_details', 'Edit Details', 'primary'), VIEW_HELP],
  },
  op_malformed: {
    ...INVALID_RECIPIENT_GUIDANCE,
    message: 'The recipient address is malformed.',
  },
  op_no_trust: {
    title: 'Trustline Missing',
    message: 'The recipient has not set up a trustline for this asset.',
    action: 'Ask the recipient to add a trustline for this asset, or edit the recipient details.',
    canRetry: false,
    shouldNavigateBack: true,
    failureType: 'invalid_recipient',
    actions: [EDIT_DETAILS, VIEW_HELP],
  },
  op_src_no_trust: {
    title: 'Trustline Missing',
    message: 'Your account has not set up a trustline for this asset.',
    action: 'Add the required trustline or choose another asset, then try again.',
    canRetry: false,
    shouldNavigateBack: true,
    failureType: 'transaction_rejected',
    actions: [EDIT_DETAILS, VIEW_HELP],
  },

  // ── Balance / Reserve ──────────────────────────────────────────
  op_underfunded: INSUFFICIENT_BALANCE_GUIDANCE,
  op_low_reserve: {
    title: 'Reserve Not Met',
    message:
      'Sending this amount would drop your balance below the minimum network reserve.',
    action: 'Reduce the payment amount or add funds to your wallet, then try again.',
    canRetry: false,
    shouldNavigateBack: true,
    failureType: 'insufficient_balance',
    actions: [EDIT_DETAILS, FUND_ACCOUNT_OUTLINE],
  },

  // ── Unfunded source account ────────────────────────────────────
  op_no_source_account: UNFUNDED_ACCOUNT_GUIDANCE,
  tx_no_source_account: UNFUNDED_ACCOUNT_GUIDANCE,

  // ── Authentication / rejection ─────────────────────────────────
  tx_bad_auth: {
    title: 'Transaction Rejected',
    message: 'The transaction could not be signed with your wallet key.',
    action: 'Your wallet key may be corrupted. Try re-importing your wallet or view help.',
    canRetry: false,
    shouldNavigateBack: true,
    failureType: 'transaction_rejected',
    actions: [EDIT_DETAILS, VIEW_HELP],
  },
  tx_bad_auth_extra: {
    title: 'Transaction Rejected',
    message: 'The transaction included an unexpected signature.',
    action: 'Review the payment details and try again, or view help.',
    canRetry: false,
    shouldNavigateBack: true,
    failureType: 'transaction_rejected',
    actions: [EDIT_DETAILS, VIEW_HELP],
  },
  tx_failed: {
    title: 'Transaction Rejected',
    message: 'The Stellar network rejected this transaction.',
    action: 'Review the payment details or try again. View help if the problem persists.',
    canRetry: true,
    shouldNavigateBack: false,
    failureType: 'transaction_rejected',
    actions: [RETRY, EDIT_DETAILS, VIEW_HELP],
  },

  // ── Fee / Sequence ─────────────────────────────────────────────
  tx_insufficient_fee: {
    title: 'Fee Too Low',
    message: 'The network fee included in your transaction was too low.',
    action: 'Please try again — the fee will be recalculated automatically.',
    canRetry: true,
    shouldNavigateBack: false,
    failureType: 'transaction_rejected',
    actions: [RETRY, VIEW_HELP],
  },
  tx_bad_seq: {
    title: 'Sequence Error',
    message: 'Your account sequence number is out of sync with the network.',
    action: 'Please wait a moment and try again.',
    canRetry: true,
    shouldNavigateBack: false,
    failureType: 'transaction_rejected',
    actions: [RETRY, VIEW_HELP],
  },

  // ── Timeout ────────────────────────────────────────────────────
  tx_too_late: {
    title: 'Transaction Expired',
    message: 'The transaction window closed before it could be submitted.',
    action: 'Please try sending again.',
    canRetry: true,
    shouldNavigateBack: false,
    failureType: 'transaction_rejected',
    actions: [RETRY, VIEW_HELP],
  },
};

/** Extract a readable string from any thrown value. */
const extractRawMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as any).message === 'string'
  ) {
    return (error as any).message;
  }
  return '';
};

/**
 * Classify a raw error (Error, string, or Horizon response) into
 * user-friendly recovery guidance.
 *
 * Never returns raw error text; unknown failures fall back to static,
 * readable copy so sensitive values cannot leak.
 */
export const classifyPaymentError = (error: unknown): RecoveryGuidance => {
  const lower = extractRawMessage(error).toLowerCase().trim();

  if (!lower) {
    return { ...DEFAULT_GUIDANCE };
  }

  // ── Network / connectivity ─────────────────────────────────────
  if (
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('enotfound') ||
    lower.includes('ehostunreach') ||
    lower.includes('fetch failed') ||
    lower.includes('unreachable') ||
    lower.includes('connection')
  ) {
    return { ...NETWORK_ERROR_GUIDANCE };
  }

  // ── Match known Stellar result codes ───────────────────────────
  for (const [code, guidance] of Object.entries(RESULT_CODE_MAP)) {
    if (lower.includes(code)) {
      return { ...guidance, actions: guidance.actions.map((a) => ({ ...a })) };
    }
  }

  // ── Invalid recipient / address validation ─────────────────────
  if (
    lower.includes('invalid address') ||
    lower.includes('invalid recipient') ||
    lower.includes('invalid destination') ||
    lower.includes('invalid public key') ||
    lower.includes('invalid account') ||
    lower.includes('malformed') ||
    lower.includes('destination') ||
    (lower.includes('invalid') && (lower.includes('address') || lower.includes('key')))
  ) {
    return { ...INVALID_RECIPIENT_GUIDANCE, actions: INVALID_RECIPIENT_GUIDANCE.actions.map((a) => ({ ...a })) };
  }

  // ── Insufficient balance (service / SDK wording) ───────────────
  if (
    lower.includes('insufficient balance') ||
    lower.includes('insufficient funds') ||
    lower.includes('underfunded') ||
    lower.includes('low reserve') ||
    lower.includes('not enough xlm')
  ) {
    return { ...INSUFFICIENT_BALANCE_GUIDANCE, actions: INSUFFICIENT_BALANCE_GUIDANCE.actions.map((a) => ({ ...a })) };
  }

  // ── Unfunded account (source account not found) ────────────────
  if (
    lower.includes('unfunded') ||
    lower.includes('account not found') ||
    lower.includes('account_not_found') ||
    lower.includes('not found') ||
    lower.includes('does not exist') ||
    lower.includes('fund it first')
  ) {
    return { ...UNFUNDED_ACCOUNT_GUIDANCE, actions: UNFUNDED_ACCOUNT_GUIDANCE.actions.map((a) => ({ ...a })) };
  }

  // ── Generic transaction rejection ──────────────────────────────
  if (
    lower.includes('tx_failed') ||
    lower.includes('rejected') ||
    lower.includes('declined') ||
    lower.includes('denied') ||
    lower.includes('bad request') ||
    lower.includes('transaction failed') ||
    lower.includes('cannot be signed')
  ) {
    return {
      title: 'Transaction Rejected',
      message: 'The Stellar network rejected this transaction.',
      action: 'Review the payment details or try again. View help if the problem persists.',
      canRetry: true,
      shouldNavigateBack: false,
      failureType: 'transaction_rejected',
      actions: [RETRY, EDIT_DETAILS, VIEW_HELP],
    };
  }

  // ── Fallback (never echo raw error text) ───────────────────────
  return { ...DEFAULT_GUIDANCE };
};
