import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polygon, Polyline } from 'react-native-svg';
import {
  ageInMonths,
  ageLabel,
  daysSinceBirth,
  type Baby,
  type Measurement,
} from '../domain/records';
import { whoWeightForAge } from '../domain/who-weight-for-age';
import { Button, Card, layout, useTheme, Words } from '../ui/components';
import { dateHeading } from './overview';

function deltaText(
  latest: number | undefined,
  prev: number | undefined,
  unit: string,
): string | undefined {
  if (latest === undefined || prev === undefined) {
    return undefined;
  }
  const diff = Number((latest - prev).toFixed(1));
  if (diff === 0) {
    return '与上次持平';
  }
  return `${diff > 0 ? '+' : ''}${diff} ${unit}`;
}

function WeightCurve({
  baby,
  measurements,
}: {
  baby: Baby;
  measurements: Measurement[];
}) {
  const theme = useTheme();
  const [chartWidth, setChartWidth] = useState(280);
  const points = measurements
    .flatMap(item =>
      item.weight === undefined
        ? []
        : [
            {
              ...item,
              weight: item.weight,
              month: ageInMonths(baby.birth, item.date),
            },
          ],
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-6);

  if (!points.length) {
    return (
      <Card>
        <Words strong size={14.5}>
          体重生长曲线
        </Words>
        <Words muted size={13}>
          记录体重后显示变化趋势。
        </Words>
      </Card>
    );
  }

  const first = points[0];
  const last = points[points.length - 1];
  const showAge = points.every(point => point.month !== undefined);
  const reference =
    showAge && baby.sex !== 'unknown' && last.month! <= 60
      ? whoWeightForAge[baby.sex]
      : undefined;
  const start = reference
    ? Math.max(0, Math.floor(first.month!))
    : showAge
    ? first.month!
    : 0;
  const end = reference
    ? Math.min(60, Math.max(start + 1, Math.ceil(last.month!)))
    : showAge
    ? last.month!
    : daysSinceBirth(first.date, last.date);
  const bandStart = start === end ? Math.max(0, start - 1) : start;
  const band = reference?.slice(bandStart, end + 1);
  const values = [
    ...points.map(point => point.weight),
    ...(band?.flat() ?? []),
  ];
  const min = Math.max(0, Math.min(...values) - 0.4);
  const max = Math.max(...values) + 0.7;
  const height = 124;
  const padding = 20;
  const x = (value: number) =>
    end === bandStart
      ? chartWidth / 2
      : padding +
        ((value - bandStart) / (end - bandStart)) * (chartWidth - padding * 2);
  const y = (weight: number) =>
    height - 8 - ((weight - min) / (max - min)) * (height - 26);
  const plotted = points.map(point => ({
    ...point,
    x: x(showAge ? point.month! : daysSinceBirth(first.date, point.date)),
    y: y(point.weight),
  }));
  const referenceLine = (percentile: 0 | 1 | 2) =>
    band?.map(
      (row, index) => `${x(bandStart + index)},${y(row[percentile])}`,
    ) ?? [];
  const ticks =
    showAge && end > bandStart
      ? [
          ...new Set(
            Array.from({ length: 5 }, (_, index) =>
              Math.round(bandStart + ((end - bandStart) * index) / 4),
            ),
          ),
        ].filter(month => month >= bandStart && month <= end)
      : [];

  return (
    <Card glassTone="mint" style={styles.curveCard}>
      <Words strong size={15}>
        体重生长曲线（kg）
      </Words>
      <Words muted size={11}>
        {band ? 'WHO 2006 参考带 · P15–P85' : '实测趋势'}
      </Words>
      <View
        onLayout={event => setChartWidth(event.nativeEvent.layout.width)}
        style={{ height }}
      >
        <Svg width={chartWidth} height={height} accessible={false}>
          {band && (
            <>
              <Polygon
                points={[
                  ...referenceLine(0),
                  ...referenceLine(2).reverse(),
                ].join(' ')}
                fill={theme.green}
                fillOpacity={0.13}
              />
              <Polyline
                points={referenceLine(1).join(' ')}
                fill="none"
                stroke={theme.green}
                strokeOpacity={0.45}
                strokeDasharray="4 4"
              />
            </>
          )}
          <Polyline
            points={plotted.map(point => `${point.x},${point.y}`).join(' ')}
            fill="none"
            stroke={theme.green}
            strokeWidth={2}
          />
        </Svg>
        {plotted.map((point, index) => (
          <View
            key={point.id}
            style={[
              styles.pointAnchor,
              { left: point.x - 24, top: point.y - 5 },
            ]}
          >
            <View
              style={[
                styles.pointDot,
                { backgroundColor: theme.card, borderColor: theme.green },
              ]}
            />
            {(index === plotted.length - 1 ||
              plotted[index + 1].x - point.x >= 32) && (
              <View style={styles.pointLabel}>
                <Words strong size={11}>
                  {point.weight}
                </Words>
              </View>
            )}
          </View>
        ))}
      </View>
      <View style={styles.axis}>
        {ticks.length > 0 ? (
          ticks.map(month => (
            <View
              key={month}
              style={[styles.axisTick, { left: x(month) - 19 }]}
            >
              <Words muted size={10}>
                {month === 0 ? '出生' : `${month}月`}
              </Words>
            </View>
          ))
        ) : (
          <View style={[layout.row, layout.space]}>
            <Words muted size={10}>
              {dateHeading(first.date)}
            </Words>
            {last.date !== first.date && (
              <Words muted size={10}>
                {dateHeading(last.date)}
              </Words>
            )}
          </View>
        )}
      </View>
    </Card>
  );
}

export function GrowthView({
  baby,
  measurements,
  onAdd,
  onAddGroup,
  groupLabel,
  onEdit,
}: {
  baby: Baby;
  measurements: Measurement[];
  onAdd: () => void;
  onAddGroup?: () => void;
  groupLabel?: string;
  onEdit: (item: Measurement) => void;
}) {
  const theme = useTheme();
  const weights = measurements.filter(m => m.weight !== undefined);
  const heights = measurements.filter(m => m.height !== undefined);
  const heads = measurements.filter(m => m.head !== undefined);

  const lastW = weights[0];
  const prevW = weights[1];
  const lastH = heights[0];
  const prevH = heights[1];
  const lastHd = heads[0];
  const prevHd = heads[1];

  return (
    <View style={layout.stack}>
      <View style={styles.metricRow}>
        <Card tone="tinted" style={styles.metricTile}>
          <Words size={11.5} strong color={theme.green}>
            体重
          </Words>
          <Words strong size={20}>
            {lastW ? `${lastW.weight}` : '—'}
            {lastW ? (
              <Words size={11.5} muted>
                {' '}
                kg
              </Words>
            ) : null}
          </Words>
          <Words size={10.5} strong color={theme.green}>
            {deltaText(lastW?.weight, prevW?.weight, 'kg') ??
              (lastW ? dateHeading(lastW.date) : '待记录')}
          </Words>
        </Card>

        <Card tone="cream" style={styles.metricTile}>
          <Words size={11.5} strong color={theme.amber}>
            身长/身高
          </Words>
          <Words strong size={20}>
            {lastH ? `${lastH.height}` : '—'}
            {lastH ? (
              <Words size={11.5} muted>
                {' '}
                cm
              </Words>
            ) : null}
          </Words>
          <Words size={10.5} strong color={theme.amber}>
            {deltaText(lastH?.height, prevH?.height, 'cm') ??
              (lastH ? dateHeading(lastH.date) : '待记录')}
          </Words>
        </Card>

        <Card tone="lilac" style={styles.metricTile}>
          <Words size={11.5} strong color={theme.plum}>
            头围
          </Words>
          <Words strong size={20}>
            {lastHd ? `${lastHd.head}` : '—'}
            {lastHd ? (
              <Words size={11.5} muted>
                {' '}
                cm
              </Words>
            ) : null}
          </Words>
          <Words size={10.5} strong color={theme.plum}>
            {deltaText(lastHd?.head, prevHd?.head, 'cm') ??
              (lastHd ? dateHeading(lastHd.date) : '待记录')}
          </Words>
        </Card>
      </View>

      <WeightCurve baby={baby} measurements={measurements} />

      <View style={[layout.row, layout.wrap, layout.space]}>
        <Words heading strong size={16}>
          实测记录
        </Words>
        <View style={layout.wrap}>
          {onAddGroup && (
            <Button
              label={`同记测量 · ${groupLabel}`}
              pill
              onPress={onAddGroup}
            />
          )}
          <Button label="记测量" tone="primary" pill onPress={onAdd} />
        </View>
      </View>

      {measurements.length === 0 ? (
        <Card>
          <Words muted>
            暂无测量，点「记测量」添加宝宝的身高、体重或头围。
          </Words>
        </Card>
      ) : (
        measurements.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`编辑测量，${item.date}`}
            onPress={() => onEdit(item)}
            style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
          >
            <Card style={styles.historyRow}>
              <View style={layout.grow}>
                <View style={layout.wrap}>
                  <Words strong size={14.5}>
                    {dateHeading(item.date)}
                  </Words>
                  {item.date >= baby.birth && (
                    <View
                      style={[
                        styles.measurementAge,
                        { backgroundColor: theme.greenSoft },
                      ]}
                    >
                      <Words size={11} color={theme.green}>
                        {item.date === baby.birth
                          ? '出生实测'
                          : ageLabel(baby.birth, item.date)}
                      </Words>
                    </View>
                  )}
                </View>
                <Words muted size={12.5}>
                  {[
                    item.weight === undefined ? '' : `体重 ${item.weight} kg`,
                    item.height === undefined
                      ? ''
                      : `身长或身高 ${item.height} cm`,
                    item.head === undefined ? '' : `头围 ${item.head} cm`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Words>
              </View>
              <Words muted size={17}>
                ›
              </Words>
            </Card>
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  metricRow: { flexDirection: 'row', gap: 9 },
  metricTile: { flex: 1, padding: 12, gap: 4 },
  curveCard: { gap: 10 },
  pointAnchor: {
    position: 'absolute',
    width: 48,
    alignItems: 'center',
  },
  pointLabel: { position: 'absolute', bottom: 12 },
  axis: { minHeight: 18 },
  axisTick: { position: 'absolute', width: 38, alignItems: 'center' },
  pointDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2.5,
  },
  measurementAge: { borderRadius: 10, paddingHorizontal: 6 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 10,
  },
});
