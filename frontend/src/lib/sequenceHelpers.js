/** Multi-touch outreach sequence helpers — labels, scheduling, templates, variants. */

export const SEQUENCE_STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export const ENROLLMENT_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REMOVED', label: 'Removed' },
];

/** P1 email + P2 manual LinkedIn/call step types. */
export const STEP_TYPES = [
  { value: 'AUTO_EMAIL', label: 'Email', phase: 1 },
  { value: 'AB_EMAIL', label: 'A/B Email', phase: 1 },
  { value: 'LINKEDIN_CONNECTION', label: 'LinkedIn Connection', phase: 2 },
  { value: 'LINKEDIN_MESSAGE', label: 'LinkedIn Message', phase: 2 },
  { value: 'LINKEDIN_FOLLOWUP', label: 'LinkedIn Follow-up', phase: 2 },
  { value: 'CALL', label: 'Call Task', phase: 2 },
];

export const EMAIL_EVENT_LABELS = {
  SENT: 'Sent',
  DELIVERED: 'Delivered',
  OPENED: 'Opened',
  CLICKED: 'Clicked',
  REPLIED: 'Replied',
  BOUNCED: 'Bounced',
  UNSUBSCRIBED: 'Unsubscribed',
  PENDING: 'Pending',
};

/** Normalize Resend-style bounce_type for display badges. */
export function formatBounceTypeLabel(bounceType) {
  if (bounceType == null || bounceType === '') return null;
  const key = String(bounceType).trim().toLowerCase();
  if (key === 'permanent' || key === 'hard') return 'Permanent';
  if (key === 'transient' || key === 'temporary' || key === 'soft') return 'Transient';
  const raw = String(bounceType).trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatBounceSubtypeLabel(subtype) {
  if (subtype == null || subtype === '') return null;
  const raw = String(subtype).trim();
  // NoEmail → No Email; MailboxFull → Mailbox Full
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function metadataBounceBlob(meta) {
  if (!meta || typeof meta !== 'object') return {};
  return meta.bounce || meta.data?.bounce || meta;
}

/** Prefer bounce_reason; fall back to nested event_metadata when API omits top-level fields. */
export function resolveBounceReasonText(event) {
  if (!event) return null;
  const direct = event.bounce_reason ?? event.reason ?? null;
  if (direct != null && String(direct).trim()) return String(direct).trim();

  const meta = event.event_metadata || event.metadata || null;
  const bounce = metadataBounceBlob(meta);
  const nested = bounce.reason ?? bounce.message ?? meta?.reason ?? meta?.message ?? null;
  if (nested != null && String(nested).trim()) return String(nested).trim();
  return null;
}

/** Short UX hint for operators — optional, based on type/subtype/reason text. */
export function bounceReasonHint(event) {
  if (!event) return null;
  const type = String(event.bounce_type || '').toLowerCase();
  const subtype = String(event.bounce_subtype || '').toLowerCase().replace(/[_\s-]/g, '');
  const reason = String(resolveBounceReasonText(event) || '').toLowerCase();

  if (type.includes('suppress') || subtype.includes('suppress') || reason.includes('suppress')) {
    return 'Suppressed — Resend blocked further sends to this address.';
  }
  if (
    type.includes('transient')
    || type.includes('soft')
    || subtype.includes('mailboxfull')
    || reason.includes('mailbox full')
    || reason.includes('full')
  ) {
    return 'Temporary issue — try again later (e.g. mailbox full).';
  }
  if (
    type.includes('permanent')
    || type.includes('hard')
    || subtype.includes('noemail')
    || reason.includes('not found')
    || reason.includes('does not exist')
    || reason.includes('invalid')
  ) {
    return 'Likely a bad or invalid email address.';
  }
  return null;
}

export const TEMPLATE_VARIABLES = [
  { key: 'first_name', label: 'First Name' },
  { key: 'last_name', label: 'Last Name' },
  { key: 'company_name', label: 'Company Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'owner_name', label: 'Owner Name' },
  { key: 'job_title', label: 'Job Title' },
];

export const SEND_DAYS = [
  { bit: 1, label: 'Mon' },
  { bit: 2, label: 'Tue' },
  { bit: 4, label: 'Wed' },
  { bit: 8, label: 'Thu' },
  { bit: 16, label: 'Fri' },
  { bit: 32, label: 'Sat' },
  { bit: 64, label: 'Sun' },
];

export const DEFAULT_SEND_DAYS = 62;

export const CALL_STATUSES = [
  { value: 'connected', label: 'Connected' },
  { value: 'no_answer', label: 'No Answer' },
  { value: 'busy', label: 'Busy' },
  { value: 'callback_requested', label: 'Callback Requested' },
  { value: 'wrong_number', label: 'Wrong Number' },
  { value: 'not_interested', label: 'Not Interested' },
];

export const LINKEDIN_STATUSES = [
  { value: 'not_connected', label: 'Not Connected' },
  { value: 'pending', label: 'Request Sent' },
  { value: 'connected', label: 'Connected' },
];

export function sequenceStatusLabel(status) {
  return SEQUENCE_STATUSES.find((s) => s.value === status)?.label || status || '—';
}

export function enrollmentStatusLabel(status) {
  return ENROLLMENT_STATUSES.find((s) => s.value === status)?.label || status || '—';
}

export function enrollmentStatusKey(status) {
  return String(status || '').trim().toUpperCase();
}

/** Still in the sequence (active, paused, failed, replied) — not already finished or removed. */
export function canRemoveEnrollment(status) {
  const key = enrollmentStatusKey(status);
  return Boolean(key) && key !== 'REMOVED' && key !== 'COMPLETED';
}

export function canMarkEnrollmentReplied(status) {
  const key = enrollmentStatusKey(status);
  return key === 'ACTIVE' || key === 'PAUSED';
}

export function canResumeEnrollment(status) {
  return enrollmentStatusKey(status) === 'PAUSED';
}

/** When a sequence is activated or paused, which enrollments should follow that status. */
export function enrollmentsMatchingStatuses(enrollments = [], statuses = []) {
  const allowed = new Set((statuses || []).map((status) => enrollmentStatusKey(status)));
  return (enrollments || []).filter((row) => allowed.has(enrollmentStatusKey(row?.status)));
}

export function enrollmentStatusesToSyncWithSequence(sequenceStatus) {
  const next = enrollmentStatusKey(sequenceStatus);
  if (next === 'ACTIVE') return { from: ['PAUSED'], to: 'ACTIVE' };
  if (next === 'PAUSED') return { from: ['ACTIVE'], to: 'PAUSED' };
  return null;
}

export function stepTypeLabel(type) {
  return STEP_TYPES.find((s) => s.value === type)?.label || type || '—';
}

export function formatSendDays(sendDays) {
  if (!sendDays) return '—';
  const labels = SEND_DAYS.filter((d) => sendDays & d.bit).map((d) => d.label);
  return labels.length ? labels.join(', ') : '—';
}

const TIMEZONE_ALIASES = {
  'Asia/Calcutta': 'Asia/Kolkata',
};

/** Common IANA zones shown first; full browser list appended when available. */
const PRIORITY_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

/** Friendly labels for common zones (IST, US, UK, Europe, etc.). */
export const TIMEZONE_LABELS = {
  UTC: 'UTC (Coordinated Universal Time)',
  'Asia/Kolkata': 'IST — India (Asia/Kolkata)',
  'Asia/Dubai': 'GST — Dubai (Asia/Dubai)',
  'Asia/Singapore': 'SGT — Singapore',
  'Asia/Tokyo': 'JST — Tokyo',
  'Asia/Shanghai': 'CST — China (Shanghai)',
  'Asia/Hong_Kong': 'HKT — Hong Kong',
  'Europe/London': 'UK — London (GMT/BST)',
  'Europe/Paris': 'Europe — Paris (CET/CEST)',
  'Europe/Berlin': 'Europe — Berlin (CET/CEST)',
  'America/New_York': 'US Eastern — New York (EST/EDT)',
  'America/Chicago': 'US Central — Chicago (CST/CDT)',
  'America/Denver': 'US Mountain — Denver (MST/MDT)',
  'America/Los_Angeles': 'US Pacific — Los Angeles (PST/PDT)',
  'America/Sao_Paulo': 'Brazil — São Paulo',
  'Australia/Sydney': 'Australia — Sydney (AEST/AEDT)',
  'Pacific/Auckland': 'New Zealand — Auckland',
};

/** Canonical IANA timezone (e.g. Asia/Calcutta → Asia/Kolkata). */
export function normalizeSequenceTimezone(timezone) {
  const value = String(timezone || 'UTC').trim() || 'UTC';
  return TIMEZONE_ALIASES[value] || value;
}

/** Dropdown / display label for an IANA timezone. */
export function formatTimezoneLabel(timezone) {
  const tz = normalizeSequenceTimezone(timezone);
  return TIMEZONE_LABELS[tz] || tz;
}

/** Sorted IANA timezone options for sequence / step dropdowns. */
export function listSequenceTimezones(extra) {
  const set = new Set(PRIORITY_TIMEZONES);
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
      for (const tz of Intl.supportedValuesOf('timeZone')) set.add(tz);
    }
  } catch {
    /* older runtimes */
  }
  if (extra) set.add(normalizeSequenceTimezone(extra));
  const priority = PRIORITY_TIMEZONES.filter((tz) => set.has(tz));
  const rest = [...set].filter((tz) => !PRIORITY_TIMEZONES.includes(tz)).sort((a, b) => a.localeCompare(b));
  return [...priority, ...rest];
}

/** HTML time input → HH:MM:SS for API. */
export function normalizeScheduledTime(time) {
  if (!time) return null;
  const parts = String(time).trim().split(':');
  if (parts.length < 2) return null;
  const hh = parts[0].padStart(2, '0');
  const mm = parts[1].padStart(2, '0');
  const ss = (parts[2] || '00').padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Wall-clock date + time in an IANA timezone → UTC ISO string for the API.
 * Example: 2026-08-31, 10:18, Asia/Kolkata → 2026-08-31T04:48:00.000Z
 */
export function buildScheduledAtIso(scheduledDate, scheduledTime, timezone) {
  if (!scheduledDate || !scheduledTime) return null;
  const time = normalizeScheduledTime(scheduledTime);
  if (!time) return null;
  const tz = normalizeSequenceTimezone(timezone);
  const [year, month, day] = scheduledDate.split('-').map(Number);
  const [hour, minute, second] = time.split(':').map(Number);
  if (!year || !month || !day) return null;

  let guessMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  for (let i = 0; i < 4; i += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(guessMs)).map((p) => [p.type, p.value]),
    );
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    guessMs += Date.UTC(year, month - 1, day, hour, minute, second) - asUtc;
  }

  return new Date(guessMs).toISOString();
}

/** Display an API instant in the sequence/step timezone (not browser default). */
export function formatDateTimeInTimezone(iso, timezone) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: normalizeSequenceTimezone(timezone),
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

/** ISO instant → value for `<input type="datetime-local">` in the given timezone. */
export function isoToDatetimeLocalInput(iso, timezone) {
  if (!iso) return '';
  const tz = normalizeSequenceTimezone(timezone);
  const date = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}`;
}

/** `<input type="datetime-local">` wall time in timezone → UTC ISO for API. */
export function datetimeLocalInputToIso(localValue, timezone) {
  if (!localValue) return null;
  const [datePart, timePart] = String(localValue).split('T');
  if (!datePart || !timePart) return null;
  return buildScheduledAtIso(datePart, timePart, timezone);
}

/** Compare API timestamps (ISO strings) within one minute. */
export function sameScheduleInstant(a, b) {
  if (!a || !b) return false;
  const aMs = new Date(a).getTime();
  const bMs = new Date(b).getTime();
  if (!Number.isFinite(aMs) || !Number.isFinite(bMs)) return false;
  return Math.abs(aMs - bMs) < 60_000;
}

/** JS Date.getUTCDay()-style: 0=Sun … 6=Sat → SEND_DAYS bit. */
export function weekdayBitFromJsDay(jsDay) {
  const day = Number(jsDay);
  if (day === 0) return 64;
  if (day >= 1 && day <= 6) return 1 << (day - 1);
  return 0;
}

function wallClockPartsInTimezone(isoOrDate, timezone) {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: normalizeSequenceTimezone(timezone),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      weekday: 'short',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}:${parts.second || '00'}`,
    jsDay: weekdayMap[parts.weekday] ?? null,
  };
}

function minutesFromTime(time) {
  const normalized = normalizeScheduledTime(time);
  if (!normalized) return null;
  const [hh, mm] = normalized.split(':').map(Number);
  return (hh * 60) + mm;
}

export function addDaysToDateString(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
  return utc.toISOString().slice(0, 10);
}

/** Whole calendar days from `from` to `to` (`YYYY-MM-DD`). */
export function diffDateStringsInDays(from, to) {
  if (!from || !to) return null;
  const [fy, fm, fd] = String(from).split('-').map(Number);
  const [ty, tm, td] = String(to).split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return null;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

export const SCHEDULE_MODE_DATE = 'date';
export const SCHEDULE_MODE_AFTER_PREVIOUS = 'after_previous';

export function isAfterPreviousSchedule(step, stepIndex = 0) {
  if (Number(stepIndex) <= 0) return false;
  if (step?.schedule_mode === SCHEDULE_MODE_DATE) return false;
  if (step?.schedule_mode === SCHEDULE_MODE_AFTER_PREVIOUS) return true;
  return step?.wait_value != null && Number.isFinite(Number(step.wait_value));
}

export function stepWaitDays(step) {
  if (step?.wait_days != null && step.wait_days !== '') {
    const n = Number(step.wait_days);
    return Number.isFinite(n) ? n : null;
  }
  if (step?.wait_value != null && step.wait_value !== '') {
    const unit = String(step.wait_unit || 'days').toLowerCase();
    if (unit && !unit.startsWith('day')) return null;
    const n = Number(step.wait_value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * When copying steps, treat calendar gaps as "N days after previous"
 * so the destination can pick a new Step 1 date without inheriting it.
 */
export function inferCopiedStepSchedule(step, previous, index) {
  if (index === 0) {
    return { schedule_mode: SCHEDULE_MODE_DATE, wait_days: null };
  }
  if (step?.schedule_mode === SCHEDULE_MODE_DATE) {
    return { schedule_mode: SCHEDULE_MODE_DATE, wait_days: null };
  }
  const explicitWait = stepWaitDays(step);
  if (
    step?.schedule_mode === SCHEDULE_MODE_AFTER_PREVIOUS
    || (step?.wait_value != null && explicitWait != null)
  ) {
    return {
      schedule_mode: SCHEDULE_MODE_AFTER_PREVIOUS,
      wait_days: explicitWait ?? 1,
    };
  }
  if (previous?.scheduled_date && step?.scheduled_date) {
    const days = diffDateStringsInDays(previous.scheduled_date, step.scheduled_date);
    if (days != null && days >= 0) {
      return { schedule_mode: SCHEDULE_MODE_AFTER_PREVIOUS, wait_days: days };
    }
  }
  return { schedule_mode: SCHEDULE_MODE_DATE, wait_days: null };
}

/** Recompute delay-based dates from the previous step. Step 1 stays a fixed date. */
export function resolveRelativeStepSchedules(steps = []) {
  const next = [];
  for (let i = 0; i < steps.length; i += 1) {
    const step = { ...steps[i], step_order: i + 1 };
    if (i === 0) {
      next.push({
        ...step,
        schedule_mode: SCHEDULE_MODE_DATE,
        wait_days: null,
        wait_value: null,
        wait_unit: null,
      });
      continue;
    }
    const afterPrevious = isAfterPreviousSchedule(step, i);
    if (!afterPrevious) {
      next.push({
        ...step,
        schedule_mode: SCHEDULE_MODE_DATE,
        wait_days: null,
        wait_value: null,
        wait_unit: null,
      });
      continue;
    }
    const wait = Number(stepWaitDays(step) ?? 0);
    const prevDate = next[i - 1]?.scheduled_date;
    next.push({
      ...step,
      schedule_mode: SCHEDULE_MODE_AFTER_PREVIOUS,
      wait_days: wait,
      wait_value: wait,
      wait_unit: 'days',
      scheduled_date: prevDate ? addDaysToDateString(prevDate, wait) : '',
    });
  }
  return next;
}

function stripStepIdentity(step = {}) {
  const {
    id,
    sequence_id,
    created_at,
    updated_at,
    scheduled_at,
    stats,
    ...rest
  } = step;
  return rest;
}

/**
 * Copy steps into another sequence. Drops Step 1's date; keeps content, times,
 * delay gaps, and later absolute dates. Delay dates recalculate after Step 1 is set.
 */
export function copySequenceSteps(sourceSteps = []) {
  const rows = Array.isArray(sourceSteps) ? sourceSteps : [];
  const prepared = rows.map((step, i) => {
    const inferred = inferCopiedStepSchedule(step, rows[i - 1], i);
    const rest = stripStepIdentity(step);
    const variants = Array.isArray(step.variants)
      ? step.variants.map((v) => {
        const { id, step_id, ...variantRest } = v || {};
        return { ...variantRest };
      })
      : step.variants;
    return {
      ...rest,
      id: undefined,
      step_order: i + 1,
      variants,
      schedule_mode: inferred.schedule_mode,
      wait_days: inferred.wait_days,
      wait_value: inferred.schedule_mode === SCHEDULE_MODE_AFTER_PREVIOUS ? inferred.wait_days : null,
      wait_unit: inferred.schedule_mode === SCHEDULE_MODE_AFTER_PREVIOUS ? 'days' : null,
    };
  });
  if (prepared[0]) {
    prepared[0] = {
      ...prepared[0],
      scheduled_date: '',
      scheduled_at: null,
      schedule_mode: SCHEDULE_MODE_DATE,
      wait_days: null,
      wait_value: null,
      wait_unit: null,
    };
  }
  return resolveRelativeStepSchedules(prepared);
}

export function annotateStepSchedules(steps = []) {
  return (steps || []).map((step, i) => {
    if (i === 0) {
      return {
        ...step,
        schedule_mode: SCHEDULE_MODE_DATE,
        wait_days: null,
      };
    }
    if (isAfterPreviousSchedule(step, i)) {
      const wait = Number(stepWaitDays(step) ?? 0);
      return {
        ...step,
        schedule_mode: SCHEDULE_MODE_AFTER_PREVIOUS,
        wait_days: wait,
        wait_value: wait,
        wait_unit: 'days',
      };
    }
    return step;
  });
}

/**
 * Clamp a candidate send instant into the sequence send window / send days.
 * Returns a UTC ISO string, or the original candidate when window data is missing.
 */
export function clampScheduledAtToSendWindow(iso, {
  timezone = 'UTC',
  send_window_start,
  send_window_end,
  send_days = DEFAULT_SEND_DAYS,
} = {}) {
  if (!iso) return null;
  const tz = normalizeSequenceTimezone(timezone);
  const startMin = minutesFromTime(send_window_start);
  const endMin = minutesFromTime(send_window_end);
  const wall = wallClockPartsInTimezone(iso, tz);
  if (!wall) return iso;

  let date = wall.date;
  let minutes = minutesFromTime(wall.time) ?? 0;
  const daysMask = Number(send_days) || DEFAULT_SEND_DAYS;

  for (let i = 0; i < 14; i += 1) {
    const probeIso = buildScheduledAtIso(date, '12:00:00', tz);
    const probe = wallClockPartsInTimezone(probeIso, tz);
    const bit = weekdayBitFromJsDay(probe?.jsDay);
    const dayAllowed = !daysMask || (bit & daysMask);

    if (!dayAllowed) {
      date = addDaysToDateString(date, 1);
      if (startMin != null) minutes = startMin;
      continue;
    }

    if (startMin != null && minutes < startMin) minutes = startMin;
    if (endMin != null && minutes > endMin) {
      date = addDaysToDateString(date, 1);
      minutes = startMin != null ? startMin : 0;
      continue;
    }

    const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    return buildScheduledAtIso(date, `${hh}:${mm}:00`, tz);
  }

  return iso;
}

/**
 * Compute the enrollment next_action_at that should follow a step schedule
 * (and optional send window).
 */
export function enrollmentNextActionFromStep(step, sequence = {}) {
  if (!step?.scheduled_date || !step?.scheduled_time) return null;
  const timezone = normalizeSequenceTimezone(
    step.timezone || sequence.timezone || 'UTC',
  );
  const base = buildScheduledAtIso(step.scheduled_date, step.scheduled_time, timezone);
  if (!base) return null;
  return clampScheduledAtToSendWindow(base, {
    timezone,
    send_window_start: sequence.send_window_start,
    send_window_end: sequence.send_window_end,
    send_days: sequence.send_days,
  });
}

/** Primary schedule label — exact date/time or delay after the previous step. */
export function formatStepSchedule(step, fallbackTimezone = 'UTC') {
  if (!step) return '—';
  const tz = normalizeSequenceTimezone(step.timezone || fallbackTimezone);
  const time = step.scheduled_time;
  const timePart = time ? ` ${String(time).slice(0, 5)}` : '';
  const afterPrevious = isAfterPreviousSchedule(step, Number(step.step_order || 1) - 1);
  if (afterPrevious) {
    const wait = stepWaitDays(step) ?? 0;
    const gap = wait === 1 ? '1 day' : `${wait} days`;
    if (step.scheduled_date) {
      return `${gap} after previous · ${step.scheduled_date}${timePart} (${formatTimezoneLabel(tz)})`;
    }
    return `${gap} after previous step`;
  }
  const date = step.scheduled_date;
  if (!date) return '—';
  return `${date}${timePart} (${formatTimezoneLabel(tz)})`;
}

export const MAX_DAILY_SEND_LIMIT = 50;
export const DAILY_SEND_LIMIT_MAX_ERROR = 'the max limit is 50';
export const DAILY_SEND_LIMIT_HINT = 'Maximum 50 per sequence per day.';
export const MAX_SEND_INTERVAL_MINUTES = 1440;
export const SEND_INTERVAL_HINT =
  'Wait this many minutes after sending to one contact before sending to the next. Example: 5 sends the next email five minutes later.';

export function sendIntervalMinutesFromRecord(row = {}) {
  const raw = row.send_interval_minutes
    ?? row.send_interval_min
    ?? row.interval_minutes
    ?? row.min_send_interval_minutes;
  if (raw == null || raw === '') {
    const seconds = row.send_interval_seconds ?? row.min_send_interval_seconds;
    if (seconds == null || seconds === '') return '';
    const fromSeconds = Number(seconds) / 60;
    return Number.isFinite(fromSeconds) && fromSeconds > 0 ? fromSeconds : '';
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : '';
}

const timeOf = (iso) => {
  const t = new Date(iso || '').getTime();
  return Number.isFinite(t) ? t : null;
};

/**
 * Estimated send time for each active enrollment, keyed by enrollment id (ISO strings).
 * Every enrollment can be due at the same moment; the server then sends one email at a time,
 * `intervalMinutes` apart. This lines them up in due order (then enrollment order), starting no
 * earlier than now and no earlier than one interval after the last send. It is an estimate: the
 * server decides the real order, and the daily send limit can push sends to a later day.
 * Returns an empty map when no gap is set.
 */
export function estimateEnrollmentSendTimes(enrollments = [], intervalMinutes, { now = Date.now() } = {}) {
  const gapMs = Number(intervalMinutes) * 60 * 1000;
  const result = new Map();
  if (!Number.isFinite(gapMs) || gapMs <= 0) return result;

  const lastSend = (enrollments || []).reduce((max, e) => Math.max(max, timeOf(e?.last_action_at) ?? -Infinity), -Infinity);
  const queue = (enrollments || [])
    .filter((e) => e?.id && String(e.status || '').toUpperCase() === 'ACTIVE' && timeOf(e.next_action_at) != null)
    .map((e, index) => ({ e, due: timeOf(e.next_action_at), order: timeOf(e.enrolled_at || e.created_at) ?? index }))
    .sort((a, b) => a.due - b.due || a.order - b.order || String(a.e.id).localeCompare(String(b.e.id)));

  let earliest = Number.isFinite(lastSend) ? lastSend + gapMs : -Infinity;
  for (const { e, due } of queue) {
    const at = Math.max(due, earliest, due <= now ? now : -Infinity);
    result.set(e.id, new Date(at).toISOString());
    earliest = at + gapMs;
  }
  return result;
}

export function sendIntervalMinutesForApi(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function sendIntervalMinutesError(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1 || n > MAX_SEND_INTERVAL_MINUTES) {
    return 'Enter 1–1440 minutes, or leave blank.';
  }
  return null;
}

export function dailySendLimitError(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n > MAX_DAILY_SEND_LIMIT) return DAILY_SEND_LIMIT_MAX_ERROR;
  return null;
}

export function isDailySendLimitOverMax(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > MAX_DAILY_SEND_LIMIT;
}

export function emptySequenceForm(ownerId = '') {
  return {
    name: '',
    description: '',
    sending_email: '',
    timezone: normalizeSequenceTimezone(
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    ),
    send_window_start: '09:00',
    send_window_end: '18:00',
    send_days: DEFAULT_SEND_DAYS,
    daily_send_limit: 50,
    send_interval_minutes: '',
    use_contact_timezone: false,
    stop_on_reply: true,
    stop_on_click: false,
    stop_on_unsubscribe: true,
    stop_on_bounce: true,
    allow_re_enrollment: false,
    owner_id: ownerId,
  };
}

/** Case-insensitive sequence name key for uniqueness checks. */
export function normalizeSequenceNameKey(name) {
  return String(name || '').trim().toLowerCase();
}

/** True when another sequence already uses this name (case-insensitive). */
export function isSequenceNameTaken(name, sequences = [], { excludeId } = {}) {
  const key = normalizeSequenceNameKey(name);
  if (!key) return false;
  return sequences.some(
    (row) =>
      normalizeSequenceNameKey(row?.name) === key
      && String(row?.id || '') !== String(excludeId || ''),
  );
}

function defaultScheduledDate(order) {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, (order - 1) * 2));
  return d.toISOString().slice(0, 10);
}

export function emptyStepVariant(key = 'A') {
  return {
    variant_key: key,
    subject: '',
    html_body: '',
    text_body: '',
    template_id: '',
  };
}

export function emptyStepForm(order = 1, sequenceTimezone = 'UTC') {
  const isFirst = Number(order) <= 1;
  return {
    step_order: order,
    type: 'AUTO_EMAIL',
    scheduled_date: isFirst ? defaultScheduledDate(1) : '',
    scheduled_time: '10:00',
    timezone: sequenceTimezone,
    schedule_mode: isFirst ? SCHEDULE_MODE_DATE : SCHEDULE_MODE_AFTER_PREVIOUS,
    wait_days: isFirst ? null : 1,
    wait_value: isFirst ? null : 1,
    wait_unit: isFirst ? null : 'days',
    template_id: '',
    subject: '',
    html_body: '',
    text_body: '',
    task_title: '',
    task_description: '',
    variants: [],
    active: true,
  };
}

export function isAbEmailStep(step) {
  return step?.type === 'AB_EMAIL';
}

export function isEmailStep(type) {
  return type === 'AUTO_EMAIL' || type === 'AB_EMAIL';
}

export function isLinkedInStep(type) {
  return type === 'LINKEDIN_CONNECTION' || type === 'LINKEDIN_MESSAGE' || type === 'LINKEDIN_FOLLOWUP';
}

export function isManualTaskStep(type) {
  return isLinkedInStep(type) || type === 'CALL';
}

/** Client-side preview merge (server renders on send). */
export function renderTemplatePreview(template, sample = {}) {
  if (!template) return '';
  const ctx = {
    first_name: sample.first_name || 'Alex',
    last_name: sample.last_name || 'Smith',
    company_name: sample.company_name || sample.company || 'Acme Corp',
    email: sample.email || 'alex@example.com',
    phone: sample.phone || sample.mobile || '',
    owner_name: sample.owner_name || 'Sales Rep',
    job_title: sample.job_title || sample.title || 'Director',
  };
  return String(template).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => ctx[key] ?? '');
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** True when the string already looks like HTML markup (not plain text with newlines). */
export function looksLikeHtml(value) {
  return /<\/?[a-z][\s\S]*>/i.test(String(value || ''));
}

/**
 * Convert plain-text email bodies (with newlines) into HTML so clients like Outlook
 * keep paragraph breaks. Leaves real HTML content unchanged.
 */
const EMAIL_LIST_STYLES = {
  ul: 'margin:0 0 12px 0;padding-left:24px;list-style-type:disc;',
  ol: 'margin:0 0 12px 0;padding-left:24px;list-style-type:decimal;',
  li: 'margin:0 0 4px 0;',
};

/** Inline list styles on bare `<ul>/<ol>/<li>` so Outlook/Gmail render them like the in-app preview. */
export function inlineEmailListStyles(html) {
  return String(html || '').replace(/<(ul|ol|li)(\s[^>]*)?>/gi, (match, tag, attrs = '') => {
    if (/\sstyle\s*=/i.test(attrs)) return match;
    return `<${tag}${attrs} style="${EMAIL_LIST_STYLES[tag.toLowerCase()]}">`;
  });
}

export function ensureEmailHtmlBody(value) {
  const raw = String(value || '');
  if (!raw.trim()) return '';
  if (looksLikeHtml(raw)) return inlineEmailListStyles(raw);

  const escaped = escapeHtml(raw);
  return escaped
    .split(/\r?\n\r?\n/)
    .map((para) => {
      const withBreaks = para.replace(/\r?\n/g, '<br />');
      return `<p style="margin:0 0 12px 0;">${withBreaks}</p>`;
    })
    .join('');
}

/** Rough HTML → plain text for the text/plain part of the email. */
export function htmlToPlainText(value) {
  if (!value) return '';
  if (!looksLikeHtml(value)) return String(value);
  return String(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li(\s[^>]*)?>/gi, '\n• ')
    .replace(/<\/(ul|ol)>/gi, '\n\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Detect probe/garbage email content that must never go to live enrollments
 * (e.g. repeated single-character bodies, "patch probe" subjects).
 * Returns a user-facing reason string, or null when content looks fine.
 */
export function getUnsafeSequenceEmailReason({ subject, html_body, text_body } = {}) {
  const subjectText = String(subject || '').trim();
  if (/patch\s*probe|restored after probe|\[please re-edit\]/i.test(subjectText)) {
    return 'This subject looks like diagnostic/probe text. Rewrite it before saving or activating.';
  }

  const plain = htmlToPlainText(html_body || text_body || '').replace(/\s+/g, '');
  if (plain.length >= 80) {
    const counts = new Map();
    for (const ch of plain) counts.set(ch, (counts.get(ch) || 0) + 1);
    let max = 0;
    for (const n of counts.values()) if (n > max) max = n;
    if (max / plain.length >= 0.85) {
      return 'Email body looks like filler/probe content (mostly the same character). Rewrite it before saving or activating.';
    }
  }

  if (/x{40,}/i.test(plain) || /restored after probe/i.test(plain)) {
    return 'Email body still contains diagnostic/probe content. Rewrite it before saving or activating.';
  }

  return null;
}

/** True when sequence steps may be created/edited in the UI. ACTIVE is locked. */
export function canEditSequenceSteps(status) {
  const s = String(status || '').toUpperCase();
  return s === 'DRAFT' || s === 'PAUSED';
}

/**
 * Aggregate active/paused enrollments by current_step_order for the Steps timeline.
 * currentStepOrder = earliest step that still has ACTIVE people on it.
 */
export function enrollmentProgressByStep(enrollments = []) {
  const byStep = new Map();
  let activeTotal = 0;
  for (const row of enrollments || []) {
    const status = String(row.status || '').toUpperCase();
    if (status !== 'ACTIVE' && status !== 'PAUSED') continue;
    const order = Number(row.current_step_order);
    if (!Number.isFinite(order) || order < 1) continue;
    const entry = byStep.get(order) || { active: 0, paused: 0, total: 0 };
    if (status === 'ACTIVE') {
      entry.active += 1;
      activeTotal += 1;
    } else {
      entry.paused += 1;
    }
    entry.total += 1;
    byStep.set(order, entry);
  }

  let currentStepOrder = null;
  for (const [order, entry] of [...byStep.entries()].sort((a, b) => a[0] - b[0])) {
    if (entry.active > 0) {
      currentStepOrder = order;
      break;
    }
  }

  return { byStep, activeTotal, currentStepOrder };
}

/** Stable signature of editable step fields — used to detect unsaved edits. */
export function sequenceStepEditSignature(step = {}) {
  return JSON.stringify({
    type: step.type || '',
    step_order: Number(step.step_order) || 0,
    schedule_mode: step.schedule_mode || SCHEDULE_MODE_DATE,
    wait_days: stepWaitDays(step),
    scheduled_date: step.scheduled_date || '',
    scheduled_time: String(step.scheduled_time || '').slice(0, 5),
    timezone: step.timezone || '',
    active: step.active !== false,
    template_id: step.template_id || '',
    subject: step.subject || '',
    html_body: step.html_body || '',
    text_body: step.text_body || '',
    task_title: step.task_title || '',
    task_description: step.task_description || '',
    variants: step.variants || [],
  });
}

/** Compare settings form vs last-saved sequence settings. */
export function isSequenceSettingsDirty(settings, sequence) {
  if (!settings || !sequence) return false;
  const start = (v) => String(v || '').slice(0, 5);
  return String(settings.name || '').trim() !== String(sequence.name || '').trim()
    || String(settings.description || '') !== String(sequence.description || '')
    || String(settings.sending_email || '') !== String(sequence.sending_email || '')
    || String(settings.timezone || 'UTC') !== String(sequence.timezone || 'UTC')
    || start(settings.send_window_start) !== start(sequence.send_window_start || '09:00')
    || start(settings.send_window_end) !== start(sequence.send_window_end || '18:00')
    || Number(settings.send_days ?? 62) !== Number(sequence.send_days ?? 62)
    || Number(settings.daily_send_limit ?? 50) !== Number(sequence.daily_send_limit ?? 50)
    || String(settings.hourly_send_limit ?? '') !== String(sequence.hourly_send_limit ?? '')
    || String(settings.send_interval_minutes ?? '') !== String(sendIntervalMinutesFromRecord(sequence))
    || Boolean(settings.use_contact_timezone) !== Boolean(sequence.use_contact_timezone)
    || Boolean(settings.stop_on_reply !== false) !== Boolean(sequence.stop_on_reply !== false)
    || Boolean(settings.stop_on_click) !== Boolean(sequence.stop_on_click)
    || String(settings.owner_id || '') !== String(sequence.owner_id || '');
}

export function memberRefFromRecord(record, memberType) {
  return { member_type: memberType, member_id: record.id };
}

export function replyRatePercent(stats) {
  const sent = stats?.sent ?? stats?.emails_sent ?? stats?.sent_count ?? 0;
  const replied = stats?.replied ?? stats?.reply_count ?? 0;
  if (!sent) return '—';
  return `${Math.round((replied / sent) * 100)}%`;
}

export function openRatePercent(stats) {
  if (stats?.open_rate != null && stats.open_rate !== '') {
    const n = Number(stats.open_rate);
    if (Number.isFinite(n)) return `${Math.round(n)}%`;
  }
  const sent = stats?.sent ?? stats?.emails_sent ?? stats?.sent_count ?? 0;
  const opened = stats?.opened ?? stats?.open_count ?? stats?.opens ?? 0;
  if (!sent) return '—';
  return `${Math.round((opened / sent) * 100)}%`;
}

/** Same opened total Analytics uses (`opened` / `open_count` / `opens`). */
export function pickOpenedCount(stats) {
  if (!stats) return null;
  for (const key of ['opened', 'open_count', 'opens']) {
    if (stats[key] != null && stats[key] !== '') {
      const n = Number(stats[key]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

export function normalizeStepFromApi(step) {
  if (!step) return step;
  const variants = step.type === 'AB_EMAIL'
    ? (step.variants?.length ? step.variants : [emptyStepVariant('A'), emptyStepVariant('B')])
    : [];
  return { ...step, variants };
}
