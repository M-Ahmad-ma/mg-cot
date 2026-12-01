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
import {
  getMyVisitHistory,
  getSchoolHistory,
  MyVisitSchool,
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
  school.school_code ||
  school.schoolCode ||
  school.school?.code ||
  school.school?.school_code ||
  school.code ||
  null;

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

const dedupeSchools = (items: MyVisitSchool[]): MyVisitSchool[] => {
  const seen = new Set<number>();

  return items.filter(item => {
    const id = extractSchoolId(item);

    if (id === null) {
      return true;
    }

    if (seen.has(id)) {
      return false;
    }

    seen.add(id);
    return true;
  });
};

export const SchoolHistoryScreen = ({ navigation }) => {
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

  const loadSchools = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setSchoolsRefreshing(true);
    } else {
      setSchoolsLoading(true);
    }
    setSchoolsError(null);

    try {
      const result = await getMyVisitHistory();

      if (!result.success) {
        setSchoolsError(
          result.message || 'Failed to load your visit history.',
        );
        if (!isRefresh) {
          setSchools([]);
        }
        return;
      }

      setSchools(dedupeSchools(result.data || []));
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

        setVisits(result.data || []);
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
  };

  const handleBackToSchools = () => {
    setSelectedSchool(null);
    setVisits([]);
    setVisitsError(null);
  };

  const handleRefresh = () => {
    if (selectedSchool) {
      loadVisits(selectedSchool, true);
    } else {
      loadSchools(true);
    }
  };

  const selectedSchoolName = selectedSchool
    ? extractSchoolName(selectedSchool)
    : '';
  const selectedSchoolCode = selectedSchool
    ? extractSchoolCode(selectedSchool)
    : null;
  const selectedSchoolLocation = selectedSchool
    ? extractSchoolLocation(selectedSchool)
    : null;
  const selectedSchoolMeta = [
    selectedSchoolCode ? `Code: ${selectedSchoolCode}` : null,
    selectedSchoolLocation,
  ]
    .filter(Boolean)
    .join(' • ');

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

            <Text style={styles.screenTitle}>{selectedSchoolName}</Text>
            {selectedSchoolMeta ? (
              <Text style={styles.screenSubtitle}>{selectedSchoolMeta}</Text>
            ) : (
              <View style={styles.titleSpacer} />
            )}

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
                  const observerName = extractObserverName(visit);
                  const feedback = extractFeedback(visit);
                  const status =
                    typeof visit.status === 'string' ? visit.status : null;
                  const statusStyle = getStatusStyle(status || undefined);
                  const cardTitle =
                    visitDate ||
                    (visit.id ? `Visit #${visit.visit_round}` : `Visit ${index + 1}`);

                  return (
                    <View
                      key={`${visit.id ?? 'visit'}-${index}`}
                      style={styles.visitCard}
                    >
                      <View style={styles.visitHeader}>
                        <View style={styles.visitTitleRow}>
                          <Calendar size={16} color={COLORS.primary} />
                          <Text style={styles.visitTitle}>{cardTitle}</Text>
                        </View>

                        {status ? (
                          <View
                            style={[styles.statusBadge, statusStyle.badge]}
                          >
                            <Text
                              style={[styles.statusText, statusStyle.text]}
                            >
                              {status}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {visitDate && visit.id ? (
                        <Text style={styles.visitId}>Visit #{visit.visit_round}</Text>
                      ) : null}

                      {observerName ? (
                        <View style={styles.metaRow}>
                          <User size={14} color={COLORS.textSecondary} />
                          <Text style={styles.metaText}>{observerName}</Text>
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
                  const meta = [
                    schoolCode ? `Code: ${schoolCode}` : null,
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
                        {visitCount !== null ? (
                          <Text style={styles.schoolVisits}>
                            {visitCount}{' '}
                            {visitCount === 1 ? 'visit' : 'visits'}
                          </Text>
                        ) : null}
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
    marginTop: 4,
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
  visitTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    marginLeft: 8,
  },
  visitId: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 8,
    marginLeft: 24,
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
