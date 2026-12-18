import { Component, ElementRef, afterNextRender, effect, input, viewChild, DestroyRef, inject } from '@angular/core';
import { Chart, registerables, type ChartConfiguration, type ChartType } from 'chart.js';
import { formatInr, formatInrCompact } from '../shared/pipes';

Chart.register(...registerables);
Chart.defaults.font.family = "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif";
Chart.defaults.color = '#64748b';

/**
 * Chart palette (validated for colour-vision deficiency with the dataviz validator):
 * a two-series green/red pair for money-in vs money-out; single-series charts use green only.
 */
export const CHART_COLORS = { received: '#008a17', expenses: '#ec4647', grid: '#eef2f0' } as const;

export interface BarSeries {
  label: string;
  data: number[];
  color: string;
}

/** Bar chart (vertical or horizontal) for ₹ values, with tooltips and a recessive grid. */
@Component({
  selector: 'app-bar-chart',
  template: `
    <div class="relative w-full" [style.height.px]="height()">
      <canvas #canvas role="img" [attr.aria-label]="ariaLabel()"></canvas>
    </div>
  `,
})
export class BarChartComponent {
  readonly labels = input.required<string[]>();
  readonly series = input.required<BarSeries[]>();
  readonly horizontal = input(false);
  readonly height = input(260);
  readonly ariaLabel = input('Chart');

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;
  private ready = false;

  constructor() {
    afterNextRender(() => {
      this.ready = true;
      this.render();
    });
    effect(() => {
      // Track inputs, then (re)draw once the canvas exists.
      this.labels();
      this.series();
      this.horizontal();
      if (this.ready) this.render();
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  private config(): ChartConfiguration<ChartType> {
    const horizontal = this.horizontal();
    const multi = this.series().length > 1;
    const valueAxis = {
      beginAtZero: true,
      grid: { color: CHART_COLORS.grid },
      border: { display: false },
      ticks: { callback: (v: string | number) => formatInrCompact(Number(v)), maxTicksLimit: 6 },
    };
    const categoryAxis = { grid: { display: false }, border: { color: '#e2e8f0' }, ticks: { autoSkip: !horizontal } };

    return {
      type: 'bar',
      data: {
        labels: this.labels(),
        datasets: this.series().map((s) => ({
          label: s.label,
          data: s.data,
          backgroundColor: s.color,
          hoverBackgroundColor: s.color,
          borderRadius: 4,
          borderSkipped: 'start',
          borderColor: '#ffffff',
          borderWidth: multi ? 1 : 0,
          maxBarThickness: horizontal ? 22 : 34,
          categoryPercentage: 0.7,
          barPercentage: 0.9,
        })),
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 400 },
        interaction: { mode: 'index', intersect: false },
        scales: horizontal ? { x: valueAxis, y: categoryAxis } : { x: categoryAxis, y: valueAxis },
        plugins: {
          legend: {
            display: multi,
            position: 'top',
            align: 'end',
            labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2, color: '#334155' },
          },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            cornerRadius: 8,
            callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${formatInr(Number(ctx.raw))}` },
          },
        },
      },
    } as ChartConfiguration<ChartType>;
  }

  private render() {
    const cfg = this.config();
    if (this.chart) {
      this.chart.data = cfg.data;
      this.chart.options = cfg.options!;
      this.chart.update();
    } else {
      this.chart = new Chart(this.canvas().nativeElement, cfg);
    }
  }
}
