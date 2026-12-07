import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import {
  CirclePlay,
  History,
  ChevronRight,
  Clock,
  XCircle,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  cancelVisit,
  getMyInProgressVisits,
  InProgressVisit,
} from '../services/api';

type HomeNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;

type HomeScreenProps = {
  navigation: HomeNavigationProp;
};

const COLORS = {
  primary: '#2E7D32',
  primaryLight: '#4CAF50',
  primaryDark: '#1B5E20',
  background: '#F1F8E9',
  card: '#FFFFFF',
  text: '#1B5E20',
  textSecondary: '#558B2F',
  border: '#C8E6C9',
};

const ROLE_LABELS: { [key: string]: string } = {
  admin: 'Administrator',
  deo: 'District Education Officer',
  asdeo: 'Assistant District Education Officer',
  school_leader: 'School Leader',
  unknown: 'User',
};

const formatStartedAt = (value?: string | null): string | null => {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const HomeScreen = ({ navigation }: HomeScreenProps) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [inProgressVisits, setInProgressVisits] = useState<InProgressVisit[]>(
    [],
  );
  const [inProgressLoading, setInProgressLoading] = useState(false);
  const [cancellingVisitId, setCancellingVisitId] = useState<number | null>(
    null,
  );

  const loadInProgressVisits = useCallback(async () => {
    setInProgressLoading(true);
    const result = await getMyInProgressVisits();

    console.log('[Home] In-progress visits result', result);

    if (result.success) {
      setInProgressVisits(result.data);
    }

    setInProgressLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadInProgressVisits();
    }, [loadInProgressVisits]),
  );

  const handleResumeVisit = (visit: InProgressVisit) => {
    const schoolCode = visit.school?.emis_code;

    if (schoolCode) {
      navigation.navigate('ClassroomSelection', {
        initialSchoolCode: schoolCode,
      });
    } else {
      navigation.navigate('ClassroomSelection');
    }
  };

  const handleCancelVisit = (visit: InProgressVisit) => {
    const schoolName = visit.school?.school_name || 'this school';

    Alert.alert(
      'Cancel in-progress visit?',
      `This will cancel the unfinished visit for ${schoolName} and free its observation slot.`,
      [
        { text: 'Keep visit', style: 'cancel' },
        {
          text: 'Cancel visit',
          style: 'destructive',
          onPress: async () => {
            setCancellingVisitId(visit.id);
            const result = await cancelVisit(visit.id);
            setCancellingVisitId(null);

            console.log('[Home] Cancel in-progress visit result', {
              visitId: visit.id,
              result,
            });

            if (result.success) {
              setInProgressVisits(previous =>
                previous.filter(item => item.id !== visit.id),
              );
              showToast('In-progress visit cancelled.', 'success', 3500);
            } else {
              showToast(
                result.message || 'Failed to cancel visit.',
                'error',
                4500,
              );
            }
          },
        },
      ],
    );
  };

  const roleLabel = user?.role ? ROLE_LABELS[user.role] || user.role : null;
  const displayName = user?.profile?.name || user?.cnic || 'User';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('');

  return (
    <ScrollView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.contentContainer}>
        <View style={styles.profileHeader}>
          <View style={styles.userAvatar}>
            <Text style={styles.userAvatarText}>{initials || 'U'}</Text>
          </View>
          <View style={styles.userInfo}>
            {/* <Text style={styles.profileGreeting}>Signed in as</Text> */}
            <Text style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            {roleLabel ? (
              <Text style={styles.userRole}>{roleLabel}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.profileDivider} />

        <Text style={styles.screenTitle}>School Observation</Text>
        <Text style={styles.screenSubtitle}>Choose an option to get started</Text>

        {inProgressVisits.length > 0 ? (
          <View style={styles.inProgressSection}>
            <View style={styles.inProgressHeader}>
              <View style={styles.inProgressTitleRow}>
                <Clock size={16} color={COLORS.primary} />
                <Text style={styles.inProgressTitle}>In-progress visits</Text>
              </View>
              {inProgressLoading ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : null}
            </View>

            <Text style={styles.inProgressSubtitle}>
              Finish or cancel these before starting a new observation.
            </Text>

            {inProgressVisits.map(visit => {
              const startedAt = formatStartedAt(
                visit.visit_started_at || visit.visit_date,
              );
              const gradeNames = (visit.visitGrades || [])
                .map(grade => grade.grade?.name)
                .filter((name): name is string => !!name);
              const meta = [
                visit.school?.emis_code
                  ? `EMIS: ${visit.school.emis_code}`
                  : null,
                visit.visit_round ? `Visit #${visit.visit_round}` : null,
              ]
                .filter(Boolean)
                .join(' • ');
              const isCancelling = cancellingVisitId === visit.id;

              return (
                <View key={visit.id} style={styles.inProgressCard}>
                  <View style={styles.inProgressCardHeader}>
                    <View style={styles.inProgressCardText}>
                      <Text style={styles.inProgressSchool}>
                        {visit.school?.school_name || 'Unnamed school'}
                      </Text>
                      {meta ? (
                        <Text style={styles.inProgressMeta}>{meta}</Text>
                      ) : null}
                      {startedAt ? (
                        <Text style={styles.inProgressStarted}>
                          Started {startedAt}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.inProgressActions}>
                      <TouchableOpacity
                        style={styles.resumeVisitButton}
                        onPress={() => handleResumeVisit(visit)}
                        disabled={isCancelling}
                      >
                        <CirclePlay size={14} color={COLORS.primary} />
                        <Text style={styles.resumeVisitText}>Resume</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.cancelVisitButton,
                          isCancelling && styles.cancelVisitButtonDisabled,
                        ]}
                        onPress={() => handleCancelVisit(visit)}
                        disabled={isCancelling}
                      >
                        {isCancelling ? (
                          <ActivityIndicator size="small" color="#C62828" />
                        ) : (
                          <>
                            <XCircle size={14} color="#C62828" />
                            <Text style={styles.cancelVisitText}>Cancel</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>

                  {gradeNames.length > 0 ? (
                    <View style={styles.inProgressGrades}>
                      {gradeNames.map((name, index) => (
                        <View
                          key={`${name}-${index}`}
                          style={styles.inProgressGradeChip}
                        >
                          <Text style={styles.inProgressGradeText}>{name}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.inProgressNoGrades}>
                      No grades saved yet
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => navigation.navigate('ClassroomSelection')}
          activeOpacity={0.8}
        >
          <View style={[styles.iconCircle, styles.startIconCircle]}>
            <CirclePlay size={26} color="#fff" />
          </View>
          <View style={styles.optionTextContainer}>
            <Text style={styles.optionTitle}>Start Visit</Text>
            <Text style={styles.optionSubtitle}>
              Begin a new classroom observation
            </Text>
          </View>
          <ChevronRight size={22} color={COLORS.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => navigation.navigate('SchoolHistory')}
          activeOpacity={0.8}
        >
          <View style={[styles.iconCircle, styles.historyIconCircle]}>
            <History size={26} color={COLORS.primary} />
          </View>
          <View style={styles.optionTextContainer}>
            <Text style={styles.optionTitle}>School History</Text>
            <Text style={styles.optionSubtitle}>
              View previous visits for a school
            </Text>
          </View>
          <ChevronRight size={22} color={COLORS.textSecondary} />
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
    marginBottom: 24,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  startIconCircle: {
    backgroundColor: COLORS.primary,
  },
  historyIconCircle: {
    backgroundColor: '#E8F5E9',
  },
  optionTextContainer: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  optionSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  inProgressSection: {
    backgroundColor: '#FFF8E1',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  inProgressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  inProgressTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inProgressTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8D6E00',
    marginLeft: 6,
  },
  inProgressSubtitle: {
    fontSize: 12,
    color: '#8D6E00',
    marginBottom: 10,
  },
  inProgressCard: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  inProgressCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  inProgressCardText: {
    flex: 1,
    marginRight: 10,
  },
  inProgressSchool: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  inProgressMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  inProgressStarted: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cancelVisitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  inProgressActions: {
    alignItems: 'flex-end',
  },
  resumeVisitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
  },
  resumeVisitText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    marginLeft: 4,
  },
  cancelVisitButtonDisabled: {
    opacity: 0.6,
  },
  cancelVisitText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#C62828',
    marginLeft: 4,
  },
  inProgressGrades: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
  },
  inProgressGradeChip: {
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 4,
  },
  inProgressGradeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  inProgressNoGrades: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    marginTop: 8,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 14,
  },
  userAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  userAvatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
  },
  profileGreeting: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  userName: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  userRole: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
  },
  profileDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginBottom: 20,
  },
});

export default HomeScreen;
