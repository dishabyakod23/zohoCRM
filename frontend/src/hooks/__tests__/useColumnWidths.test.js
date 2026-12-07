import { renderHook, act } from '@testing-library/react';
import { useColumnWidths, readColumnWidths, clampColumnWidth, MIN_COLUMN_WIDTH, MAX_COLUMN_WIDTH } from '../useColumnWidths.js';

describe('column widths', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps widths within bounds', () => {
    expect(clampColumnWidth(10)).toBe(MIN_COLUMN_WIDTH);
    expect(clampColumnWidth(99999)).toBe(MAX_COLUMN_WIDTH);
    expect(clampColumnWidth(180.6)).toBe(181);
  });

  it('remembers a dragged width per table and forgets it on reset', () => {
    const { result } = renderHook(() => useColumnWidths('list:contacts'));
    act(() => result.current.setColumnWidth('email', 320));
    expect(result.current.widths).toEqual({ email: 320 });
    expect(readColumnWidths('list:contacts')).toEqual({ email: 320 });
    expect(readColumnWidths('list:leads')).toEqual({});

    act(() => result.current.resetColumnWidth('email'));
    expect(result.current.widths).toEqual({});
    expect(readColumnWidths('list:contacts')).toEqual({});
  });

  it('does not save while dragging, only when the drag ends', () => {
    const { result } = renderHook(() => useColumnWidths('list:accounts'));
    act(() => result.current.setColumnWidth('name', 250, { save: false }));
    expect(result.current.widths).toEqual({ name: 250 });
    expect(readColumnWidths('list:accounts')).toEqual({});
  });

  it('ignores broken saved data', () => {
    window.localStorage.setItem('crm-column-widths:list:x', 'not json');
    expect(readColumnWidths('list:x')).toEqual({});
  });
});
