import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { CirclePlay, History, ChevronRight } from 'lucide-react-native';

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

export const HomeScreen = ({ navigation }: HomeScreenProps) => {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.contentContainer}>
        <Text style={styles.screenTitle}>School Observation</Text>
        <Text style={styles.screenSubtitle}>Choose an option to get started</Text>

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
});

export default HomeScreen;
