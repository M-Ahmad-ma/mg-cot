import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import {
  getMyVisitHistory,
  getSchoolDetails,
  getSchoolHistory,
  getVisitDetails,
  MyVisitSchool,
  SchoolDetails,
  VisitHistoryRecord,
} from '../services/api';
import {
  Calendar,
  User,
  School,
  History,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  Star,
} from 'lucide-react-native';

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
};

const formatDisplayDate = (
  value?: string | number | null,
): string | null => {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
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

const toNumber = (value: any): number | null => {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = typeof value === 'number' ? value : parseFloat(String(value));
  return Number.isNaN(parsed) ? null : parsed;
};

const capitalize = (value?: string | null): string | null => {
  if (!value) {
    return null;
  }

  return value.charAt(0).toUpperCase() + value.slice(1);
};

const formatRating = (value: number | null): string =>
  value === null ? '—' : value.toFixed(2);

const extractSchoolId = (school: MyVisitSchool): number | null => {
  const value =
    school.school_id ??
    school.schoolId ??
    school.school?.id ??
    school.school?.school_id ??
    school.id;

  if (value === undefined || value === null || value === '') {
    return null;
  }

  const id = typeof value === 'number' ? value : parseInt(String(value), 10);
  return Number.isNaN(id) ? null : id;
};

const extractSchoolName = (school: MyVisitSchool): string =>
  school.school_name ||
  school.schoolName ||
  school.school?.name ||
  school.school?.school_name ||
  school.name ||
  'Unnamed School';

const extractSchoolCode = (school: MyVisitSchool): string | null =>
  school.emis_code ||
  school.school?.emis_code ||
  school.school_code ||
  school.schoolCode ||
  school.school?.code ||
  school.school?.school_code ||
  school.code ||
  null;

const extractLastVisit = (school: MyVisitSchool): string | null =>
  formatDisplayDate(
    school.last_visit ||
      school.last_visit_date ||
      school.lastVisit ||
      school.last_visit_at,
  );

const extractAverageRating = (visit: any): number | null =>
  toNumber(
    visit?.average_rating ??
      visit?.averageRating ??
      visit?.avg_rating ??
      visit?.rating,
  );

const extractTotalQuestions = (visit: VisitHistoryRecord): number | null =>
  toNumber(
    visit.total_questions_rated ??
      visit.totalQuestionsRated ??
      visit.questions_rated,
  );

export interface ObservedGradeSummary {
  id?: number;
  gradeName: string;
  subjectName: string;
  totalStudents: number;
  presentBoys: number;
  presentGirls: number;
  hasAttendance: boolean;
}

const extractObservedGrades = (
  visit: VisitHistoryRecord,
): ObservedGradeSummary[] => {
  const raw =
    visit.visitGrades ||
    visit.visit_grades ||
    visit.observed_grades ||
    visit.grades;

  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .map((grade: any, index: number) => {
      const totalStudents = toNumber(grade.total_students);
      const presentBoys = toNumber(grade.present_boys);
      const presentGirls = toNumber(grade.present_girls);

      return {
        id: grade.id ?? index,
        gradeName:
          grade.grade?.name ||
          grade.grade_name ||
          grade.name ||
          (grade.grade_id ? `Grade ${grade.grade_id}` : 'Grade'),
        subjectName:
          grade.subject?.name ||
          grade.subject_name ||
          (typeof grade.subject === 'string' ? grade.subject : '') ||
          '',
        totalStudents: totalStudents ?? 0,
        presentBoys: presentBoys ?? 0,
        presentGirls: presentGirls ?? 0,
        hasAttendance:
          totalStudents !== null ||
          presentBoys !== null ||
          presentGirls !== null,
      };
    })
    .filter((grade: ObservedGradeSummary) => !!grade.gradeName);
};

const averageOf = (values: Array<number | null>): number | null => {
  const validValues = values.filter(
    (value): value is number => value !== null && !Number.isNaN(value),
  );

  if (validValues.length === 0) {
    return null;
  }

  return (
    validValues.reduce((total, value) => total + value, 0) /
    validValues.length
  );
};

/**
 * The school visit-history endpoint only returns grade/subject IDs, not the
 * attendance columns. Fetch each visit's details to enrich the card with
 * attendance and overall feedback.
 */
const enrichVisitsWithDetails = async (
  visits: VisitHistoryRecord[],
): Promise<VisitHistoryRecord[]> => {
  return Promise.all(
    visits.map(async visit => {
      if (!visit.id) {
        return visit;
      }

      const result = await getVisitDetails(visit.id);

      if (!result.success || !result.data) {
        return visit;
      }

      return {
        ...visit,
        ...result.data,
        average_rating:
          visit.average_rating ?? result.data.average_rating,
        total_questions_rated:
          visit.total_questions_rated ?? result.data.total_questions_rated,
        visitGrades: result.data.visitGrades ?? visit.visitGrades,
      };
    }),
  );
};

const extractSchoolLocation = (school: MyVisitSchool): string | null =>
  school.city ||
  school.address ||
  school.school?.city ||
  school.school?.address ||
  null;

const extractVisitCount = (school: MyVisitSchool): number | null => {
  const raw =
    school.visits_count ??
    school.visit_count ??
    school.visitsCount ??
    school.total_visits;

  if (raw === undefined || raw === null || raw === '') {
    return null;
  }

  const count = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
  return Number.isNaN(count) ? null : count;
};

const extractVisitDate = (visit: VisitHistoryRecord): string | null =>
  formatDisplayDate(
    visit.visit_date || visit.date || visit.visited_at || visit.created_at,
  );

const extractObserverName = (visit: VisitHistoryRecord): string | null => {
  if (typeof visit.visitor === 'string') {
    return visit.visitor;
  }

  if (visit.visitor?.name) {
    return visit.visitor.name;
  }

  if (typeof visit.observer === 'string') {
    return visit.observer;
  }

  if (visit.observer?.name) {
    return visit.observer.name;
  }

  if (typeof visit.observer_name === 'string' && visit.observer_name) {
    return visit.observer_name;
  }

  return null;
};

const extractFeedback = (visit: VisitHistoryRecord): string | null => {
  const candidates = [
    visit.feedback,
    visit.overall_feedback,
    visit.overallFeedback,
    visit.comments,
    visit.comment,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate;
    }

    if (candidate && typeof candidate === 'object') {
      const nested =
        candidate.feedback ||
        candidate.comment ||
        candidate.comments ||
        candidate.text ||
        candidate.message;

      if (typeof nested === 'string' && nested.trim()) {
        return nested;
      }
    }
  }

  return null;
};

const getStatusStyle = (status?: string) => {
  const normalized = (status || '').toLowerCase();

  if (normalized.includes('complete') || normalized.includes('submitted')) {
    return { badge: styles.statusSuccess, text: styles.statusSuccessText };
  }

  if (normalized.includes('progress') || normalized.includes('pending')) {
    return { badge: styles.statusPending, text: styles.statusPendingText };
  }

  return { badge: styles.statusNeutral, text: styles.statusNeutralText };
};

const mapError = (error: any, fallback: string): string => {
  let message = error?.message || fallback;

  if (message.includes('Network request failed')) {
    message = 'Network error. Please check your internet connection.';
  } else if (message.includes('401') || message.includes('Unauthorized')) {
    message = 'Authentication failed. Please login again.';
  } else if (message.includes('404')) {
    message = 'The requested records could not be found.';
  }

  return message;
};

const aggregateSchools = (items: MyVisitSchool[]): MyVisitSchool[] => {
  const groups = new Map<
    string,
    {
      school: MyVisitSchool;
      count: number;
      lastVisit: string | null;
      ratings: number[];
    }
  >();
  const withoutId: MyVisitSchool[] = [];

  items.forEach(item => {
    const id = extractSchoolId(item);

    if (id === null) {
      withoutId.push(item);
      return;
    }

    const key = String(id);
    const rating = extractAverageRating(item);
    const visitDate =
      item.visit_date || item.date || item.visited_at || item.created_at;
    const existing = groups.get(key);

    if (!existing) {
      groups.set(key, {
        school: { ...item },
        count: 1,
        lastVisit: visitDate ? String(visitDate) : null,
        ratings: rating === null ? [] : [rating],
      });
      return;
    }

    existing.count += 1;

    if (visitDate) {
      const currentTime = existing.lastVisit
        ? new Date(existing.lastVisit).getTime()
        : 0;
      const nextTime = new Date(String(visitDate)).getTime();
      if (!Number.isNaN(nextTime) && nextTime >= currentTime) {
        existing.lastVisit = String(visitDate);
      }
    }

    if (rating !== null) {
      existing.ratings.push(rating);
    }
  });

  return [
    ...Array.from(groups.values()).map(group => ({
      ...group.school,
      visits_count: group.count,
      visit_count: group.count,
      last_visit: group.lastVisit || group.school.last_visit,
      average_rating: averageOf(group.ratings) ?? group.school.average_rating,
    })),
    ...withoutId,
  ];
};

type SchoolHistoryNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'SchoolHistory'
>;

export const SchoolHistoryScreen = ({
  navigation,
}: {
  navigation: SchoolHistoryNavigationProp;
}) => {
  const insets = useSafeAreaInsets();

  const [schools, setSchools] = useState<MyVisitSchool[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const [schoolsRefreshing, setSchoolsRefreshing] = useState(false);
  const [schoolsError, setSchoolsError] = useState<string | null>(null);

  const [selectedSchool, setSelectedSchool] = useState<MyVisitSchool | null>(
    null,
  );
  const [visits, setVisits] = useState<VisitHistoryRecord[]>([]);
  const [visitsLoading, setVisitsLoading] = useState(false);
  const [visitsRefreshing, setVisitsRefreshing] = useState(false);
  const [visitsError, setVisitsError] = useState<string | null>(null);

  const [schoolDetails, setSchoolDetails] = useState<SchoolDetails | null>(
    null,
  );
  const [schoolDetailsLoading, setSchoolDetailsLoading] = useState(false);

  const loadSchoolDetails = useCallback(async (school: MyVisitSchool) => {
    const code = extractSchoolCode(school);

    setSchoolDetails(null);

    if (!code) {
      return;
    }

    setSchoolDetailsLoading(true);

    try {
      const result = await getSchoolDetails(code);
      if (result.success && result.data) {
        setSchoolDetails(result.data);
      }
    } finally {
      setSchoolDetailsLoading(false);
    }
  }, []);

  const loadSchools = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setSchoolsRefreshing(true);
    } else {
      setSchoolsLoading(true);
    }
    setSchoolsError(null);

    try {
      const result = await getMyVisitHistory(50);

      if (!result.success) {
        setSchoolsError(
          result.message || 'Failed to load your visit history.',
        );
        if (!isRefresh) {
          setSchools([]);
        }
        return;
      }

      setSchools(aggregateSchools(result.data || []));
    } catch (error: any) {
      setSchoolsError(
        mapError(error, 'Unable to load your visit history.'),
      );
      if (!isRefresh) {
        setSchools([]);
      }
    } finally {
      setSchoolsLoading(false);
      setSchoolsRefreshing(false);
    }
  }, []);

  const loadVisits = useCallback(
    async (school: MyVisitSchool, isRefresh = false) => {
      const schoolId = extractSchoolId(school);

      if (schoolId === null) {
        setVisitsError(
          'This school is missing an ID, so its visit history cannot be loaded.',
        );
        setVisits([]);
        return;
      }

      if (isRefresh) {
        setVisitsRefreshing(true);
      } else {
        setVisitsLoading(true);
      }
      setVisitsError(null);

      try {
        const result = await getSchoolHistory(schoolId);

        if (!result.success) {
          setVisitsError(result.message || 'Failed to load visit history.');
          if (!isRefresh) {
            setVisits([]);
          }
          return;
        }

        const baseVisits = result.data || [];
        setVisits(baseVisits);

        if (baseVisits.length > 0) {
          const enrichedVisits = await enrichVisitsWithDetails(baseVisits);
          setVisits(enrichedVisits);
        }
      } catch (error: any) {
        setVisitsError(mapError(error, 'Unable to load visit history.'));
        if (!isRefresh) {
          setVisits([]);
        }
      } finally {
        setVisitsLoading(false);
        setVisitsRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    loadSchools();
  }, [loadSchools]);

  const handleSelectSchool = (school: MyVisitSchool) => {
    setSelectedSchool(school);
    setVisits([]);
    setVisitsError(null);
    loadVisits(school);
    loadSchoolDetails(school);
  };

  const handleBackToSchools = () => {
    setSelectedSchool(null);
    setVisits([]);
    setVisitsError(null);
    setSchoolDetails(null);
  };

  const handleRefresh = () => {
    if (selectedSchool) {
      loadVisits(selectedSchool, true);
      loadSchoolDetails(selectedSchool);
    } else {
      loadSchools(true);
    }
  };

  const selectedSchoolName = selectedSchool
    ? schoolDetails?.school_name || extractSchoolName(selectedSchool)
    : '';
  const selectedSchoolCode = selectedSchool
    ? schoolDetails?.emis_code || extractSchoolCode(selectedSchool)
    : null;
  const selectedSchoolGender = selectedSchool
    ? capitalize(
        schoolDetails?.school_gender || selectedSchool.school_gender || null,
      )
    : null;
  const selectedSchoolZone =
    (selectedSchool
      ? schoolDetails?.zone || selectedSchool.zone || null
      : null) || null;
  const selectedSchoolLocation = selectedSchool
    ? extractSchoolLocation(selectedSchool)
    : null;
  const selectedSchoolVisitCount = selectedSchool
    ? extractVisitCount(selectedSchool) ?? (visits.length || null)
    : null;
  const selectedSchoolLatestVisit = selectedSchool
    ? (visits.length > 0 ? extractVisitDate(visits[0]) : null) ||
      extractLastVisit(selectedSchool)
    : null;
  const selectedSchoolAverageRating = selectedSchool
    ? averageOf(visits.map(extractAverageRating)) ??
      toNumber(selectedSchool.average_rating)
    : null;
  const selectedSchoolFacts = [
    { label: 'Gender', value: selectedSchoolGender },
    { label: 'Zone', value: selectedSchoolZone },
    {
      label: 'Visits',
      value:
        selectedSchoolVisitCount !== null
          ? String(selectedSchoolVisitCount)
          : null,
    },
    { label: 'Last visit', value: selectedSchoolLatestVisit },
    {
      label: 'Avg. rating',
      value:
        selectedSchoolAverageRating !== null
          ? `${selectedSchoolAverageRating.toFixed(2)} / 5`
          : null,
    },
  ].filter(fact => !!fact.value);

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      refreshControl={
        <RefreshControl
          refreshing={
            selectedSchool ? visitsRefreshing : schoolsRefreshing
          }
          onRefresh={handleRefresh}
          colors={[COLORS.primary]}
          tintColor={COLORS.primary}
        />
      }
    >
      <View style={styles.contentContainer}>
        {selectedSchool ? (
          <>
            <TouchableOpacity
              style={styles.backRow}
              onPress={handleBackToSchools}
              activeOpacity={0.8}
            >
              <ChevronLeft size={18} color={COLORS.primary} />
              <Text style={styles.backText}>All Schools</Text>
            </TouchableOpacity>

            <View style={styles.schoolDetailsCard}>
              <View style={styles.schoolDetailsHeader}>
                <View style={styles.schoolDetailsIcon}>
                  <School size={24} color={COLORS.primary} />
                </View>
                <View style={styles.schoolDetailsTextContainer}>
                  <Text style={styles.schoolDetailsName}>
                    {selectedSchoolName}
                  </Text>
                  {selectedSchoolCode ? (
                    <Text style={styles.schoolDetailsCode}>
                      EMIS: {selectedSchoolCode}
                    </Text>
                  ) : null}
                  {selectedSchoolLocation ? (
                    <Text style={styles.schoolDetailsLocation}>
                      {selectedSchoolLocation}
                    </Text>
                  ) : null}
                </View>
                {schoolDetailsLoading ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : null}
              </View>

              {selectedSchoolFacts.length > 0 ? (
                <View style={styles.schoolFactsGrid}>
                  {selectedSchoolFacts.map(fact => (
                    <View key={fact.label} style={styles.schoolFact}>
                      <Text style={styles.schoolFactLabel}>{fact.label}</Text>
                      <Text style={styles.schoolFactValue}>{fact.value}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {visitsLoading && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>
                  Fetching visit history...
                </Text>
              </View>
            )}

            {!visitsLoading && visitsError && (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{visitsError}</Text>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={() => loadVisits(selectedSchool)}
                >
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}

            {!visitsLoading && !visitsError && visits.length === 0 && (
              <View style={styles.emptyCard}>
                <History size={40} color={COLORS.textSecondary} />
                <Text style={styles.emptyTitle}>No Visits Recorded</Text>
                <Text style={styles.emptyText}>
                  There are no visit records for this school yet.
                </Text>
              </View>
            )}

            {!visitsLoading && !visitsError && visits.length > 0 && (
              <View style={styles.resultsContainer}>
                <Text style={styles.resultsTitle}>
                  Visits ({visits.length})
                </Text>

                {visits.map((visit, index) => {
                  const visitDate = extractVisitDate(visit);
                  const visitRound =
                    visit.visit_round ?? visit.visitRound ?? null;
                  const observerName = extractObserverName(visit);
                  const feedback = extractFeedback(visit);
                  const observedGrades = extractObservedGrades(visit);
                  const averageRating = extractAverageRating(visit);
                  const totalQuestions = extractTotalQuestions(visit);
                  const status =
                    typeof visit.status === 'string'
                      ? visit.status
                      : 'completed';
                  const statusStyle = getStatusStyle(status);
                  const cardTitle = visitDate || `Visit ${index + 1}`;
                  const totalStudents = observedGrades.reduce(
                    (total, grade) => total + grade.totalStudents,
                    0,
                  );
                  const totalPresent = observedGrades.reduce(
                    (total, grade) =>
                      total + grade.presentBoys + grade.presentGirls,
                    0,
                  );
                  const hasAttendanceSummary = observedGrades.some(
                    grade => grade.hasAttendance,
                  );

                  return (
                    <View
                      key={`${visit.id ?? 'visit'}-${index}`}
                      style={styles.visitCard}
                    >
                      <View style={styles.visitHeader}>
                        <View style={styles.visitTitleContainer}>
                          <View style={styles.visitTitleRow}>
                            <Calendar size={16} color={COLORS.primary} />
                            <Text style={styles.visitTitle}>{cardTitle}</Text>
                          </View>
                          {visitRound !== null ? (
                            <Text style={styles.visitSubtitle}>
                              Visit #{visitRound}
                            </Text>
                          ) : null}
                        </View>

                        <View style={styles.visitHeaderRight}>
                          {averageRating !== null ? (
                            <View style={styles.ratingPill}>
                              <Star size={13} color={COLORS.primary} />
                              <Text style={styles.ratingPillText}>
                                {formatRating(averageRating)}
                              </Text>
                            </View>
                          ) : null}

                          <View
                            style={[styles.statusBadge, statusStyle.badge]}
                          >
                            <Text
                              style={[styles.statusText, statusStyle.text]}
                            >
                              {capitalize(status)}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {observerName ? (
                        <View style={styles.metaRow}>
                          <User size={14} color={COLORS.textSecondary} />
                          <Text style={styles.metaText}>{observerName}</Text>
                        </View>
                      ) : null}

                      {observedGrades.length > 0 ||
                      totalQuestions !== null ? (
                        <View style={styles.visitStatsRow}>
                          {observedGrades.length > 0 ? (
                            <View style={styles.visitStat}>
                              <Text style={styles.visitStatLabel}>Grades</Text>
                              <Text style={styles.visitStatValue}>
                                {observedGrades.length}
                              </Text>
                            </View>
                          ) : null}
                          <View style={styles.visitStat}>
                            <Text style={styles.visitStatLabel}>Practices</Text>
                            <Text style={styles.visitStatValue}>
                              {totalQuestions ?? '—'}
                            </Text>
                          </View>
                          {hasAttendanceSummary ? (
                            <View style={styles.visitStat}>
                              <Text style={styles.visitStatLabel}>Present</Text>
                              <Text style={styles.visitStatValue}>
                                {totalPresent}/{totalStudents}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}

                      {observedGrades.length > 0 ? (
                        <View style={styles.gradesBlock}>
                          <Text style={styles.gradesLabel}>
                            Grades & attendance
                          </Text>

                          {observedGrades.map((grade, gradeIndex) => (
                            <View
                              key={`${grade.id ?? 'grade'}-${gradeIndex}`}
                              style={styles.gradeRow}
                            >
                              <View style={styles.gradeNameContainer}>
                                <Text style={styles.gradeName}>
                                  {grade.gradeName}
                                </Text>
                                {grade.subjectName ? (
                                  <Text style={styles.gradeSubject}>
                                    {grade.subjectName}
                                  </Text>
                                ) : null}
                              </View>

                              {grade.hasAttendance ? (
                                <Text style={styles.gradeAttendance}>
                                  {grade.presentBoys + grade.presentGirls}/
                                  {grade.totalStudents}
                                  {'  ·  '}B {grade.presentBoys} · G{' '}
                                  {grade.presentGirls}
                                </Text>
                              ) : (
                                <Text style={styles.gradeAttendanceMissing}>
                                  Attendance unavailable
                                </Text>
                              )}
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {feedback ? (
                        <View style={styles.feedbackBlock}>
                          <Text style={styles.feedbackLabel}>Feedback</Text>
                          <Text style={styles.feedbackText}>{feedback}</Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={{ backgroundColor: "white", padding: 5, borderRadius: 100, marginBottom: 9 }}
              >
                <ArrowLeft color={COLORS.text} size={19} />
              </TouchableOpacity>
              <Text style={styles.screenTitle}>School History</Text>
            </View>
            <Text style={styles.screenSubtitle}>
              Select a school to view its visit history
            </Text>

            {schoolsLoading && schools.length === 0 && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading your schools...</Text>
              </View>
            )}

            {!schoolsLoading && schoolsError && (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{schoolsError}</Text>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={() => loadSchools()}
                >
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}

            {!schoolsLoading && !schoolsError && schools.length === 0 && (
              <View style={styles.emptyCard}>
                <School size={40} color={COLORS.textSecondary} />
                <Text style={styles.emptyTitle}>No Schools Found</Text>
                <Text style={styles.emptyText}>
                  You haven't recorded any school visits yet.
                </Text>
              </View>
            )}

            {!schoolsLoading && schools.length > 0 && (
              <View style={styles.resultsContainer}>
                <Text style={styles.resultsTitle}>
                  Schools ({schools.length})
                </Text>

                {schools.map((school, index) => {
                  const schoolId = extractSchoolId(school);
                  const schoolName = extractSchoolName(school);
                  const schoolCode = extractSchoolCode(school);
                  const schoolLocation = extractSchoolLocation(school);
                  const visitCount = extractVisitCount(school);
                  const lastVisit = extractLastVisit(school);
                  const averageRating = toNumber(school.average_rating);
                  const meta = [
                    schoolCode ? `EMIS: ${schoolCode}` : null,
                    schoolLocation,
                  ]
                    .filter(Boolean)
                    .join(' • ');

                  return (
                    <TouchableOpacity
                      key={`${schoolId ?? 'school'}-${index}`}
                      style={styles.schoolCard}
                      onPress={() => handleSelectSchool(school)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.schoolIconCircle}>
                        <School size={22} color={COLORS.primary} />
                      </View>

                      <View style={styles.schoolTextContainer}>
                        <Text style={styles.schoolName}>{schoolName}</Text>
                        {meta ? (
                          <Text style={styles.schoolMeta}>{meta}</Text>
                        ) : null}

                        <View style={styles.schoolFooterRow}>
                          {visitCount !== null ? (
                            <Text style={styles.schoolVisits}>
                              {visitCount}{' '}
                              {visitCount === 1 ? 'visit' : 'visits'}
                            </Text>
                          ) : null}

                          {lastVisit ? (
                            <View style={styles.schoolFooterItem}>
                              <Calendar
                                size={12}
                                color={COLORS.textSecondary}
                              />
                              <Text style={styles.schoolFooterText}>
                                {lastVisit}
                              </Text>
                            </View>
                          ) : null}

                          {averageRating !== null ? (
                            <View style={styles.schoolRating}>
                              <Star size={12} color={COLORS.primary} />
                              <Text style={styles.schoolRatingText}>
                                {averageRating.toFixed(2)}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <ChevronRight
                        size={22}
                        color={COLORS.textSecondary}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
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
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
    marginLeft: 4,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  screenSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 20,
  },
  titleSpacer: {
    height: 20,
  },
  schoolDetailsCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  schoolDetailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  schoolDetailsIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E8F5E9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  schoolDetailsTextContainer: {
    flex: 1,
  },
  schoolDetailsName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  schoolDetailsCode: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 2,
  },
  schoolDetailsLocation: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  schoolFactsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  schoolFact: {
    width: '50%',
    marginBottom: 10,
    paddingRight: 8,
  },
  schoolFactLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  schoolFactValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  errorCard: {
    backgroundColor: COLORS.errorBackground,
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#FFCDD2',
  },
  errorText: {
    color: COLORS.error,
    fontSize: 14,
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
  loadingContainer: {
    padding: 24,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  resultsContainer: {
    marginTop: 24,
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  schoolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  schoolIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  schoolTextContainer: {
    flex: 1,
  },
  schoolName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 2,
  },
  schoolMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  schoolVisits: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
  schoolFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 6,
  },
  schoolFooterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  schoolFooterText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginLeft: 4,
  },
  schoolRating: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  schoolRatingText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    marginLeft: 3,
  },
  visitCard: {
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  visitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  visitTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  visitTitleContainer: {
    flex: 1,
    marginRight: 8,
  },
  visitTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    marginLeft: 8,
  },
  visitSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginLeft: 24,
  },
  visitHeaderRight: {
    alignItems: 'flex-end',
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  ratingPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    marginLeft: 3,
  },
  statusBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 8,
  },
  statusSuccess: {
    backgroundColor: '#E8F5E9',
  },
  statusPending: {
    backgroundColor: '#FFF8E1',
  },
  statusNeutral: {
    backgroundColor: '#ECEFF1',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  statusSuccessText: {
    color: '#2E7D32',
  },
  statusPendingText: {
    color: '#F57C00',
  },
  statusNeutralText: {
    color: '#546E7A',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  metaText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginLeft: 6,
  },
  visitStatsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginTop: 10,
  },
  visitStat: {
    flex: 1,
    alignItems: 'center',
  },
  visitStatLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  visitStatValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  gradesBlock: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  gradesLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  gradeNameContainer: {
    flex: 1,
    marginRight: 8,
  },
  gradeName: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  gradeSubject: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  gradeAttendance: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  gradeAttendanceMissing: {
    fontSize: 10,
    fontStyle: 'italic',
    color: '#9E9E9E',
  },
  feedbackBlock: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  feedbackLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 4,
  },
  feedbackText: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 19,
  },
});

export default SchoolHistoryScreen;
