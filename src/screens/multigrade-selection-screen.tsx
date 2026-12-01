import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  Alert,
  BackHandler,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronDown } from 'lucide-react-native';
import { RootStackParamList } from '../../App';
import { useObservation } from '../context';
import { useAuth } from '../context/AuthContext';
import {
  addGrades,
  getGrades,
  getSubjects,
  getVisitId,
  GradeCatalogItem,
  SubjectCatalogItem,
} from '../services/api';
import { SubjectPicker } from '../components/SubjectPicker';

type MultiGradeSelectionNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'MultiGradeSelection'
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
};

const SCHOOL_TYPE_LABELS: { [key: string]: string } = {
  primary: 'Primary',
  middle: 'Middle',
  secondary: 'Secondary',
};

export const MultiGradeSelectionScreen = () => {
  const navigation = useNavigation<MultiGradeSelectionNavigationProp>();
  const insets = useSafeAreaInsets();
  const {
    selectedGrades,
    setSelectedGrades,
    gradeData,
    updateGradeData,
    getGradesForApi,
    setGradeCatalog,
  } = useObservation();
  const { startObservation } = useAuth();

  const [grades, setGrades] = useState<GradeCatalogItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [pickerGrade, setPickerGrade] = useState<string | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        () => true,
      );
      return () => backHandler.remove();
    }, []),
  );

  const loadCatalogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSubjectsError(null);

    const [gradesResult, subjectsResult] = await Promise.all([
      getGrades(),
      getSubjects(),
    ]);

    if (gradesResult.success) {
      setGrades(gradesResult.data);
      setGradeCatalog(gradesResult.data);
      if (gradesResult.data.length === 0) {
        setError('No grades have been configured yet.');
      }
    } else {
      setError(gradesResult.message || 'Unable to load grades.');
    }

    if (subjectsResult.success) {
      setSubjects(subjectsResult.data);
      if (subjectsResult.data.length === 0) {
        setSubjectsError('No subjects have been configured yet.');
      }
    } else {
      setSubjectsError(subjectsResult.message || 'Unable to load subjects.');
    }

    setLoading(false);
  }, [setGradeCatalog]);

  useEffect(() => {
    loadCatalogs();
  }, [loadCatalogs]);

  const toggleGrade = (grade: GradeCatalogItem) => {
    const gradeName = grade.name;

    if (selectedGrades.includes(gradeName)) {
      // Keep the entered data so re-opening the grade restores it.
      setSelectedGrades(selectedGrades.filter(g => g !== gradeName));
      if (pickerGrade === gradeName) {
        setPickerGrade(null);
      }
    } else {
      setSelectedGrades([...selectedGrades, gradeName]);
      updateGradeData(gradeName, {
        grade_id: grade.id,
        grade_name: gradeName,
        school_type: grade.school_type,
      });
    }
  };

  const handleSelectSubject = (subject: SubjectCatalogItem) => {
    if (!pickerGrade) {
      return;
    }

    updateGradeData(pickerGrade, {
      subject_id: subject.id,
      subject: subject.name,
    });
  };

  const isFormValid = (): boolean => {
    if (selectedGrades.length === 0) return false;
    for (const grade of selectedGrades) {
      const data = gradeData[grade];
      if (!data?.subject_id || !data?.subject.trim()) return false;
      if (data?.present_girls === undefined || data?.present_girls === null)
        return false;
      if (data?.present_boys === undefined || data?.present_boys === null)
        return false;
      if (data?.total_students === undefined || data?.total_students === null)
        return false;
    }
    return true;
  };

  const handleContinue = async () => {
    if (selectedGrades.length === 0) {
      Alert.alert('Error', 'Please select at least one grade');
      return;
    }

    for (const grade of selectedGrades) {
      const data = gradeData[grade];
      if (!data?.subject_id || !data?.subject.trim()) {
        Alert.alert('Error', `Please select a subject for ${grade}`);
        return;
      }
      if (data?.present_girls === undefined || data?.present_girls === null) {
        Alert.alert('Error', `Please enter girls attendance for ${grade}`);
        return;
      }
      if (data?.present_boys === undefined || data?.present_boys === null) {
        Alert.alert('Error', `Please enter boys attendance for ${grade}`);
        return;
      }
      if (data?.total_students === undefined || data?.total_students === null) {
        Alert.alert('Error', `Please enter total students for ${grade}`);
        return;
      }
      if (!data?.grade_id) {
        Alert.alert(
          'Error',
          `${grade} is missing its catalog ID. Please re-select the grade.`,
        );
        return;
      }
      const totalPresent = (data.present_girls || 0) + (data.present_boys || 0);
      if (totalPresent > (data.total_students || 0)) {
        Alert.alert(
          'Error',
          `Present students cannot exceed total students for ${grade}`,
        );
        return;
      }
    }

    try {
      const gradesForApi = getGradesForApi();

      const storedVisitId = await getVisitId();
      const visitId = storedVisitId ? parseInt(storedVisitId, 10) : null;

      if (!visitId) {
        throw new Error('No visit ID found. Please start a visit first.');
      }

      const addGradesResult = await addGrades(visitId, gradesForApi);

      if (!addGradesResult.success) {
        throw new Error(addGradesResult.message || 'Failed to add grades');
      }

      startObservation();
      navigation.navigate('MultiGradeForm');
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.message || 'Failed to save grades. Please try again.',
      );
    }
  };

  const handleNumberInputChange = (
    grade: string,
    field: 'present_girls' | 'present_boys' | 'total_students',
    text: string,
  ) => {
    if (text === '') {
      updateGradeData(grade, { [field]: 0 });
    } else {
      const numericValue = parseInt(text.replace(/[^0-9]/g, ''), 10);
      if (!isNaN(numericValue)) {
        updateGradeData(grade, { [field]: numericValue });
      }
    }
  };

  const calculateTotalPresent = (girls: number, boys: number): number => {
    return (girls || 0) + (boys || 0);
  };

  const pickerGradeData = pickerGrade ? gradeData[pickerGrade] : null;

  return (
    <ScrollView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.contentContainer}>
        <Text style={styles.screenTitle}>Select Multiple Grades</Text>
        <Text style={styles.screenSubtitle}>
          Select grades and assign subjects and attendance
        </Text>

        <View style={styles.descriptionCard}>
          <Text style={styles.descriptionTitle}>Instructions:</Text>
          <Text style={styles.descriptionText}>
            • Select multiple grades for observation
          </Text>
          <Text style={styles.descriptionText}>
            • Assign subject, girls and boys attendance for each grade
          </Text>
          <Text style={styles.descriptionText}>
            • Click "Continue" to proceed to the observation form
          </Text>
        </View>

        {loading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading grades and subjects...</Text>
          </View>
        )}

        {!loading && error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadCatalogs}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && subjectsError && !error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{subjectsError}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadCatalogs}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading &&
          !error &&
          grades.map(grade => {
            const gradeName = grade.name;
            const currentData = gradeData[gradeName];
            const isSelected = selectedGrades.includes(gradeName);
            const presentGirls = currentData?.present_girls || 0;
            const presentBoys = currentData?.present_boys || 0;
            const totalStudents = currentData?.total_students || 0;
            const totalPresent = calculateTotalPresent(
              presentGirls,
              presentBoys,
            );
            const absentStudents = totalStudents - totalPresent;

            return (
              <View
                key={grade.id}
                style={[styles.card, isSelected && styles.cardSelected]}
              >
                <TouchableOpacity
                  style={styles.cardRow}
                  onPress={() => toggleGrade(grade)}
                  activeOpacity={0.8}
                >
                  <View style={styles.gradeTitleContainer}>
                    <Text
                      style={[
                        styles.cardText,
                        isSelected && styles.cardTextSelected,
                      ]}
                    >
                      {gradeName}
                    </Text>
                    {grade.school_type ? (
                      <Text
                        style={[
                          styles.cardMeta,
                          isSelected && styles.cardMetaSelected,
                        ]}
                      >
                        {SCHOOL_TYPE_LABELS[grade.school_type] ||
                          grade.school_type}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected && <Text style={styles.checkmark}>✓</Text>}
                </TouchableOpacity>

                {isSelected && (
                  <View style={styles.inputContainer}>
                    <Text style={styles.inputLabel}>Subject:</Text>
                    <TouchableOpacity
                      style={styles.subjectSelect}
                      onPress={() => setPickerGrade(gradeName)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={
                          currentData?.subject
                            ? styles.subjectSelectValue
                            : styles.subjectSelectPlaceholder
                        }
                      >
                        {currentData?.subject || 'Select subject'}
                      </Text>
                      <ChevronDown size={18} color={COLORS.primary} />
                    </TouchableOpacity>

                    <View style={styles.attendanceRow}>
                      <View style={styles.attendanceInputContainer}>
                        <Text style={styles.inputLabel}>Girls Present:</Text>
                        <TextInput
                          style={styles.attendanceInput}
                          placeholder="Present girls"
                          placeholderTextColor="#BDBDBD"
                          keyboardType="numeric"
                          value={
                            presentGirls === 0 ? '' : presentGirls.toString()
                          }
                          onChangeText={text =>
                            handleNumberInputChange(
                              gradeName,
                              'present_girls',
                              text,
                            )
                          }
                        />
                      </View>
                      <View style={styles.attendanceInputContainer}>
                        <Text style={styles.inputLabel}>Boys Present:</Text>
                        <TextInput
                          style={styles.attendanceInput}
                          placeholder="Present boys"
                          placeholderTextColor="#BDBDBD"
                          keyboardType="numeric"
                          value={
                            presentBoys === 0 ? '' : presentBoys.toString()
                          }
                          onChangeText={text =>
                            handleNumberInputChange(
                              gradeName,
                              'present_boys',
                              text,
                            )
                          }
                        />
                      </View>
                    </View>

                    <View style={{ marginTop: 9 }}>
                      <Text style={styles.inputLabel}>Total Students:</Text>
                      <TextInput
                        style={styles.totalInput}
                        placeholder="Total enrolled"
                        placeholderTextColor="#BDBDBD"
                        keyboardType="numeric"
                        value={
                          totalStudents === 0 ? '' : totalStudents.toString()
                        }
                        onChangeText={text =>
                          handleNumberInputChange(
                            gradeName,
                            'total_students',
                            text,
                          )
                        }
                      />
                    </View>

                    <View style={styles.statsContainer}>
                      <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Total Present:</Text>
                        <Text style={styles.statValue}>{totalPresent}</Text>
                      </View>
                      <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Absent:</Text>
                        <Text
                          style={[
                            styles.statValue,
                            {
                              color:
                                absentStudents > 0 ? '#D32F2F' : '#4CAF50',
                            },
                          ]}
                        >
                          {absentStudents > 0 ? absentStudents : 0}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
              </View>
            );
          })}

        <TouchableOpacity
          style={[styles.primaryButton, !isFormValid() && styles.disabledButton]}
          onPress={handleContinue}
          disabled={!isFormValid()}
        >
          <Text style={styles.primaryButtonText}>Continue</Text>
        </TouchableOpacity>
      </View>

      <SubjectPicker
        visible={pickerGrade !== null}
        title={pickerGrade ? `Subject for ${pickerGrade}` : 'Select Subject'}
        subjects={subjects}
        selectedId={pickerGradeData?.subject_id}
        onSelect={handleSelectSubject}
        onClose={() => setPickerGrade(null)}
      />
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
    marginBottom: 20,
  },
  loadingContainer: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  errorCard: {
    backgroundColor: COLORS.errorBackground,
    borderRadius: 8,
    padding: 14,
    marginBottom: 16,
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
  card: {
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gradeTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    flex: 1,
  },
  cardText: {
    fontSize: 16,
    color: COLORS.text,
  },
  cardTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  cardMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginLeft: 8,
  },
  cardMetaSelected: {
    color: 'rgba(255,255,255,0.8)',
  },
  checkmark: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  inputContainer: {
    marginTop: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'white',
    marginBottom: 4,
  },
  subjectSelect: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subjectSelectValue: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '600',
  },
  subjectSelectPlaceholder: {
    fontSize: 14,
    color: '#9E9E9E',
  },
  attendanceRow: {
    flexDirection: 'row',
    marginTop: 8,
  },
  attendanceInputContainer: {
    flex: 1,
    marginRight: 8,
  },
  attendanceInput: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 8,
    fontSize: 14,
  },
  totalInput: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 8,
    fontSize: 14,
  },
  statsContainer: {
    marginTop: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    padding: 8,
    borderRadius: 6,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: 'white',
    fontWeight: '500',
  },
  statValue: {
    fontSize: 12,
    color: 'white',
    fontWeight: 'bold',
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  disabledButton: {
    backgroundColor: COLORS.primaryLight,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  descriptionCard: {
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    borderLeftWidth: 4,
  },
  descriptionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 8,
  },
  descriptionText: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 4,
    lineHeight: 18,
  },
});

export default MultiGradeSelectionScreen;
