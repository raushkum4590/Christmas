import { Pipe, PipeTransform } from '@angular/core';
import { methodLabel } from '../models/models';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });

export const formatInr = (v: number | null | undefined) => inr.format(Number(v ?? 0));
export const formatInrCompact = (v: number | null | undefined) => inrCompact.format(Number(v ?? 0));

/** ₹ with Indian digit grouping, e.g. ₹1,25,000 */
@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  transform(v: number | null | undefined, compact = false): string {
    return compact ? formatInrCompact(v) : formatInr(v);
  }
}

@Pipe({ name: 'method' })
export class MethodPipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    return methodLabel(v);
  }
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Formats YYYY-MM-DD (calendar date, no timezone shift) or ISO timestamps. */
@Pipe({ name: 'day' })
export class DayPipe implements PipeTransform {
  transform(v: string | null | undefined, withTime = false): string {
    if (!v) return '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const [y, m, d] = v.split('-').map(Number);
      return dateFmt.format(new Date(y!, m! - 1, d!));
    }
    const date = new Date(v);
    return Number.isNaN(date.getTime()) ? v : (withTime ? dateTimeFmt : dateFmt).format(date);
  }
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y!, m! - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}
