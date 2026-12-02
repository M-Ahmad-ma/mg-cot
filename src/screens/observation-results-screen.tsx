import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, {
  Rect,
  Line,
  Text as SvgText,
  G,
} from 'react-native-svg';
import {
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Minus,
  School,
  Calendar,
  User,
} from 'lucide-react-native';
import { RootStackParamList } from '../../App';
import { useAuth } from '../context/AuthContext';
import { useObservation, useTimer } from '../context';
import {
  clearObservationState,
  getMySchoolVisitHistory,
  getPostObservationFeedback,
  getVisitDetails,
  getVisitId,
  FeedbackContext,
  FeedbackPerformance,
  HistoricalTrend,
  MyVisitSchool,
  PostObservationFeedbackResponse,
  ScoreChange,
  VisitDetailsRecord,
} from '../services/api';

type ObservationResultsRouteProp = RouteProp<
  RootStackParamList,
  'ObservationResults'
>;
type ObservationResultsNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'ObservationResults'
>;

const COLORS = {
  primary: '#2E7D32',
  primaryLight: '#4CAF50',
  primaryDark: '#1B5E20',
  background: '#F1F8E9',
  card: '#FFFFFF',
  text: '#1B5E20',
  textSecondary: '#558B2F',
  border: '#C8E6C9',
  error: '#D32F2F',
  errorBackground: '#FFEBEE',
  historyBar: '#A5D6A7',
  muted: '#90A4AE',
  amber: '#F57C00',
};

const formatDate = (value?: string | null): string => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const formatShortDate = (value?: string | null): string => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

const formatScore = (score?: number | null): string =>
  typeof score === 'number' && !Number.isNaN(score) ? score.toFixed(2) : '—';

const directionColor = (direction?: string) => {
  if (direction === 'improved') {
    return COLORS.primary;
  }
  if (direction === 'declined') {
    return COLORS.error;
  }
  return COLORS.muted;
};

const ChangeBadge = ({
  change,
}: {
  change?: { score_difference: number; direction: string } | null;
}) => {
  if (!change) {
    return null;
  }

  const color = directionColor(change.direction);
  const Icon =
    change.direction === 'improved'
      ? TrendingUp
      : change.direction === 'declined'
      ? TrendingDown
      : Minus;
  const sign = change.score_difference > 0 ? '+' : '';

  return (
    <View style={[styles.changeBadge, { backgroundColor: `${color}18` }]}>
      <Icon size={13} color={color} />
      <Text style={[styles.changeBadgeText, { color }]}>
        {sign}
        {change.score_difference.toFixed(2)}
      </Text>
    </View>
  );
};

type ChartPoint = {
  label: string;
  sublabel: string;
  score: number | null;
  current?: boolean;
};

const ScoreTrendChart = ({
  trends,
  current,
}: {
  trends: HistoricalTrend[];
  current: FeedbackPerformance;
}) => {
  const { width } = useWindowDimensions();

  const recentTrends = trends.slice(-5);
  const points: ChartPoint[] = [
    ...recentTrends.map(trend => ({
      label:
        trend.visit_round !== undefined && trend.visit_round !== null
          ? `Visit ${trend.visit_round}`
          : 'Previous',
      sublabel: formatShortDate(trend.visit_date),
      score: trend.average_score,
    })),
    {
      label: 'Current',
      sublabel: 'This visit',
      score: current.average_score,
      current: true,
    },
  ];

  const containerWidth = Math.max(width - 80, 240);
  const slotWidth = 62;
  const chartWidth = Math.max(containerWidth, points.length * slotWidth);
  const chartHeight = 150;
  const topPadding = 22;
  const bottomPadding = 38;
  const baseY = topPadding + chartHeight;
  const maxScore = 5;
  const barWidth = 26;

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ width: chartWidth }}
      >
        <Svg width={chartWidth} height={baseY + bottomPadding}>
          {[1, 2, 3, 4, 5].map(value => {
            const y =
              topPadding + chartHeight - (value / maxScore) * chartHeight;
            return (
              <G key={`grid-${value}`}>
                <Line
                  x1={0}
                  y1={y}
                  x2={chartWidth}
                  y2={y}
                  stroke={COLORS.border}
                  strokeWidth={1}
                  strokeDasharray={value === 5 ? undefined : '4 4'}
                />
                <SvgText
                  x={2}
                  y={y - 4}
                  fontSize={8}
                  fill={COLORS.muted}
                >
                  {value}
                </SvgText>
              </G>
            );
          })}

          {points.map((point, index) => {
            const slotStart = index * slotWidth;
            const score = point.score ?? 0;
            const barHeight = (score / maxScore) * chartHeight;
            const x = slotStart + (slotWidth - barWidth) / 2;
            const y = topPadding + chartHeight - barHeight;

            return (
              <G key={`${point.label}-${index}`}>
                {barHeight > 0 && (
                  <Rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx={6}
                    fill={
                      point.current ? COLORS.primary : COLORS.historyBar
                    }
                  />
                )}
                <SvgText
                  x={slotStart + slotWidth / 2}
                  y={Math.max(y - 6, 10)}
                  fontSize={10}
                  fontWeight="700"
                  fill={point.current ? COLORS.primary : COLORS.textSecondary}
                  textAnchor="middle"
                >
                  {formatScore(point.score)}
                </SvgText>
                <SvgText
                  x={slotStart + slotWidth / 2}
                  y={baseY + 15}
                  fontSize={9}
                  fontWeight={point.current ? '700' : '500'}
                  fill={point.current ? COLORS.primary : COLORS.textSecondary}
                  textAnchor="middle"
                >
                  {point.label}
                </SvgText>
                {point.sublabel ? (
                  <SvgText
                    x={slotStart + slotWidth / 2}
                    y={baseY + 27}
                    fontSize={8}
                    fill={COLORS.muted}
                    textAnchor="middle"
                  >
                    {point.sublabel}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
        </Svg>
      </ScrollView>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendSwatch, { backgroundColor: COLORS.historyBar }]}
          />
          <Text style={styles.legendText}>Previous visits</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendSwatch, { backgroundColor: COLORS.primary }]}
          />
          <Text style={styles.legendText}>Current visit</Text>
        </View>
      </View>
    </View>
  );
};

const DomainComparison = ({
  current,
  previous,
}: {
  current: FeedbackPerformance;
  previous?: HistoricalTrend;
}) => {
  if (current.domains.length === 0) {
    return null;
  }

  return (
    <View style={styles.domainSection}>
      <Text style={styles.sectionTitle}>Domain Comparison</Text>
      {!previous && (
        <Text style={styles.sectionHint}>
          No matching grade observation was found for a domain comparison, so
          only the current domain scores are shown.
        </Text>
      )}

      {current.domains.map(domain => {
        const previousDomain = previous?.domains.find(
          item => item.domain_id === domain.domain_id,
        );
        const previousScore = previousDomain?.average_score ?? null;
        const currentScore = domain.average_score;
        const currentPct = Math.max(0, Math.min(100, (currentScore / 5) * 100));
        const previousPct =
          previousScore === null
            ? 0
            : Math.max(0, Math.min(100, (previousScore / 5) * 100));

        return (
          <View key={domain.domain_id} style={styles.domainCard}>
            <View style={styles.domainHeader}>
              <Text style={styles.domainName}>{domain.domain}</Text>
              <View style={styles.domainScores}>
                <Text style={styles.domainCurrentScore}>
                  {formatScore(currentScore)}
                </Text>
                <ChangeBadge change={domain.change_from_previous} />
              </View>
            </View>

            {previousScore !== null ? (
              <View style={styles.barBlock}>
                <View style={styles.barLabelRow}>
                  <Text style={styles.barLabel}>Previous</Text>
                  <Text style={styles.barValue}>
                    {formatScore(previousScore)}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${previousPct}%` as any,
                        backgroundColor: COLORS.historyBar,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : null}

            <View style={styles.barBlock}>
              <View style={styles.barLabelRow}>
                <Text style={styles.barLabel}>Current</Text>
                <Text style={styles.barValue}>{formatScore(currentScore)}</Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${currentPct}%` as any,
                      backgroundColor: COLORS.primary,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
};

const toNumeric = (value: any): number | null => {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = typeof value === 'number' ? value : parseFloat(String(value));
  return Number.isNaN(parsed) ? null : parsed;
};

const buildFallbackTrends = (
  visits: MyVisitSchool[],
  currentVisitId?: number,
): HistoricalTrend[] => {
  return visits
    .map((visit): HistoricalTrend | null => {
      const visitId = toNumeric(visit.visit_id ?? visit.id);
      const averageScore = toNumeric(visit.average_rating);

      if (visitId === null || averageScore === null) {
        return null;
      }

      return {
        visit_id: visitId,
        visit_date: visit.visit_date || visit.date || null,
        visit_round: toNumeric(visit.visit_round),
        average_score: averageScore,
        total_questions_rated: toNumeric(visit.total_questions_rated) ?? 0,
        domains: [],
      };
    })
    .filter((trend): trend is HistoricalTrend => trend !== null)
    .filter(trend => trend.visit_id !== currentVisitId)
    .sort((left, right) => {
      const dateComparison = String(left.visit_date || '').localeCompare(
        String(right.visit_date || ''),
      );

      if (dateComparison !== 0) {
        return dateComparison;
      }

      return left.visit_id - right.visit_id;
    });
};

const buildChange = (
  currentScore: number | null,
  previousScore: number | null,
): ScoreChange | null => {
  if (currentScore === null || previousScore === null) {
    return null;
  }

  const difference = Math.round((currentScore - previousScore) * 100) / 100;

  return {
    previous_score: previousScore,
    current_score: currentScore,
    score_difference: difference,
    direction:
      difference > 0 ? 'improved' : difference < 0 ? 'declined' : 'unchanged',
  };
};

const FeedbackContextSection = ({
  context,
  fallbackVisits,
  currentVisitId,
}: {
  context: FeedbackContext;
  fallbackVisits: MyVisitSchool[];
  currentVisitId?: number;
}) => {
  const current = context.current_observation;
  const previous = context.historical_trends[context.historical_trends.length - 1];
  const fallbackTrends =
    context.historical_trends.length === 0
      ? buildFallbackTrends(fallbackVisits, currentVisitId)
      : [];
  const trends =
    context.historical_trends.length > 0
      ? context.historical_trends
      : fallbackTrends;
  const usingFallback =
    context.historical_trends.length === 0 && fallbackTrends.length > 0;
  const latestTrend = trends[trends.length - 1];
  const overallChange =
    current.change_from_previous ||
    (usingFallback
      ? buildChange(current.average_score, latestTrend?.average_score ?? null)
      : null);

  return (
    <View style={styles.contextCard}>
      <View style={styles.contextHeader}>
        <View style={styles.contextTitleContainer}>
          <Text style={styles.contextTitle}>
            {context.grade_names.length > 0
              ? context.grade_names.join(' + ')
              : 'Grade selection'}
          </Text>
          <Text style={styles.contextSubtitle}>
            {context.context_type === 'combined'
              ? 'Combined grades'
              : 'Single grade'}
          </Text>
        </View>
        <View style={styles.contextScoreBadge}>
          <Text style={styles.contextScoreValue}>
            {formatScore(current.average_score)}
          </Text>
          <Text style={styles.contextScoreLabel}>/ 5</Text>
        </View>
      </View>

      <View style={styles.overallChangeRow}>
        <Text style={styles.overallChangeLabel}>Overall change</Text>
        {overallChange ? (
          <ChangeBadge change={overallChange} />
        ) : (
          <Text style={styles.noChangeText}>No previous comparison</Text>
        )}
      </View>

      <Text style={styles.sectionTitle}>Visit History</Text>
      {usingFallback ? (
        <Text style={styles.fallbackHint}>
          No earlier observation used this exact grade selection, so your
          previous visits at this school are shown instead.
        </Text>
      ) : null}

      {trends.length === 0 ? (
        <View style={styles.noHistoryCard}>
          <Text style={styles.noHistoryTitle}>First observation</Text>
          <Text style={styles.noHistoryText}>
            No completed previous visit was found for this school yet. Future
            visits will be compared against this visit.
          </Text>
        </View>
      ) : (
        <ScoreTrendChart trends={trends} current={current} />
      )}

      <DomainComparison current={current} previous={previous} />
    </View>
  );
};

const logResults = (label: string, value: unknown) => {
  console.log(`[ObservationResults] ${label}`, value);
};

export const ObservationResultsScreen = () => {
  const route = useRoute<ObservationResultsRouteProp>();
  const navigation = useNavigation<ObservationResultsNavigationProp>();
  const insets = useSafeAreaInsets();
  const { endObservation } = useAuth();
  const { resetObservation } = useObservation();
  const { stopTimer } = useTimer();

  const [feedback, setFeedback] = useState<
    PostObservationFeedbackResponse['data'] | null
  >(null);
  const [visit, setVisit] = useState<VisitDetailsRecord | null>(null);
  const [schoolHistory, setSchoolHistory] = useState<MyVisitSchool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        () => true,
      );
      return () => backHandler.remove();
    }, []),
  );

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSchoolHistory([]);

    let visitId = route.params?.visitId;

    if (!visitId) {
      const storedVisitId = await getVisitId();
      visitId = storedVisitId ? parseInt(storedVisitId, 10) : undefined;
    }

    if (!visitId) {
      logResults('No visit ID found', {
        routeVisitId: route.params?.visitId,
      });
      setError('No visit was found for these results.');
      setLoading(false);
      return;
    }

    logResults('Loading results for visit ID', visitId);

    const [feedbackResult, detailsResult] = await Promise.all([
      getPostObservationFeedback(visitId),
      getVisitDetails(visitId),
    ]);

    logResults('POST-OBSERVATION-FEEDBACK response', feedbackResult);
    logResults('VISIT-DETAILS response', detailsResult);

    if (detailsResult.success && detailsResult.data) {
      setVisit(detailsResult.data);
    }

    if (!feedbackResult.success || !feedbackResult.data) {
      logResults('Feedback request failed', {
        message: feedbackResult.message,
      });
      setError(
        feedbackResult.message ||
          'Observation results are not available right now.',
      );
      setLoading(false);
      return;
    }

    const feedbackContexts = feedbackResult.data.feedback_contexts || [];

    logResults('Feedback summary', {
      visit_id: feedbackResult.data.visit_id,
      school_id: feedbackResult.data.school_id,
      contexts: feedbackContexts.map(context => ({
        rating_context_id: context.rating_context_id,
        context_type: context.context_type,
        grade_ids: context.grade_ids,
        grade_names: context.grade_names,
        historical_trends_count: context.historical_trends.length,
        historical_visit_ids: context.historical_trends.map(
          trend => trend.visit_id,
        ),
        current_average_score: context.current_observation.average_score,
      })),
    });

    const needsSchoolHistoryFallback = feedbackContexts.some(
      context => context.historical_trends.length === 0,
    );

    if (needsSchoolHistoryFallback) {
      const schoolId =
        feedbackResult.data.school_id ?? detailsResult.data?.school_id;

      logResults('Exact grade history missing; loading school history', {
        needsSchoolHistoryFallback,
        schoolId,
      });

      if (schoolId) {
        const historyResult = await getMySchoolVisitHistory(schoolId, 50);
        logResults('MY-SCHOOL-VISIT-HISTORY response', historyResult);

        if (historyResult.success) {
          setSchoolHistory(historyResult.data || []);
          logResults(
            'School history visits used for fallback',
            (historyResult.data || []).map(visitRecord => ({
              visit_id: visitRecord.visit_id ?? visitRecord.id,
              visit_round: visitRecord.visit_round,
              visit_date: visitRecord.visit_date || visitRecord.date,
              average_rating: visitRecord.average_rating,
            })),
          );
        }
      } else {
        logResults('No school ID available for fallback history', {
          feedbackSchoolId: feedbackResult.data.school_id,
          detailsSchoolId: detailsResult.data?.school_id,
        });
      }
    }

    setFeedback(feedbackResult.data);
    setLoading(false);
  }, [route.params?.visitId]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const handleDone = async () => {
    stopTimer();
    await clearObservationState();
    await resetObservation();
    endObservation();

    const rootNavigation = navigation.getParent();
    if (rootNavigation) {
      rootNavigation.reset({
        index: 0,
        routes: [{ name: 'Main' }],
      });
    }
  };

  const schoolName = visit?.school?.school_name || 'School visit';
  const emisCode = visit?.school?.emis_code;
  const visitDate = formatDate(visit?.visit_date || visit?.created_at);
  const observerName = visit?.visitor?.name;

  return (
    <ScrollView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.contentContainer}>
        <View style={styles.completionBanner}>
          <CheckCircle2 size={30} color="#fff" />
          <View style={styles.completionTextContainer}>
            <Text style={styles.completionTitle}>Observation Complete</Text>
            <Text style={styles.completionSubtitle}>
              Here is how this visit compares with previous history.
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading observation results...</Text>
          </View>
        ) : (
          <>
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <School size={16} color={COLORS.primary} />
                <Text style={styles.summaryTitle}>
                  {schoolName}
                  {emisCode ? ` (${emisCode})` : ''}
                </Text>
              </View>

              <View style={styles.summaryMetaRow}>
                <View style={styles.summaryMetaItem}>
                  <Calendar size={14} color={COLORS.textSecondary} />
                  <Text style={styles.summaryMetaText}>
                    {visitDate || 'Today'}
                  </Text>
                </View>
                {visit?.visit_round ? (
                  <View style={styles.summaryMetaItem}>
                    <Text style={styles.summaryMetaText}>
                      Visit #{visit.visit_round}
                    </Text>
                  </View>
                ) : null}
                {observerName ? (
                  <View style={styles.summaryMetaItem}>
                    <User size={14} color={COLORS.textSecondary} />
                    <Text style={styles.summaryMetaText}>{observerName}</Text>
                  </View>
                ) : null}
              </View>

              {visit?.visitGrades && visit.visitGrades.length > 0 ? (
                <View style={styles.gradeSummaryList}>
                  {visit.visitGrades.map((grade, index) => {
                    const present =
                      (grade.present_boys || 0) + (grade.present_girls || 0);
                    return (
                      <View
                        key={`${grade.id ?? index}`}
                        style={styles.gradeSummaryRow}
                      >
                        <Text style={styles.gradeSummaryName}>
                          {grade.grade?.name || 'Grade'}
                          {grade.subject?.name
                            ? ` • ${grade.subject.name}`
                            : ''}
                        </Text>
                        <Text style={styles.gradeSummaryMeta}>
                          Present {present}/{grade.total_students ?? 0}
                          {'  ·  '}Boys {grade.present_boys ?? 0}
                          {'  ·  '}Girls {grade.present_girls ?? 0}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>

            {error ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={loadResults}
                >
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {!error && feedback?.feedback_contexts.length === 0 ? (
              <View style={styles.noHistoryCard}>
                <Text style={styles.noHistoryTitle}>
                  No rating details available
                </Text>
                <Text style={styles.noHistoryText}>
                  Ratings were not found for this visit, so there is nothing to
                  chart yet.
                </Text>
              </View>
            ) : null}

            {!error &&
              feedback?.feedback_contexts.map(context => (
                <FeedbackContextSection
                  key={context.rating_context_id}
                  context={context}
                  fallbackVisits={schoolHistory}
                  currentVisitId={feedback.visit_id}
                />
              ))}
          </>
        )}
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={handleDone}
          activeOpacity={0.8}
        >
          <Text style={styles.primaryButtonText}>Done</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 8,
  },
  completionBanner: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  completionTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  completionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  completionSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 18,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  summaryCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginLeft: 8,
  },
  summaryMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
  },
  summaryMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 14,
    marginBottom: 4,
  },
  summaryMetaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginLeft: 4,
  },
  gradeSummaryList: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
  },
  gradeSummaryRow: {
    marginBottom: 8,
  },
  gradeSummaryName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  gradeSummaryMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  errorCard: {
    backgroundColor: COLORS.errorBackground,
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFCDD2',
    marginBottom: 16,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 14,
    lineHeight: 20,
  },
  retryButton: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 10,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  contextCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 20,
  },
  contextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  contextTitleContainer: {
    flex: 1,
    marginRight: 10,
  },
  contextTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  contextSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  contextScoreBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  contextScoreValue: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
  },
  contextScoreLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginLeft: 3,
  },
  overallChangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginBottom: 8,
  },
  overallChangeLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  noChangeText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  changeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 3,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 8,
    marginBottom: 8,
  },
  sectionHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
    marginBottom: 10,
  },
  fallbackHint: {
    fontSize: 12,
    color: COLORS.amber,
    lineHeight: 17,
    marginBottom: 10,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    marginRight: 6,
  },
  legendText: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  noHistoryCard: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  noHistoryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  noHistoryText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  domainSection: {
    marginTop: 12,
  },
  domainCard: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  domainHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  domainName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginRight: 8,
  },
  domainScores: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  domainCurrentScore: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
    marginRight: 6,
  },
  barBlock: {
    marginBottom: 8,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  barLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  barValue: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E0E0E0',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});

export default ObservationResultsScreen;
