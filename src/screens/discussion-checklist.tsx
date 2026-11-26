import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  BackHandler,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { useObservation, useTimer } from '../context';
import { useAuth } from '../context/AuthContext';
import {
  clearObservationState,
  submitTeacherDiscussion,
  submitVisitFeedback,
  getVisitId,
} from '../services/api';

type DiscussionChecklistRouteProp = RouteProp<
  RootStackParamList,
  'DiscussionChecklist'
>;
type DiscussionChecklistNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'DiscussionChecklist'
>;

interface NoQuestion {
  id: number;
  question: string;
  order?: number;
}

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
  success: '#388E3C',
};

export const DiscussionChecklistScreen = () => {
  const route = useRoute<DiscussionChecklistRouteProp>();
  const navigation = useNavigation<DiscussionChecklistNavigationProp>();
  const insets = useSafeAreaInsets();
  const { resetObservation } = useObservation();
  const { endObservation } = useAuth();
  const { stopTimer } = useTimer();

  const { noQuestions: initialNoQuestions } = route.params || {};

  const [noQuestions] = useState<NoQuestion[]>(initialNoQuestions || []);
  const [discussed, setDiscussed] = useState<{ [key: number]: boolean }>({});
  const [messages, setMessages] = useState<{ [key: number]: string }>({});
  const [overallFeedback, setOverallFeedback] = useState('');
  const [loading, setLoading] = useState(false);

  const hasAtLeastOneSelected =
    noQuestions.length > 0 && noQuestions.every(q => discussed[q.id]);

  const hasAllMessages =
    noQuestions.length > 0 &&
    noQuestions.every(q => discussed[q.id] && messages[q.id]?.trim());

  const hasOverallFeedback = overallFeedback.trim().length > 0;

  useFocusEffect(
    React.useCallback(() => {
      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        () => true,
      );
      return () => backHandler.remove();
    }, []),
  );

  const isCompleteDisabled =
    loading ||
    (noQuestions.length > 0 && (!hasAtLeastOneSelected || !hasAllMessages)) ||
    !hasOverallFeedback;

  const toggleDiscussed = useCallback((questionId: number) => {
    setDiscussed(prev => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  }, []);

  const handleContinue = async () => {
    if (noQuestions.length > 0 && !hasAtLeastOneSelected) {
      Alert.alert(
        'Selection Required',
        'Please select at least one item that was discussed with the teacher.',
      );
      return;
    }

    if (!hasAllMessages) {
      Alert.alert(
        'Message Required',
        'Please enter a message for each item that was discussed with the teacher.',
      );
      return;
    }

    if (!hasOverallFeedback) {
      Alert.alert(
        'Feedback Required',
        'Please enter overall feedback for this observation before completing.',
      );
      return;
    }

    const storedVisitId = await getVisitId();
    const visitId = storedVisitId ? parseInt(storedVisitId, 10) : null;

    if (!visitId) {
      Alert.alert('Error', 'No visit ID found. Please start a visit first.');
      return;
    }

    try {
      setLoading(true);

      // Step 1: Submit the overall feedback for this observation
      const feedbackResult = await submitVisitFeedback(visitId, {
        feedback: overallFeedback.trim(),
      });

      if (!feedbackResult.success) {
        Alert.alert(
          'Feedback Submission Failed',
          feedbackResult.message ||
            'Could not submit feedback. Please try again.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
            },
            {
              text: 'Retry',
              onPress: handleContinue,
            },
          ],
        );
        return;
      }

      // Step 2: Submit teacher discussion responses, when there are items
      if (noQuestions.length > 0) {
        const responses = noQuestions.map(q => ({
          question_id: q.id,
          response: discussed[q.id] || false,
          message: messages[q.id]?.trim() || undefined,
        }));

        const result = await submitTeacherDiscussion(visitId, { responses });

        if (!result.success) {
          Alert.alert(
            'Submission Warning',
            result.message ||
              'Failed to submit discussion. Do you want to continue anyway?',
            [
              {
                text: 'Cancel',
                style: 'cancel',
              },
              {
                text: 'Continue',
                onPress: completeObservation,
              },
            ],
          );
          return;
        }
      }

      Alert.alert('Success', 'Observation submitted successfully!', [
        {
          text: 'OK',
          onPress: async () => {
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
          },
        },
      ]);
    } catch {
      Alert.alert(
        'Error',
        'An unexpected error occurred. Do you want to continue anyway?',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Continue',
            onPress: completeObservation,
          },
        ],
      );
    } finally {
      setLoading(false);
    }
  };

  const completeObservation = async () => {
    try {
      stopTimer();
      await clearObservationState();
      await resetObservation();
      endObservation();

      Alert.alert(
        'Observation Complete',
        'Your observation has been submitted successfully. Would you like to start a new observation?',
        [
          {
            text: 'Yes',
            onPress: () => {
              const rootNavigation = navigation.getParent();
              if (rootNavigation) {
                rootNavigation.reset({
                  index: 0,
                  routes: [{ name: 'Main' }],
                });
              }
            },
          },
        ],
      );
    } catch {
      Alert.alert(
        'Error',
        'There was an error completing the observation. Please try again.',
        [
          {
            text: 'OK',
            onPress: () => {
              const rootNavigation = navigation.getParent();
              if (rootNavigation) {
                rootNavigation.reset({
                  index: 0,
                  routes: [{ name: 'Main' }],
                });
              }
            },
          },
        ],
      );
    }
  };

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.contentContainer}>
        <Text style={styles.screenTitle}>Discussion Checklist</Text>
        <Text style={styles.screenSubtitle}>
          {noQuestions.length > 0
            ? `Mark items that were discussed with the teacher (${noQuestions.length} items need discussion)`
            : 'No items to discuss (all questions answered Yes)'}
        </Text>

        {loading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Submitting...</Text>
          </View>
        )}

        {!loading && noQuestions.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Discussion Items</Text>
            <Text style={styles.emptyText}>
              There are no discussion items required for this observation. You
              can still provide overall feedback below.
            </Text>
          </View>
        )}

        {!loading &&
          noQuestions.map((question, index) => (
            <View key={question.id || index}>
              <TouchableOpacity
                style={[
                  styles.checklistCard,
                  discussed[question.id] && styles.checklistCardDiscussed,
                ]}
                onPress={() => toggleDiscussed(question.id)}
              >
                <View style={styles.checklistRow}>
                  <Text
                    style={[
                      styles.checklistText,
                      discussed[question.id] && styles.checklistTextDiscussed,
                    ]}
                  >
                    {question.question}
                  </Text>
                  <View
                    style={[
                      styles.checkbox,
                      discussed[question.id] && styles.checkboxChecked,
                    ]}
                  >
                    {discussed[question.id] && (
                      <Text style={styles.checkboxCheck}>✓</Text>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
              {discussed[question.id] && (
                <View style={styles.messageInputContainer}>
                  <Text style={styles.messageLabel}>Message (Required)</Text>
                  <TextInput
                    style={styles.messageInput}
                    placeholder="Enter discussion notes..."
                    placeholderTextColor="#BDBDBD"
                    multiline
                    numberOfLines={3}
                    value={messages[question.id] || ''}
                    onChangeText={text =>
                      setMessages(prev => ({ ...prev, [question.id]: text }))
                    }
                  />
                </View>
              )}
            </View>
          ))}

        <View style={styles.feedbackSection}>
          <Text style={styles.feedbackTitle}>Overall Feedback (Required)</Text>
          <Text style={styles.feedbackSubtitle}>
            Provide general feedback for the whole observation. This is separate
            from the individual items above.
          </Text>
          <TextInput
            style={styles.feedbackInput}
            placeholder="Enter overall feedback for this observation..."
            placeholderTextColor="#BDBDBD"
            multiline
            numberOfLines={5}
            value={overallFeedback}
            onChangeText={setOverallFeedback}
          />
        </View>

        <TouchableOpacity
          style={[
            styles.primaryButton,
            isCompleteDisabled && styles.primaryButtonDisabled,
          ]}
          onPress={handleContinue}
          disabled={isCompleteDisabled}
        >
          <Text style={styles.primaryButtonText}>
            {loading ? 'Submitting...' : 'Complete Observation'}
          </Text>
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    padding: 24,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: COLORS.primary,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  checklistCard: {
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  checklistCardDiscussed: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  messageInputContainer: {
    marginTop: -8,
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: COLORS.primaryLight,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  messageLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 8,
  },
  messageInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  messageInputError: {
    borderColor: COLORS.error,
  },
  checklistRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checklistText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  checklistTextDiscussed: {
    color: '#fff',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  checkboxChecked: {
    backgroundColor: '#fff',
  },
  checkboxCheck: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: 14,
  },
  feedbackSection: {
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 8,
    marginTop: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  feedbackTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 6,
  },
  feedbackSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 12,
    lineHeight: 17,
  },
  feedbackInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  primaryButtonDisabled: {
    backgroundColor: COLORS.border,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
});

export default DiscussionChecklistScreen;
