import { AppError } from '../utils/errors.js';

/**
 * Returns the proof with the highest version_number, or null if none.
 */
export function getLatestProof(proofs = []) {
  if (!Array.isArray(proofs) || proofs.length === 0) return null;
  return [...proofs].sort((a, b) => Number(b.version_number) - Number(a.version_number))[0];
}

/**
 * Enforces that the LATEST proof version exists and has status === 'approved'.
 * Historical approvals on superseded versions do NOT unlock production.
 */
export function assertLatestProofApproved(proofs = []) {
  const latest = getLatestProof(proofs);
  if (!latest) {
    throw new AppError(
      'Production is locked. No proof version exists for this order yet.',
      403,
      'PROOF_APPROVAL_GATE_LOCKED'
    );
  }
  if (latest.status !== 'approved') {
    throw new AppError(
      `Production is locked. Latest proof V${latest.version_number} is "${latest.status}" and must be approved by the customer.`,
      403,
      'PROOF_APPROVAL_GATE_LOCKED'
    );
  }
  return latest;
}
