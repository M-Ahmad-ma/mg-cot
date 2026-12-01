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
import { useAuth } from '../context/AuthContext';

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

export const HomeScreen = ({ navigation }: HomeScreenProps) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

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
