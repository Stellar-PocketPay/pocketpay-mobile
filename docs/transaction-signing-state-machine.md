# Transaction Signing State Machine

This document defines the canonical state model for signing and submitting a mobile payment. It keeps **signing** (local cryptographic operation on the device) separate from **submission** (broadcasting the signed envelope to Horizon), so the UI and future SDK integrations never conflate "signed" with "sent" or "confirmed".

Typed implementation: [`src/features/payments/transactionSigningState.ts`](../src/features/payments/transactionSigningState.ts)
Tests: [`src/features/payments/transactionSigningState.test.ts`](../src/features/payments/transactionSigningState.test.ts)

## States

| State | Meaning | Signed material |
|---|---|---|
| `editing` | User enters or corrects payment details. Local validation only. | None |
| `reviewing` | User verifies recipient, amount, fee, and network. No secret key is read. | None |
| `signing` | Device signs the unsigned transaction locally (SecureStore key, hardware, or external signer). | Being produced |
| `signed` | A valid signed Stellar envelope and its hash exist locally, but nothing has been broadcast. | `signedXdr`, `txHash` |
| `submitting` | The signed envelope is being broadcast to Horizon. | Preserved verbatim |
| `submitted` | Horizon accepted the transaction; waiting for ledger confirmation / status polling. | Preserved |
| `confirmed` | Transaction is included in a ledger and has a final result. | Preserved |
| `failed` | A step failed. `failure.stage` and `failure.outcome` record where and how. | Preserved if signed |
| `cancelled` | User cancelled before broadcast. No transaction was sent. | Discarded |

## State Diagram

```mermaid
stateDiagram-v2
    [*] --> editing
    editing --> reviewing: REVIEW
    reviewing --> editing: BACK_TO_EDIT
    reviewing --> signing: SIGN
    reviewing --> failed: FAIL
    reviewing --> cancelled: CANCEL
    signing --> signed: SIGNED(signedXdr, txHash)
    signing --> failed: FAIL
    signing --> cancelled: CANCEL
    signed --> submitting: SUBMIT
    signed --> failed: FAIL
    signed --> cancelled: CANCEL
    submitting --> submitted: SUBMITTED
    submitting --> failed: FAIL
    submitted --> confirmed: CONFIRM(ledger?)
    submitted --> failed: FAIL
    confirmed --> editing: RESET
    failed --> editing: BACK_TO_EDIT (unless indeterminate)
    failed --> editing: RESET
    cancelled --> editing: RESET
```

Cancellation is legal only in `editing`, `reviewing`, `signing`, and `signed` — i.e. before the signed envelope is broadcast. Once `SUBMIT` has fired, the flow cannot be cancelled; a network failure is recorded in `failed` with an outcome describing whether the transaction might already be on the network.

## State Transition Table

| From | Event | To | Guard / notes |
|---|---|---|---|
| `editing` | `REVIEW` | `reviewing` | Optionally sets `requestId`. |
| `editing` | `CANCEL` | `cancelled` | Leaves the payment form. |
| `reviewing` | `BACK_TO_EDIT` | `editing` | Clears `requestId`. |
| `reviewing` | `SIGN` | `signing` | Only entry point into signing. |
| `reviewing` | `FAIL` | `failed` | `outcome = not_submitted`. |
| `reviewing` | `CANCEL` | `cancelled` | |
| `signing` | `SIGNED` | `signed` | Requires `signedXdr` and `txHash`; signing cannot repeat. |
| `signing` | `FAIL` | `failed` | `outcome = not_submitted`. |
| `signing` | `CANCEL` | `cancelled` | Only honoured before broadcast; the caller must not submit. |
| `signed` | `SUBMIT` | `submitting` | Only way to reach the network; submits `signedXdr` verbatim. |
| `signed` | `FAIL` | `failed` | `outcome = not_submitted`. |
| `signed` | `CANCEL` | `cancelled` | Discards `signedXdr` and `txHash`. |
| `submitting` | `SUBMITTED` | `submitted` | Horizon accepted the envelope. |
| `submitting` | `FAIL` | `failed` | `indeterminate: true` → `indeterminate`, otherwise `rejected`. |
| `submitted` | `CONFIRM` | `confirmed` | Optionally records `ledger`. |
| `submitted` | `FAIL` | `failed` | Always `indeterminate`: accepted but confirmation not observed. |
| `confirmed` | `RESET` | `editing` | Fresh context for the next payment. |
| `failed` | `BACK_TO_EDIT` | `editing` | Ignored when `failure.outcome === "indeterminate"`. |
| `failed` | `RESET` | `editing` | Dismisses the failure and starts fresh. |
| `cancelled` | `RESET` | `editing` | |

Any event not listed for the current state is ignored and returns the same context unchanged. In particular `SIGN` is illegal in `signed`, and `SUBMIT` is illegal everywhere except `signed`, preventing double-signing and double-submission.

## Failure Outcomes and Recovery

`FAIL` records the state it occurred in (`failure.stage`) and an outcome:

| Stage | Outcome | Meaning | Safe recovery (`getFailureRecovery`) |
|---|---|---|---|
| `reviewing`, `signing`, `signed` | `not_submitted` | Nothing was broadcast. | `retry-sign`: rebuild/review and sign again. |
| `submitting` (default) | `rejected` | Horizon explicitly rejected the transaction (e.g. `tx_bad_seq`). | `edit`: correct details and create a new transaction. |
| `submitting` with `indeterminate: true` | `indeterminate` | Broadcast timed out or connection dropped; the transaction may be on-chain. | `check-status`: query Horizon by `txHash`; do not rebuild or re-sign. |
| `submitted` | `indeterminate` | Accepted by Horizon but confirmation failed or timed out. | `check-status`: poll the existing `txHash`. |

For indeterminate failures the UI must keep the known `txHash` visible and must not offer "retry" or "edit and resubmit". Re-submitting a different transaction for the same payment risks a double spend.

## UI Behaviour Per State

Typed descriptors live in `TX_SIGNING_UI`. The UI should derive its copy and actions from the state rather than from local booleans.

| State | Title / copy | Controls | Busy | Cancel | Hash shown |
|---|---|---|---|---|---|
| `editing` | "Edit Payment" — details editable, nothing signed or sent. | Primary: **Review Transaction**. Secondary: **Cancel**. Field validation inline. | No | Yes | No |
| `reviewing` | "Review Transaction" — verify amount, recipient, fee, network before signing. | Primary: **Sign Transaction**. Secondary: **Back to Edit**. | No | Yes | No |
| `signing` | "Signing..." — local signing in progress, key never leaves SecureStore. | Secondary: **Cancel Signing**. No primary action. | Yes | Yes | No |
| `signed` | "Transaction Signed" — envelope ready, not broadcast, will be sent verbatim. | Secondary: **Cancel**. No primary action. | Yes | Yes | Yes |
| `submitting` | "Submitting to Network..." — broadcast in progress, cancellation no longer possible. | None. Disable navigation away. | Yes | No | Yes |
| `submitted` | "Awaiting Confirmation" — accepted by Horizon, waiting for ledger. | None. Never offer submit again. | Yes | No | Yes |
| `confirmed` | "Transaction Confirmed" — success receipt, refresh wallet. | Primary: **Done** / receipt / explorer link. | No | No | Yes |
| `failed` | "Transaction Failed" — safe error copy plus recovery from the outcome table above. | Primary: **Try Again** (or **Check Status** for indeterminate). Secondary: **Go Back**. | No | No | If signed |
| `cancelled` | "Cancelled" — nothing was sent; signed material was discarded. | Primary: **Go Back**. | No | No | No |

Accessibility and UI-state conventions from [`ui-states.md`](./ui-states.md) apply: in-flight states announce the phase and show a spinner, error text is not colour-only, and irreversible phases block navigation and duplicate actions.

## Alignment With Stellar SDK Lifecycle

The state names map directly onto the Stellar transaction lifecycle:

1. **Build (unsigned)** — `Server.loadAccount()`, `Server.fetchBaseFee()`, `TransactionBuilder` with network passphrase and timeout. This happens during `reviewing`; `editing` only holds form data.
2. **Sign** — `Transaction.sign(keypair)` or an external/hardware signer produces a signed `Transaction` envelope. This is the only work done in `signing`. Once signed, the envelope's operations, fee, sequence, and memo are immutable; additional signatures may be added, but the transaction cannot be edited. That is why `signed` is a distinct state: any change requires discarding it and returning to `editing`/`reviewing` for a fresh signature.
3. **Submit** — `Server.submitTransaction(signedTx)` sends the signed XDR. This runs only in `submitting`. `signedXdr`/`txHash` are pre-computed from the signed transaction (the hash is known before broadcast), which is what makes indeterminate failure recovery possible.
4. **Result / confirmation** — Horizon's classic `submitTransaction` is synchronous: it resolves once the transaction is included in a ledger (or throws with `result_codes`). With this API, `SUBMITTED` and `CONFIRM` can fire back-to-back from the same response, with `CONFIRM` carrying the ledger from the response; the states remain separate so the UI can paint progress and so asynchronous SDK flows fit without redesign. If the app later uses an async send-and-poll SDK API (e.g. Soroban `sendTransaction` + `getTransaction` polling), `submitted` is the pending window until polling returns `SUCCESS` (→ `confirmed`) or a final failure (→ `failed`, `indeterminate`). SDK-level simulation/assembly failures occur before `signing` and map to `reviewing` → `failed` (`not_submitted`).

### Relationship to the Existing Signer Flow

The existing `useSignerStore` / `useSignerHandoff` (`HandoffPhase`: `idle`, `review`, `handoff`, `signing`, `submitting`, `confirming`, `completed`, `failed`, `cancelled`) predates this model and currently calls `sendXlmTransaction()`, which builds, signs, and submits in one function (noted as limitation 3 in [`signer-handoff-design.md`](./signer-handoff-design.md)). Mapping for migration:

| Existing `HandoffPhase` | Canonical state |
|---|---|
| `idle` | `editing` |
| `review` | `reviewing` |
| `handoff` | `reviewing` → `signing` (external signer handoff happens before signing starts) |
| `signing` | `signing` → `signed` (split once build/sign/submit are separated) |
| `submitting` | `submitting` → `submitted` |
| `confirming` | `submitted` |
| `completed` | `confirmed` |
| `failed` | `failed` (carry failure stage/outcome) |
| `cancelled` | `cancelled` |

Adopting the canonical model in the flow requires splitting `sendXlmTransaction()` into build/sign and submit functions; until then the typed module and this document are the reference contract for new payment work and SDK integration.

## Related Documentation

- [Signer Handoff Design](./signer-handoff-design.md)
- [Signing Confirmation Flow](./signing-confirmation-flow.md)
- [UI State Catalogue](./ui-states.md)
- [Pending Transaction Queue](./pending-transaction-queue.md)
- [Error Handling](./error-handling.md)
