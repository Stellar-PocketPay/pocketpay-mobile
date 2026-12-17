import {
  TX_SIGNING_STATES,
  TX_SIGNING_TRANSITIONS,
  TX_SIGNING_UI,
  initialTxSigningContext,
  canTransition,
  txSigningReducer,
  getFailureRecovery,
  type TxSigningContext,
  type TxSigningEvent,
  type TxSigningState,
} from "@/features/payments";

const SIGNED_XDR = "AAAAAgAAAABzaWduZWQtZW52ZWxvcGU=";
const TX_HASH = "abcdef0123456789";
const ERROR = { code: "network_error", message: "Network error. Please try again." };

function run(events: TxSigningEvent[], start = initialTxSigningContext()): TxSigningContext {
  return events.reduce(txSigningReducer, start);
}

describe("transaction signing state machine", () => {
  it("starts in editing with no signing material", () => {
    const ctx = initialTxSigningContext();
    expect(ctx.state).toBe("editing");
    expect(ctx.requestId).toBeNull();
    expect(ctx.signedXdr).toBeNull();
    expect(ctx.txHash).toBeNull();
    expect(ctx.failure).toBeNull();
  });

  it("walks the happy path and keeps the signed envelope across submission", () => {
    let ctx = run([
      { type: "REVIEW", requestId: "tx_1" },
      { type: "SIGN" },
    ]);
    expect(ctx.state).toBe("signing");
    expect(ctx.requestId).toBe("tx_1");

    ctx = txSigningReducer(ctx, { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH });
    expect(ctx.state).toBe("signed");
    expect(ctx.signedXdr).toBe(SIGNED_XDR);
    expect(ctx.txHash).toBe(TX_HASH);

    ctx = txSigningReducer(ctx, { type: "SUBMIT" });
    expect(ctx.state).toBe("submitting");
    expect(ctx.signedXdr).toBe(SIGNED_XDR);

    ctx = txSigningReducer(ctx, { type: "SUBMITTED" });
    expect(ctx.state).toBe("submitted");

    ctx = txSigningReducer(ctx, { type: "CONFIRM", ledger: 42 });
    expect(ctx.state).toBe("confirmed");
    expect(ctx.ledger).toBe(42);
    expect(ctx.txHash).toBe(TX_HASH);
    expect(ctx.failure).toBeNull();
  });

  it("separates signing from submission", () => {
    const editing = initialTxSigningContext();
    expect(canTransition("editing", "SIGN")).toBe(false);
    expect(canTransition("reviewing", "SIGN")).toBe(true);
    expect(canTransition("reviewing", "SUBMIT")).toBe(false);
    expect(canTransition("signing", "SUBMIT")).toBe(false);
    expect(canTransition("signing", "SIGNED")).toBe(true);
    expect(canTransition("signed", "SUBMIT")).toBe(true);
    expect(canTransition("signed", "SUBMITTED")).toBe(false);
    expect(canTransition("submitting", "CONFIRM")).toBe(false);

    const reviewing = txSigningReducer(editing, { type: "REVIEW" });
    const ignored = txSigningReducer(reviewing, { type: "SUBMIT" });
    expect(ignored).toBe(reviewing);
  });

  it("prevents signing or submitting twice once signed", () => {
    const signed = run([
      { type: "REVIEW" },
      { type: "SIGN" },
      { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH },
    ]);
    expect(txSigningReducer(signed, { type: "SIGN" })).toBe(signed);
    expect(txSigningReducer(signed, { type: "SIGNED", signedXdr: "other", txHash: "other" })).toBe(signed);

    const submitting = txSigningReducer(signed, { type: "SUBMIT" });
    expect(txSigningReducer(submitting, { type: "SUBMIT" })).toBe(submitting);
    const submitted = txSigningReducer(submitting, { type: "SUBMITTED" });
    expect(txSigningReducer(submitted, { type: "SUBMIT" })).toBe(submitted);
  });

  it.each(["editing", "reviewing", "signing", "signed"] as const)(
    "allows cancellation from %s and discards signed material",
    (target: "editing" | "reviewing" | "signing" | "signed") => {
      const paths: Record<typeof target, TxSigningEvent[]> = {
        editing: [],
        reviewing: [{ type: "REVIEW", requestId: "tx_1" }],
        signing: [{ type: "REVIEW" }, { type: "SIGN" }],
        signed: [
          { type: "REVIEW" },
          { type: "SIGN" },
          { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH },
        ],
      };
      const before = run(paths[target]);
      expect(before.state).toBe(target);

      const cancelled = txSigningReducer(before, { type: "CANCEL" });
      expect(cancelled.state).toBe("cancelled");
      expect(cancelled.signedXdr).toBeNull();
      expect(cancelled.txHash).toBeNull();
      expect(cancelled.requestId).toBeNull();
      expect(cancelled.failure).toBeNull();
    },
  );

  it.each(["submitting", "submitted"] as const)(
    "does not allow cancellation from %s",
    (target: "submitting" | "submitted") => {
      const ctx = run([
        { type: "REVIEW" },
        { type: "SIGN" },
        { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH },
        { type: "SUBMIT" },
        ...(target === "submitted" ? [{ type: "SUBMITTED" } as const] : []),
      ]);
      expect(ctx.state).toBe(target);
      expect(txSigningReducer(ctx, { type: "CANCEL" })).toBe(ctx);
    },
  );

  it("records signing failures as not_submitted and lets the user edit to retry", () => {
    const failed = run([
      { type: "REVIEW" },
      { type: "SIGN" },
      { type: "FAIL", error: ERROR },
    ]);
    expect(failed.state).toBe("failed");
    expect(failed.failure).toEqual({
      stage: "signing",
      outcome: "not_submitted",
      error: ERROR,
    });
    expect(getFailureRecovery(failed.failure!.outcome)).toBe("retry-sign");

    const edited = txSigningReducer(failed, { type: "BACK_TO_EDIT" });
    expect(edited.state).toBe("editing");
    expect(edited.failure).toBeNull();
  });

  it("distinguishes rejected submission from an indeterminate one", () => {
    const submitting = run([
      { type: "REVIEW" },
      { type: "SIGN" },
      { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH },
      { type: "SUBMIT" },
    ]);

    const rejected = txSigningReducer(submitting, {
      type: "FAIL",
      error: { code: "tx_bad_seq", message: "Bad sequence" },
    });
    expect(rejected.failure?.stage).toBe("submitting");
    expect(rejected.failure?.outcome).toBe("rejected");
    expect(getFailureRecovery(rejected.failure!.outcome)).toBe("edit");
    expect(txSigningReducer(rejected, { type: "BACK_TO_EDIT" }).state).toBe("editing");

    const indeterminate = txSigningReducer(submitting, {
      type: "FAIL",
      error: ERROR,
      indeterminate: true,
    });
    expect(indeterminate.failure?.outcome).toBe("indeterminate");
    expect(getFailureRecovery(indeterminate.failure!.outcome)).toBe("check-status");
    // Must not rebuild/re-sign: check status by txHash instead.
    expect(indeterminate.txHash).toBe(TX_HASH);
    expect(txSigningReducer(indeterminate, { type: "BACK_TO_EDIT" })).toBe(indeterminate);
  });

  it("treats a failure after submission as indeterminate", () => {
    const submitted = run([
      { type: "REVIEW" },
      { type: "SIGN" },
      { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH },
      { type: "SUBMIT" },
      { type: "SUBMITTED" },
    ]);
    const failed = txSigningReducer(submitted, { type: "FAIL", error: ERROR });
    expect(failed.failure).toEqual({
      stage: "submitted",
      outcome: "indeterminate",
      error: ERROR,
    });
    expect(txSigningReducer(failed, { type: "BACK_TO_EDIT" })).toBe(failed);
  });

  it.each(["confirmed", "failed", "cancelled"] as const)(
    "resets cleanly to editing from %s",
    (target: "confirmed" | "failed" | "cancelled") => {
      const paths: Record<typeof target, TxSigningEvent[]> = {
        confirmed: [
          { type: "REVIEW" },
          { type: "SIGN" },
          { type: "SIGNED", signedXdr: SIGNED_XDR, txHash: TX_HASH },
          { type: "SUBMIT" },
          { type: "SUBMITTED" },
          { type: "CONFIRM", ledger: 7 },
        ],
        failed: [{ type: "REVIEW" }, { type: "FAIL", error: ERROR }],
        cancelled: [{ type: "REVIEW" }, { type: "CANCEL" }],
      };
      const before = run(paths[target]);
      expect(before.state).toBe(target);
      const reset = txSigningReducer(before, { type: "RESET" });
      expect(reset).toEqual(initialTxSigningContext());
    },
  );
});

describe("transaction signing UI descriptors", () => {
  it("describes every state", () => {
    for (const state of TX_SIGNING_STATES) {
      const ui = TX_SIGNING_UI[state];
      expect(ui).toBeDefined();
      expect(ui.title.length).toBeGreaterThan(0);
      expect(ui.description.length).toBeGreaterThan(0);
    }
  });

  it("keeps the table and UI in sync with legal transitions", () => {
    for (const state of TX_SIGNING_STATES) {
      const ui = TX_SIGNING_UI[state];
      expect(ui.canCancel).toBe(canTransition(state, "CANCEL"));
      if (ui.busy) expect(ui.primaryAction).toBeNull();
    }
  });

  it("never offers an action in irreversible states", () => {
    for (const state of ["submitting", "submitted"] as const) {
      const ui = TX_SIGNING_UI[state];
      expect(ui.busy).toBe(true);
      expect(ui.canCancel).toBe(false);
      expect(ui.primaryAction).toBeNull();
      expect(ui.secondaryAction).toBeNull();
    }
    expect(TX_SIGNING_UI.cancelled.tone).toBe("warning");
    expect(TX_SIGNING_UI.failed.tone).toBe("error");
    expect(TX_SIGNING_UI.confirmed.tone).toBe("success");
  });

  it("every state has at least one outgoing transition", () => {
    for (const state of TX_SIGNING_STATES) {
      expect(Object.keys(TX_SIGNING_TRANSITIONS[state as TxSigningState]).length).toBeGreaterThan(0);
    }
  });
});
