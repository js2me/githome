import { computed, reaction } from '@xmob/core';
import type { EChartsOption } from 'echarts';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { createRef } from 'yummies/mobx';
import { t } from '@/shared/lib/i18n';
import { readFontFamilies } from '@/shared/lib/typography/model/font-metrics';
import { VM } from '@/shared/lib/view-models/vm';
import { formatDate } from './format';
import type { AnalyticsDashboardVM } from './vm';

echarts.use([
  BarChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  CanvasRenderer,
]);

export class AnalyticsChartVM extends VM<{}, AnalyticsDashboardVM> {
  readonly container = createRef<HTMLDivElement>();
  private disposeChart?: () => void;

  @computed
  get option(): EChartsOption {
    const isDark = this.globals.stores.theme.isDark;
    const textColor = isDark ? '#a6a3a0' : '#5e5a55';
    const lineColor = isDark ? '#343437' : '#e0ddd8';
    const fontFamily = readFontFamilies().sans;
    const { activityBuckets: buckets, activityGrouping } = this.parentViewModel;
    return {
      textStyle: { fontFamily },
      animationDuration: 200,
      grid: { top: 12, right: 16, bottom: 8, left: 6, containLabel: true },
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        confine: true,
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? '#232325' : '#fff',
        borderColor: lineColor,
        textStyle: { color: isDark ? '#efedeb' : '#242322', fontFamily },
      },
      xAxis: {
        type: 'category',
        data: buckets.map(({ start, end }) =>
          activityGrouping === 'day'
            ? formatDate(start)
            : `${formatDate(start)} – ${formatDate(end)}`,
        ),
        axisLabel: {
          color: textColor,
          hideOverlap: true,
          showMinLabel: true,
          formatter: (_value: string, index: number) =>
            formatDate(buckets[index].start),
        },
        axisLine: { lineStyle: { color: lineColor } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: textColor },
        splitLine: { lineStyle: { color: lineColor, type: 'dashed' } },
      },
      series: [
        {
          name: t('analytics.mergedRequests'),
          type: 'bar',
          data: buckets.map((bucket) => bucket.mergeRequests),
          barMaxWidth: 24,
          itemStyle: {
            color: isDark ? '#3ac4ac' : '#008b78',
            borderRadius: [4, 4, 0, 0],
          },
        },
        {
          name: t('analytics.commits'),
          type: 'line',
          data: buckets.map((bucket) => bucket.commits),
          symbol: 'circle',
          showSymbol: buckets.length <= 30,
          symbolSize: 5,
          lineStyle: { width: 2 },
          itemStyle: { color: isDark ? '#a79aff' : '#7150c9' },
        },
      ],
    };
  }

  willMount() {
    reaction(
      () => this.container.current,
      (container) => {
        this.disposeChart?.();
        if (!container) return;
        const chart = echarts.init(container);
        const stop = reaction(
          () => this.option,
          (option) => chart.setOption(option),
          { fireImmediately: true },
        );
        const observer = new ResizeObserver(() => {
          if (container.clientWidth && container.clientHeight) chart.resize();
        });
        observer.observe(container);
        this.disposeChart = () => {
          stop();
          observer.disconnect();
          chart.dispose();
          this.disposeChart = undefined;
        };
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  didUnmount() {
    this.disposeChart?.();
  }
}
