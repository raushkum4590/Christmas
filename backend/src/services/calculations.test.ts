import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { financialSummary, requirementProgress } from './calculations.js';

describe('requirementProgress - contribution splitting', () => {
  it('two contributors of 100 complete a 200 target', () => {
    const p = requirementProgress(200, [100, 100]);
    assert.equal(p.receivedAmount, 200);
    assert.equal(p.pendingAmount, 0);
    assert.equal(p.status, 'completed');
    assert.equal(p.percent, 100);
  });

  it('a partial contribution leaves the rest pending', () => {
    const p = requirementProgress(200, [100]);
    assert.equal(p.receivedAmount, 100);
    assert.equal(p.pendingAmount, 100);
    assert.equal(p.status, 'partial');
    assert.equal(p.percent, 50);
  });

  it('the same person contributing several times is summed', () => {
    const p = requirementProgress(500, [150, 150, 100]);
    assert.equal(p.receivedAmount, 400);
    assert.equal(p.pendingAmount, 100);
    assert.equal(p.status, 'partial');
  });

  it('no contributions is pending', () => {
    const p = requirementProgress(1000, []);
    assert.equal(p.status, 'pending');
    assert.equal(p.pendingAmount, 1000);
    assert.equal(p.percent, 0);
  });

  it('over-collection is reported as excess, pending never negative', () => {
    const p = requirementProgress(200, [150, 100]);
    assert.equal(p.pendingAmount, 0);
    assert.equal(p.excessAmount, 50);
    assert.equal(p.percent, 100);
    assert.equal(p.status, 'completed');
  });

  it('handles paise without floating point drift', () => {
    const p = requirementProgress(0.3, [0.1, 0.2]);
    assert.equal(p.receivedAmount, 0.3);
    assert.equal(p.pendingAmount, 0);
    assert.equal(p.status, 'completed');
  });
});

describe('financialSummary', () => {
  const reqs = [
    requirementProgress(200, [100, 100]), // completed
    requirementProgress(30000, [20000]), // partial
    requirementProgress(19800, [14800]), // partial
    requirementProgress(0, []), // pending
  ];

  it('matches the specification example (50,000 target, 35,000 received, 12,000 spent)', () => {
    const s = financialSummary(reqs, 12000);
    assert.equal(s.totalTarget, 50000);
    assert.equal(s.totalReceived, 35000);
    assert.equal(s.totalPending, 15000);
    assert.equal(s.totalExpenses, 12000);
    assert.equal(s.remainingBalance, 23000);
    assert.equal(s.completionPercent, 70);
  });

  it('never treats pending money as received in the balance', () => {
    const s = financialSummary([requirementProgress(10000, [])], 2500);
    assert.equal(s.totalReceived, 0);
    assert.equal(s.totalPending, 10000);
    assert.equal(s.remainingBalance, -2500);
  });

  it('excess on one requirement does not inflate completion of the overall target', () => {
    const s = financialSummary([requirementProgress(100, [300]), requirementProgress(100, [])], 0);
    assert.equal(s.totalReceived, 300);
    assert.equal(s.totalPending, 100);
    assert.equal(s.completionPercent, 50);
  });

  it('counts statuses', () => {
    const s = financialSummary(reqs, 0);
    assert.equal(s.completedCount, 1);
    assert.equal(s.partialCount, 2);
    assert.equal(s.pendingCount, 1);
    assert.equal(s.requirementCount, 4);
  });
});
