import { estimateEnrollmentSendTimes } from '../sequenceHelpers.js';

const due = '2026-12-10T09:28:00.000Z';
const at = (min) => new Date(Date.parse(due) + min * 60 * 1000).toISOString();
const NOW = Date.parse(due) - 60 * 60 * 1000;

describe('expected send times', () => {
  it('spaces people who are due together by the gap, in enrollment order', () => {
    const rows = [
      { id: 'b', status: 'ACTIVE', next_action_at: due, enrolled_at: '2026-12-10T09:00:02Z' },
      { id: 'a', status: 'ACTIVE', next_action_at: due, enrolled_at: '2026-12-10T09:00:01Z' },
      { id: 'c', status: 'ACTIVE', next_action_at: due, enrolled_at: '2026-12-10T09:00:03Z' },
      { id: 'done', status: 'COMPLETED', next_action_at: null },
    ];
    const times = estimateEnrollmentSendTimes(rows, 5, { now: NOW });
    expect(times.get('a')).toBe(at(0));
    expect(times.get('b')).toBe(at(5));
    expect(times.get('c')).toBe(at(10));
    expect(times.has('done')).toBe(false);
  });

  it('waits one gap after the last email sent', () => {
    const rows = [
      { id: 'sent', status: 'COMPLETED', last_action_at: at(-2) },
      { id: 'a', status: 'ACTIVE', next_action_at: due },
    ];
    expect(estimateEnrollmentSendTimes(rows, 5, { now: NOW }).get('a')).toBe(at(3));
  });

  it('starts from now when the due time has already passed', () => {
    const rows = [{ id: 'a', status: 'ACTIVE', next_action_at: due }, { id: 'b', status: 'ACTIVE', next_action_at: due }];
    const now = Date.parse(due) + 20 * 60 * 1000;
    const times = estimateEnrollmentSendTimes(rows, 5, { now });
    expect(times.get('a')).toBe(at(20));
    expect(times.get('b')).toBe(at(25));
  });

  it('shows nothing extra when no gap is set', () => {
    expect(estimateEnrollmentSendTimes([{ id: 'a', status: 'ACTIVE', next_action_at: due }], '').size).toBe(0);
  });
});
