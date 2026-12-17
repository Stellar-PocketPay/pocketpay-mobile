/**
 * Transaction signing state machine — issue #197.
 *
 * Separates building/reviewing a payment, signing it locally, and submitting
 * the already-signed envelope to Horizon. The `signed` state sits between
 * `signing` and `submitting` so signing and broadcast can never be conflated,
 * and the signed material is kept verbatim for submission.
 *
 * Pure and UI-agnostic: callers own the transaction object and side effects,
 * this module only decides whether a transition is legal and what the UI
 * should show for each state. See
 * `docs/transaction-signing-state-machine.md` for the full lifecycle.
 */

export const TX_SIGNING_STATES = [
  "editing",
  "reviewing",
  "signing",
  "signed",
  "submitting",
  "submitted",
  "confirmed",
  "failed",
  "cancelled",
] as const;

export type TxSigningState = (typeof TX_SIGNING_STATES)[number];

export interface TxSigningError {
  /** Short machine-readable code, e.g. `network_error` or a Horizon result code. */
  code: string;
  /** Safe, user-facing message. */
  message: string;
}

export type TxSigningEvent =
  | { type: "REVIEW"; requestId?: string }
  | { type: "BACK_TO_EDIT" }
  | { type: "SIGN" }
  | { type: "SIGNED"; signedXdr: string; txHash: string }
  | { type: "SUBMIT" }
  | { type: "SUBMITTED" }
  | { type: "CONFIRM"; ledger?: number }
  | { type: "FAIL"; error: TxSigningError; indeterminate?: boolean }
  | { type: "CANCEL" }
  | { type: "RESET" };

export type TxSigningEventType = TxSigningEvent["type"];

/**
 * - `not_submitted`: failed before any broadcast; safe to edit/retry.
 * - `rejected`: Horizon explicitly rejected the submission; safe to edit.
 * - `indeterminate`: the transaction may already be on the network; check
 *   status by `txHash` instead of rebuilding and re-signing.
 */
export type TxSigningFailureOutcome = "not_submitted" | "rejected" | "indeterminate";

export interface TxSigningFailure {
  /** State the flow was in when the failure was recorded. */
  stage: TxSigningState;
  outcome: TxSigningFailureOutcome;
  error: TxSigningError;
}

export interface TxSigningContext {
  state: TxSigningState;
  requestId: string | null;
  /** Signed envelope XDR; submitted verbatim and discarded on cancel/edit. */
  signedXdr: string | null;
  /** Hash of the signed transaction, known before broadcast. */
  txHash: string | null;
  ledger: number | null;
  failure: TxSigningFailure | null;
}

export const TX_SIGNING_TRANSITIONS: Record<
  TxSigningState,
  Partial<Record<TxSigningEventType, TxSigningState>>
> = {
  editing: { REVIEW: "reviewing", CANCEL: "cancelled" },
  reviewing: {
    BACK_TO_EDIT: "editing",
    SIGN: "signing",
    FAIL: "failed",
    CANCEL: "cancelled",
  },
  signing: { SIGNED: "signed", FAIL: "failed", CANCEL: "cancelled" },
  signed: { SUBMIT: "submitting", FAIL: "failed", CANCEL: "cancelled" },
  submitting: { SUBMITTED: "submitted", FAIL: "failed" },
  submitted: { CONFIRM: "confirmed", FAIL: "failed" },
  confirmed: { RESET: "editing" },
  failed: { BACK_TO_EDIT: "editing", RESET: "editing" },
  cancelled: { RESET: "editing" },
};

export function initialTxSigningContext(): TxSigningContext {
  return {
    state: "editing",
    requestId: null,
    signedXdr: null,
    txHash: null,
    ledger: null,
    failure: null,
  };
}

export function canTransition(
  state: TxSigningState,
  eventType: TxSigningEventType,
): boolean {
  return TX_SIGNING_TRANSITIONS[state][eventType] !== undefined;
}

function failureOutcome(stage: TxSigningState, event: Extract<TxSigningEvent, { type: "FAIL" }>): TxSigningFailureOutcome {
  if (stage === "submitting") {
    return event.indeterminate ? "indeterminate" : "rejected";
  }
  if (stage === "submitted") {
    return "indeterminate";
  }
  return "not_submitted";
}

/**
 * Applies one event. Illegal transitions (including editing after an
 * indeterminate submission failure) return the same context unchanged.
 */
export function txSigningReducer(
  context: TxSigningContext,
  event: TxSigningEvent,
): TxSigningContext {
  const next = TX_SIGNING_TRANSITIONS[context.state][event.type];
  if (!next) return context;

  if (
    context.state === "failed" &&
    event.type === "BACK_TO_EDIT" &&
    context.failure?.outcome === "indeterminate"
  ) {
    return context;
  }

  switch (event.type) {
    case "REVIEW":
      return {
        ...context,
        state: "reviewing",
        requestId: event.requestId ?? context.requestId,
      };
    case "SIGNED":
      return {
        ...context,
        state: "signed",
        signedXdr: event.signedXdr,
        txHash: event.txHash,
      };
    case "CONFIRM":
      return {
        ...context,
        state: "confirmed",
        ledger: event.ledger ?? context.ledger,
      };
    case "FAIL":
      return {
        ...context,
        state: "failed",
        failure: {
          stage: context.state,
          outcome: failureOutcome(context.state, event),
          error: event.error,
        },
      };
    case "CANCEL":
      return {
        ...context,
        state: "cancelled",
        requestId: null,
        signedXdr: null,
        txHash: null,
        ledger: null,
        failure: null,
      };
    case "BACK_TO_EDIT":
      return {
        ...initialTxSigningContext(),
        state: "editing",
      };
    case "RESET":
      return initialTxSigningContext();
    default:
      return { ...context, state: next };
  }
}

export type TxSigningStatusTone = "neutral" | "info" | "success" | "warning" | "error";

export interface TxSigningUi {
  title: string;
  description: string;
  tone: TxSigningStatusTone;
  /** Show an in-flight spinner and block duplicate actions. */
  busy: boolean;
  /** Cancel is only legal before the signed envelope is broadcast. */
  canCancel: boolean;
  primaryAction: string | null;
  secondaryAction: string | null;
  /** Render the transaction hash when the context has one. */
  showTxHash: boolean;
}

export const TX_SIGNING_UI: Record<TxSigningState, TxSigningUi> = {
  editing: {
    title: "Edit Payment",
    description:
      "Payment details are editable and validated locally. Nothing has been signed or sent.",
    tone: "neutral",
    busy: false,
    canCancel: true,
    primaryAction: "Review Transaction",
    secondaryAction: "Cancel",
    showTxHash: false,
  },
  reviewing: {
    title: "Review Transaction",
    description:
      "Verify amount, recipient, fee, and network before signing. Signing has not started.",
    tone: "info",
    busy: false,
    canCancel: true,
    primaryAction: "Sign Transaction",
    secondaryAction: "Back to Edit",
    showTxHash: false,
  },
  signing: {
    title: "Signing...",
    description:
      "Your device is signing the transaction locally. The secret key never leaves SecureStore.",
    tone: "info",
    busy: true,
    canCancel: true,
    primaryAction: null,
    secondaryAction: "Cancel Signing",
    showTxHash: false,
  },
  signed: {
    title: "Transaction Signed",
    description:
      "The signed envelope is ready but has not been broadcast. It will be submitted verbatim.",
    tone: "info",
    busy: true,
    canCancel: true,
    primaryAction: null,
    secondaryAction: "Cancel",
    showTxHash: true,
  },
  submitting: {
    title: "Submitting to Network...",
    description:
      "Broadcasting the signed transaction to Horizon. Cancellation is no longer possible.",
    tone: "info",
    busy: true,
    canCancel: false,
    primaryAction: null,
    secondaryAction: null,
    showTxHash: true,
  },
  submitted: {
    title: "Awaiting Confirmation",
    description:
      "Horizon accepted the transaction. Waiting for ledger confirmation; do not submit it again.",
    tone: "info",
    busy: true,
    canCancel: false,
    primaryAction: null,
    secondaryAction: null,
    showTxHash: true,
  },
  confirmed: {
    title: "Transaction Confirmed",
    description:
      "The transaction is confirmed on-chain. Refresh the wallet and offer the receipt or explorer link.",
    tone: "success",
    busy: false,
    canCancel: false,
    primaryAction: "Done",
    secondaryAction: null,
    showTxHash: true,
  },
  failed: {
    title: "Transaction Failed",
    description:
      "Show safe error copy and a recovery action appropriate to where the failure happened.",
    tone: "error",
    busy: false,
    canCancel: false,
    primaryAction: "Try Again",
    secondaryAction: "Go Back",
    showTxHash: true,
  },
  cancelled: {
    title: "Cancelled",
    description:
      "Cancelled before broadcast. Nothing was sent and any signed material was discarded.",
    tone: "warning",
    busy: false,
    canCancel: false,
    primaryAction: "Go Back",
    secondaryAction: null,
    showTxHash: false,
  },
};

export type TxSigningRecovery = "retry-sign" | "edit" | "check-status";

/**
 * What the failed-state UI should offer next. Never offer a rebuild/re-sign
 * after an indeterminate submission; the transaction may already be on-chain.
 */
export function getFailureRecovery(
  outcome: TxSigningFailureOutcome,
): TxSigningRecovery {
  if (outcome === "indeterminate") return "check-status";
  if (outcome === "rejected") return "edit";
  return "retry-sign";
}
