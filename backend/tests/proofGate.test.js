import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertLatestProofApproved, getLatestProof } from '../src/services/proofGate.js';

describe('Proof Approval Gate Security (Latest-Version Enforcement)', () => {
  it('blocks production when no proofs exist or V1 is pending', () => {
    assert.throws(() => assertLatestProofApproved([]), { code: 'PROOF_APPROVAL_GATE_LOCKED' });
    assert.throws(
      () => assertLatestProofApproved([{ id: 'p1', version_number: 1, status: 'pending' }]),
      { code: 'PROOF_APPROVAL_GATE_LOCKED' }
    );
  });

  it('allows V1 when approved, then blocks when V2 is created or revision_requested', () => {
    const v1Approved = [{ id: 'p1', version_number: 1, status: 'approved' }];
    assert.equal(assertLatestProofApproved(v1Approved).id, 'p1');

    // Even if V1 still says approved in a legacy row, V2 pending MUST block production
    const v2Pending = [
      { id: 'p1', version_number: 1, status: 'approved' },
      { id: 'p2', version_number: 2, status: 'pending' }
    ];
    assert.equal(getLatestProof(v2Pending).id, 'p2');
    assert.throws(() => assertLatestProofApproved(v2Pending), { code: 'PROOF_APPROVAL_GATE_LOCKED' });

    // Approving V2 unlocks production
    const v2Approved = [
      { id: 'p1', version_number: 1, status: 'superseded' },
      { id: 'p2', version_number: 2, status: 'approved' }
    ];
    assert.equal(assertLatestProofApproved(v2Approved).id, 'p2');

    // Creating V3 (or requesting revision) re-locks production
    const v3Revision = [
      { id: 'p1', version_number: 1, status: 'superseded' },
      { id: 'p2', version_number: 2, status: 'superseded' },
      { id: 'p3', version_number: 3, status: 'revision_requested' }
    ];
    assert.throws(() => assertLatestProofApproved(v3Revision), { code: 'PROOF_APPROVAL_GATE_LOCKED' });
  });
});
