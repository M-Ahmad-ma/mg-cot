import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  BackHandler,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useObservation } from '../context';
import { useNavigation } from '@react-navigation/native';
import { RootStackParamList } from '../../App';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  getGrades,
  GradeCatalogItem,
} from '../services/api';

type GradeSelectionScreenNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'GradeSelection'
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

export const GradeSelectionScreen = () => {
  const navigation = useNavigation<GradeSelectionScreenNavigationProp>();
  const {
    selectedGrade,
    setSelectedGrade,
    updateGradeData,
    setGradeCatalog,
  } = useObservation();
  const insets = useSafeAreaInsets();

  const [grades, setGrades] = useState<GradeCatalogItem[]>([]);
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

  const loadGrades = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await getGrades();

    if (result.success) {
      setGrades(result.data);
      setGradeCatalog(result.data);

      if (result.data.length === 0) {
        setError('No grades have been configured yet.');
      }
    } else {
      setError(result.message || 'Unable to load grades.');
    }

    setLoading(false);
  }, [setGradeCatalog]);

  useEffect(() => {
    loadGrades();
  }, [loadGrades]);

  const handleSelectGrade = (grade: GradeCatalogItem) => {
    setSelectedGrade(grade.name);
    updateGradeData(grade.name, {
      grade_id: grade.id,
      grade_name: grade.name,
      school_type: grade.school_type,
    });
  };

  const handleNext = () => {
    navigation.navigate('SingleGradeDetails');
  };

  const isFormValid = () => {
    return !!selectedGrade;
  };

  return (
    <ScrollView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.contentContainer}>
        <Text style={styles.screenTitle}>Select Grade</Text>
        <Text style={styles.screenSubtitle}>
          Choose the grade for observation
        </Text>

        {loading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading grades...</Text>
          </View>
        )}

        {!loading && error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadGrades}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading &&
          !error &&
          grades.map(grade => (
            <TouchableOpacity
              key={grade.id}
              style={[
                styles.card,
                selectedGrade === grade.name && styles.cardSelected,
              ]}
              onPress={() => handleSelectGrade(grade)}
            >
              <View style={styles.cardRow}>
                <Text
                  style={[
                    styles.cardText,
                    selectedGrade === grade.name && styles.cardTextSelected,
                  ]}
                >
                  {grade.name}
                </Text>
                {grade.school_type ? (
                  <Text
                    style={[
                      styles.cardMeta,
                      selectedGrade === grade.name && styles.cardMetaSelected,
                    ]}
                  >
                    {SCHOOL_TYPE_LABELS[grade.school_type] || grade.school_type}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}

        <TouchableOpacity
          style={[styles.primaryButton, !isFormValid() && styles.disabledButton]}
          onPress={handleNext}
          disabled={!isFormValid()}
        >
          <Text style={styles.primaryButtonText}>Next</Text>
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
    alignItems: 'center',
    justifyContent: 'space-between',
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
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  cardMetaSelected: {
    color: 'rgba(255,255,255,0.8)',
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
});
