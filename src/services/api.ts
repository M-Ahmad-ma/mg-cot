import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getAndSaveUserLocation,
  getSavedLocation,
  UserLocation,
} from './location';

const API_BASE_URL = 'http://175.107.59.164/api';
const TOKEN_KEY = 'auth_token';
const SCHOOL_ID_KEY = 'school_id';
const VISIT_ID_KEY = 'visit_id';
const OBSERVATION_STATE_KEY = 'observation_state';

// Set to false to silence API request/response logs.
const API_DEBUG = true;

const redactSensitive = (text: string): string =>
  text
    .replace(/("token"\s*:\s*")([^"]*)(")/gi, '$1***$3')
    .replace(/("password"\s*:\s*")([^"]*)(")/gi, '$1***$3');

const sanitizeRequestBody = (body: any) => {
  if (typeof body !== 'string') {
    return body;
  }

  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && 'password' in parsed) {
      parsed.password = '***';
    }
    return parsed;
  } catch {
    return body;
  }
};

const apiFetch = async (url: string, options: any = {}): Promise<any> => {
  const nativeFetch = (globalThis as any).fetch;

  if (!API_DEBUG) {
    return nativeFetch(url, options);
  }

  const method = String(options.method || 'GET').toUpperCase();
  const startedAt = Date.now();

  console.log(`[API REQUEST] ${method} ${url}`, {
    body: options.body ? sanitizeRequestBody(options.body) : undefined,
  });

  try {
    const response = await nativeFetch(url, options);
    console.log(
      `[API RESPONSE] ${method} ${url} -> ${response.status} (${Date.now() - startedAt}ms)`,
    );

    try {
      const clonedResponse = response.clone();
      clonedResponse
        .text()
        .then((text: string) => {
          console.log(
            `[API RESPONSE BODY] ${method} ${url}`,
            redactSensitive(text),
          );
        })
        .catch(() => undefined);
    } catch {
      // Response body logging is best-effort.
    }

    return response;
  } catch (error) {
    console.log(`[API ERROR] ${method} ${url}`, error);
    throw error;
  }
};

const log = {
  info: (tag: string, message: string, data?: any) => {
    // Logging disabled
  },
  error: (tag: string, message: string, error?: any) => {
    // Logging disabled
  },
  warn: (tag: string, message: string, data?: any) => {
    // Logging disabled
  },
};

const COLLECTION_KEYS = [
  'data',
  'visits',
  'visit_history',
  'history',
  'schools',
  'items',
  'results',
  'records',
];

const IGNORED_ARRAY_KEYS = ['links', 'meta', 'pagination', 'errors'];

/**
 * Recursively finds the first non-empty array in a response payload.
 * Handles plain arrays, Laravel paginators ({ data: [...] }), nested
 * resources ({ data: { data: [...] } }), and grouped responses
 * ({ data: { visits: [...] } }).
 */
const findFirstObjectArray = (value: any, depth = 0): any[] | null => {
  if (depth > 6 || value === null || typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value : null;
  }

  for (const key of COLLECTION_KEYS) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      const found = findFirstObjectArray(value[key], depth + 1);
      if (found) {
        return found;
      }
    }
  }

  for (const key of Object.keys(value)) {
    if (IGNORED_ARRAY_KEYS.includes(key)) {
      continue;
    }

    const found = findFirstObjectArray(value[key], depth + 1);
    if (found) {
      return found;
    }
  }

  return null;
};

export const saveVisitId = async (visitId: string | number) => {
  try {
    await AsyncStorage.setItem(VISIT_ID_KEY, visitId.toString());
    log.info('VisitId', `Saved visit ID: ${visitId}`);
  } catch (e) {
    log.error('VisitId', 'Failed to save visit ID', e);
  }
};

export const getVisitId = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(VISIT_ID_KEY);
  } catch (e) {
    log.error('VisitId', 'Failed to get visit ID', e);
    return null;
  }
};

export interface VisitHistoryRecord {
  id?: number;
  visit_date?: string;
  date?: string;
  visited_at?: string;
  created_at?: string;
  status?: string;
  observer_name?: string;
  observer?: { name?: string } | string;
  visitor?: { id?: number; name?: string; cnic?: string } | string;
  feedback?: string;
  overall_feedback?: string;
  overallFeedback?: { feedback?: string; [key: string]: any } | string;
  comments?: string;
  school_name?: string;
  school?: {
    id?: number;
    name?: string;
    school_name?: string;
    emis_code?: string;
  } | string;
  visitGrades?: any[];
  average_rating?: number;
  total_questions_rated?: number;
  [key: string]: any;
}

export interface SchoolHistoryResponse {
  success: boolean;
  data?: VisitHistoryRecord[];
  message?: string;
  error?: string;
}

export const getSchoolHistory = async (
  schoolId: number,
): Promise<SchoolHistoryResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('SchoolHistory', `Fetching visit history for school: ${schoolId}`);

    const response = await apiFetch(
      `${API_BASE_URL}/schools/${schoolId}/visit-history`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to fetch visit history (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('SchoolHistory', errorMessage);
      return {
        success: false,
        message: errorMessage,
      };
    }

    const visits: VisitHistoryRecord[] =
      (findFirstObjectArray(parsedResponse) as VisitHistoryRecord[] | null) ||
      [];

    log.info('SchoolHistory', `Fetched ${visits.length} visit records`);
    return {
      success: true,
      data: visits,
      message:
        typeof parsedResponse === 'object' &&
        parsedResponse !== null &&
        parsedResponse.message
          ? parsedResponse.message
          : undefined,
    };
  } catch (error: any) {
    log.error('SchoolHistory', 'Error fetching visit history', error);

    let message = 'Failed to fetch visit history. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export interface SchoolDetails {
  id: number;
  emis_code?: string;
  school_name?: string;
  school_gender?: string;
  zone?: string;
  [key: string]: any;
}

export interface SchoolDetailsResult {
  success: boolean;
  data?: SchoolDetails;
  message?: string;
}

export const getSchoolDetails = async (
  emisCode: string,
): Promise<SchoolDetailsResult> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    const response = await apiFetch(
      `${API_BASE_URL}/school/${encodeURIComponent(emisCode.trim())}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to load school details (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      return { success: false, message: errorMessage };
    }

    return {
      success: true,
      data:
        typeof parsedResponse === 'object' && parsedResponse !== null
          ? parsedResponse.data
          : undefined,
    };
  } catch (error: any) {
    let message = 'Failed to load school details. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return { success: false, message };
  }
};

export interface MyVisitSchool {
  id?: number | string;
  school_id?: number | string;
  name?: string;
  school_name?: string;
  code?: string;
  school_code?: string;
  emis_code?: string;
  city?: string;
  address?: string;
  visits_count?: number;
  visit_count?: number;
  last_visit?: string;
  last_visit_date?: string;
  average_rating?: number;
  school?: {
    id?: number | string;
    school_id?: number | string;
    name?: string;
    school_name?: string;
    code?: string;
    school_code?: string;
    emis_code?: string;
    city?: string;
    address?: string;
  };
  [key: string]: any;
}

export interface MyVisitHistoryResponse {
  success: boolean;
  data?: MyVisitSchool[];
  message?: string;
  error?: string;
}

export const getMyVisitHistory = async (
  limit = 5,
): Promise<MyVisitHistoryResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('MyVisitHistory', 'Fetching schools from visit history');

    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));

    const response = await apiFetch(
      `${API_BASE_URL}/my-visit-history?limit=${safeLimit}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to fetch your visit history (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('MyVisitHistory', errorMessage);
      return {
        success: false,
        message: errorMessage,
      };
    }

    const schools: MyVisitSchool[] =
      (findFirstObjectArray(parsedResponse) as MyVisitSchool[] | null) || [];

    log.info('MyVisitHistory', `Fetched ${schools.length} school records`);
    return {
      success: true,
      data: schools,
      message:
        typeof parsedResponse === 'object' &&
        parsedResponse !== null &&
        parsedResponse.message
          ? parsedResponse.message
          : undefined,
    };
  } catch (error: any) {
    log.error('MyVisitHistory', 'Error fetching visit history', error);

    let message = 'Failed to fetch your visit history. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export const getMySchoolVisitHistory = async (
  schoolId: number,
  limit = 50,
): Promise<MyVisitHistoryResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));

    const response = await apiFetch(
      `${API_BASE_URL}/schools/${schoolId}/my-visit-history?limit=${safeLimit}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to fetch this school's visit history (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      return { success: false, message: errorMessage };
    }

    const visits: MyVisitSchool[] =
      (findFirstObjectArray(parsedResponse) as MyVisitSchool[] | null) || [];

    return { success: true, data: visits };
  } catch (error: any) {
    let message = 'Failed to fetch this school\u2019s visit history. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return { success: false, message, error: error.message };
  }
};

export interface GradeCatalogItem {
  id: number;
  name: string;
  school_type?: string;
}

export interface SubjectCatalogItem {
  id: number;
  name: string;
}

export interface CatalogResponse<T> {
  success: boolean;
  data: T[];
  message?: string;
}

export type SchoolType = 'primary' | 'middle' | 'secondary';

const fetchCatalog = async <T>(
  path: string,
  tag: string,
): Promise<CatalogResponse<T>> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    const response = await apiFetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'MGCOT-App/1.0',
      },
    });

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to load ${tag} (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error(tag, errorMessage);
      return { success: false, data: [], message: errorMessage };
    }

    const rawList =
      typeof parsedResponse === 'object' && parsedResponse !== null
        ? parsedResponse.data ?? parsedResponse.grades ?? parsedResponse.subjects
        : null;

    return {
      success: true,
      data: Array.isArray(rawList) ? (rawList as T[]) : [],
    };
  } catch (error: any) {
    log.error(tag, `Error loading ${tag}`, error);

    let message = `Failed to load ${tag}. Please try again.`;

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return { success: false, data: [], message };
  }
};

export const getGrades = (
  schoolType?: SchoolType,
): Promise<CatalogResponse<GradeCatalogItem>> =>
  fetchCatalog<GradeCatalogItem>(
    schoolType ? `/grades?school_type=${schoolType}` : '/grades',
    'Grades',
  );

export const getSubjects = (): Promise<CatalogResponse<SubjectCatalogItem>> =>
  fetchCatalog<SubjectCatalogItem>('/subjects', 'Subjects');

export const clearVisitId = async () => {
  try {
    await AsyncStorage.removeItem(VISIT_ID_KEY);
    log.info('VisitId', 'Cleared visit ID');
  } catch (e) {
    log.error('VisitId', 'Failed to clear visit ID', e);
  }
};

export interface ObservationState {
  isMultiGrade: boolean | null;
  selectedGrade: string | null;
  selectedGrades: string[];
  gradeData: { [key: string]: GradeData };
  gradeCatalog?: GradeCatalogItem[];
}

export const saveObservationState = async (state: ObservationState) => {
  try {
    await AsyncStorage.setItem(OBSERVATION_STATE_KEY, JSON.stringify(state));
    log.info('ObservationState', 'Saved observation state');
  } catch (e) {
    log.error('ObservationState', 'Failed to save observation state', e);
  }
};

export const getObservationState =
  async (): Promise<ObservationState | null> => {
    try {
      const state = await AsyncStorage.getItem(OBSERVATION_STATE_KEY);
      if (state) {
        log.info('ObservationState', 'Retrieved observation state');
        return JSON.parse(state);
      }
      return null;
    } catch (e) {
      log.error('ObservationState', 'Failed to get observation state', e);
      return null;
    }
  };

export const clearObservationState = async () => {
  try {
    await AsyncStorage.removeItem(OBSERVATION_STATE_KEY);
    log.info('ObservationState', 'Cleared observation state');
  } catch (e) {
    log.error('ObservationState', 'Failed to clear observation state', e);
  }
};

export const saveSchoolId = async (schoolId: string | number) => {
  try {
    await AsyncStorage.setItem(SCHOOL_ID_KEY, schoolId.toString());
    log.info('SchoolId', `Saved school ID: ${schoolId}`);
  } catch (e) {
    log.error('SchoolId', 'Failed to save school ID', e);
  }
};

export const getSchoolId = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(SCHOOL_ID_KEY);
  } catch (e) {
    log.error('SchoolId', 'Failed to get school ID', e);
    return null;
  }
};

export const clearSchoolId = async () => {
  try {
    await AsyncStorage.removeItem(SCHOOL_ID_KEY);
    log.info('SchoolId', 'Cleared school ID');
  } catch (e) {
    log.error('SchoolId', 'Failed to clear school ID', e);
  }
};

export const saveToken = async (token: string) => {
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
    log.info('Auth', 'Token saved');
  } catch (e) {
    log.error('Auth', 'Failed to save token', e);
  }
};

export const getToken = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch (e) {
    log.error('Auth', 'Failed to get token', e);
    return null;
  }
};

export const clearToken = async () => {
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
    log.info('Auth', 'Token cleared');
  } catch (e) {
    log.error('Auth', 'Failed to clear token', e);
  }
};

export const verifySchool = async (schoolCode: string) => {
  const token = await getToken();
  log.info('School', `Verifying school: ${schoolCode}`);

  const response = await apiFetch(`${API_BASE_URL}/school/${schoolCode}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: token ? `Bearer ${token}` : '',
    },
  });

  const data = await response.json();
  log.info('School', `Verify response status: ${response.status}`);

  if (!response.ok) {
    throw new Error(data.message || 'School verification failed');
  }

  const schoolId = data.data?.id || data.school_id || data.school?.id;

  if (schoolId) {
    await saveSchoolId(schoolId);
    log.info('School', `School ID saved: ${schoolId}`);
  } else {
    log.warn('School', 'No school ID found in response');
  }

  return data;
};

export interface ObservationLimit {
  completed_observations?: number;
  in_progress_observations?: number;
  observation_limit?: number;
  advisory?: string | null;
}

export interface StartedVisit {
  id?: number;
  school_id?: number;
  academic_year_id?: number;
  academic_year?: string;
  zone?: string;
  visit_round?: number;
  visit_date?: string;
  status?: string;
  resumed?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  visit_started_at?: string;
  [key: string]: any;
}

export interface StartVisitResult {
  success: boolean;
  message?: string;
  data?: any;
  visitId?: number | null;
  status?: number;
  visit?: StartedVisit | null;
  observationLimit?: ObservationLimit | null;
  error?: string;
}

export const startVisit = async (
  schoolId: number,
): Promise<StartVisitResult> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('Visit', `Starting visit for school: ${schoolId}`);

    const currentLocation: UserLocation | null =
      await getAndSaveUserLocation();
    const savedLocation: UserLocation | null = currentLocation
      ? null
      : await getSavedLocation();
    const location = currentLocation ?? savedLocation;

    const requestBody: any = {};

    if (location) {
      requestBody.latitude = location.latitude;
      requestBody.longitude = location.longitude;
    }

    const response = await apiFetch(
      `${API_BASE_URL}/schools/${schoolId}/start-visit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
        body: JSON.stringify(requestBody),
      },
    );

    const responseText = await response.text();
    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to start visit (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('Visit', `Failed to start visit: ${errorMessage}`);
      return {
        success: false,
        message: errorMessage,
        data: parsedResponse,
        status: response.status,
      };
    }

    let visitId = null;
    let visitPayload: StartedVisit | null = null;
    let observationLimit: ObservationLimit | null = null;

    if (typeof parsedResponse === 'object' && parsedResponse !== null) {
      visitPayload =
        parsedResponse.data?.visit ||
        parsedResponse.visit ||
        null;

      observationLimit =
        parsedResponse.data?.observation_limit ||
        parsedResponse.observation_limit ||
        null;

      visitId =
        visitPayload?.id ||
        parsedResponse.id ||
        parsedResponse.data?.id;

      if (visitId) {
        await saveVisitId(visitId);
        log.info('Visit', `Visit started successfully. Visit ID: ${visitId}`);
      } else {
        log.warn('Visit', 'No visit ID found in response');
      }
    }

    return {
      success: true,
      message:
        (typeof parsedResponse === 'object' && parsedResponse.message) ||
        'Visit started successfully',
      data: parsedResponse,
      visitId: visitId,
      status: response.status,
      visit: visitPayload,
      observationLimit,
    };
  } catch (error: any) {
    log.error('Visit', 'Error starting visit', error);

    let message = 'Failed to start visit. Please try again.';

    if (error.message.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export const startVisitWithSavedSchool =
  async (): Promise<StartVisitResult> => {
    try {
      const schoolId = await getSchoolId();

      if (!schoolId) {
        throw new Error('No school ID found. Please verify a school first.');
      }

      log.info('Visit', `Starting visit with saved school: ${schoolId}`);
      const result = await startVisit(parseInt(schoolId, 10));
      log.info(
        'Visit',
        `Start visit result: ${result.success ? 'Success' : 'Failed'}`,
      );

      return result;
    } catch (error: any) {
      log.error('Visit', 'Error in startVisitWithSavedSchool', error);
      return {
        success: false,
        message: error.message || 'Failed to start visit',
      };
    }
  };

export interface InProgressVisitGrade {
  id?: number;
  grade_id?: number;
  subject_id?: number;
  total_students?: number;
  present_boys?: number;
  present_girls?: number;
  grade?: { id?: number; name?: string; school_type?: string };
  subject?: { id?: number; name?: string };
  [key: string]: any;
}

export interface InProgressVisit {
  id: number;
  school_id: number;
  visit_round?: number;
  status?: string;
  visit_date?: string;
  visit_started_at?: string;
  school?: {
    id?: number;
    school_name?: string;
    emis_code?: string;
  };
  visitGrades?: InProgressVisitGrade[];
  ratingContexts?: any[];
  [key: string]: any;
}

export interface InProgressVisitsResponse {
  success: boolean;
  data: InProgressVisit[];
  message?: string;
}

export const getMyInProgressVisits =
  async (): Promise<InProgressVisitsResponse> => {
    try {
      const token = await getToken();

      if (!token) {
        throw new Error('No authentication token found. Please login first.');
      }

      const response = await apiFetch(`${API_BASE_URL}/my-in-progress-visits`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      });

      const responseText = await response.text();

      let parsedResponse;
      try {
        parsedResponse = JSON.parse(responseText);
      } catch {
        parsedResponse = responseText;
      }

      console.log('[InProgressVisits] parsed response', parsedResponse);

      if (!response.ok) {
        let errorMessage = `Failed to fetch in-progress visits (Status: ${response.status})`;

        if (typeof parsedResponse === 'object' && parsedResponse !== null) {
          errorMessage =
            parsedResponse.message || parsedResponse.error || errorMessage;
        } else if (typeof parsedResponse === 'string') {
          errorMessage = parsedResponse;
        }

        console.log('[InProgressVisits] request failed', {
          status: response.status,
          errorMessage,
        });

        return { success: false, data: [], message: errorMessage };
      }

      const rawVisits =
        typeof parsedResponse === 'object' && parsedResponse !== null
          ? parsedResponse.data?.in_progress_visits ||
            parsedResponse.in_progress_visits
          : null;

      console.log('[InProgressVisits] extracted visits', rawVisits);
      console.log(
        '[InProgressVisits] summary',
        Array.isArray(rawVisits)
          ? rawVisits.map((visit: InProgressVisit) => ({
              id: visit.id,
              school_id: visit.school_id,
              school_name: visit.school?.school_name,
              emis_code: visit.school?.emis_code,
              visit_round: visit.visit_round,
              status: visit.status,
              visit_date: visit.visit_date,
              visit_started_at: visit.visit_started_at,
              grades: (visit.visitGrades || []).map(
                grade => grade.grade?.name,
              ),
              rating_contexts: visit.ratingContexts?.length ?? 0,
            }))
          : rawVisits,
      );

      return {
        success: true,
        data: Array.isArray(rawVisits) ? rawVisits : [],
      };
    } catch (error: any) {
      let message = 'Failed to fetch in-progress visits. Please try again.';

      if (error.message?.includes('No authentication token')) {
        message = error.message;
      } else if (error.name === 'AbortError') {
        message = 'Request timeout. Please check your connection.';
      } else if (error.message?.includes('Network request failed')) {
        message = 'Network connection failed. Please check internet.';
      }

      return { success: false, data: [], message };
    }
  };

export interface CancelVisitResponse {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
}

export const cancelVisit = async (
  visitId: number,
): Promise<CancelVisitResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    const response = await apiFetch(
      `${API_BASE_URL}/visits/${visitId}/cancel`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to cancel visit (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      return { success: false, message: errorMessage, data: parsedResponse };
    }

    return {
      success: true,
      message:
        typeof parsedResponse === 'object' &&
        parsedResponse !== null &&
        parsedResponse.message
          ? parsedResponse.message
          : 'Visit cancelled successfully',
      data: parsedResponse,
    };
  } catch (error: any) {
    let message = 'Failed to cancel visit. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return { success: false, message, error: error.message };
  }
};

export interface AuthUser {
  id?: number;
  cnic?: string;
  role?: string;
  is_admin?: boolean | number;
  profile?: {
    name?: string;
    [key: string]: any;
  } | null;
}

export const login = async (cnic: string, password: string) => {
  try {
    log.info('Auth', `Login attempt for CNIC: ${cnic}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const response = await apiFetch(`${API_BASE_URL}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'MGCOT-App/1.0',
      },
      body: JSON.stringify({ cnic, password }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const responseText = await response.text();
    let data: any;
    try {
      data = JSON.parse(responseText);
    } catch {
      log.error('Auth', 'Invalid JSON response', responseText);
      return {
        success: false,
        message: 'Invalid server response',
        raw: responseText,
      };
    }

    if (!response.ok) {
      log.error('Auth', `Login failed: ${data.message || data.error}`);
      return {
        success: false,
        message:
          data.message || data.error || `Login failed (${response.status})`,
        data,
      };
    }

    const token =
      data.token ||
      data.access_token ||
      data?.data?.token ||
      data?.data?.access_token;

    if (!token) {
      log.warn('Auth', 'Login succeeded but no token found');
      return {
        success: false,
        message: 'Authentication token missing from response',
        data,
      };
    }

    await saveToken(token);
    log.info('Auth', 'Login successful');

    const userPayload = data?.data?.user || data?.user;
    const flatUserPayload = data?.data?.role ? data.data : data?.role ? data : null;

    const user: AuthUser | null = userPayload
      ? userPayload
      : flatUserPayload
      ? {
          id: flatUserPayload.id,
          cnic: flatUserPayload.cnic,
          role: flatUserPayload.role,
          is_admin: flatUserPayload.is_admin,
          profile: flatUserPayload.profile ?? null,
        }
      : null;

    return {
      success: true,
      token,
      data,
      user,
    };
  } catch (error: any) {
    log.error('Auth', 'Login error', error);

    let message = 'Network error. Please try again.';

    if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    } else if (error.message?.includes('Failed to fetch')) {
      message = 'Unable to reach server.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export const getDomainsWithQuestions = async () => {
  try {
    const token = await getToken();
    log.info('Domains', 'Fetching domains with questions');

    const response = await apiFetch(`${API_BASE_URL}/domains-with-questions`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: token ? `Bearer ${token}` : '',
        'User-Agent': 'MGCOT-App/1.0',
      },
    });

    const data = await response.json();

    if (!response.ok) {
      log.error('Domains', 'Failed to fetch domains', data.message);
      throw new Error(data.message || 'Failed to fetch domains');
    }

    log.info('Domains', `Fetched ${data.data?.length || 0} domains`);
    return data;
  } catch (error: any) {
    log.error('Domains', 'Error fetching domains', error);
    return null;
  }
};

export const getDomainWithQuestions = async (domainId: number) => {
  try {
    const token = await getToken();
    log.info('Domains', `Fetching domain ${domainId} with questions`);

    const response = await apiFetch(
      `${API_BASE_URL}/domains/${domainId}/with-questions`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: token ? `Bearer ${token}` : '',
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const data = await response.json();

    if (!response.ok) {
      log.error('Domains', `Failed to fetch domain ${domainId}`, data.message);
      throw new Error(
        data.message || `Failed to fetch domain ${domainId} with questions`,
      );
    }

    log.info('Domains', `Domain ${domainId} fetched successfully`);
    return data;
  } catch (error: any) {
    log.error('Domains', `Error fetching domain ${domainId}`, error);
    return null;
  }
};

export const testConnection = async () => {
  try {
    log.info('Connection', `Testing connection to ${API_BASE_URL}`);

    const response = await apiFetch(API_BASE_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MGCOT-App/1.0',
      },
    });

    log.info('Connection', `Test successful. Status: ${response.status}`);
    return { success: true, status: response.status };
  } catch (error: any) {
    log.error('Connection', 'Test failed', error);
    return { success: false, error: error.message || 'Unknown error' };
  }
};

export interface GradeData {
  grade_id?: number;
  grade_name: string;
  school_type?: string;
  subject_id?: number;
  subject: string;
  total_students: number;
  present_boys: number;
  present_girls: number;
}

export interface PreviousRating {
  question_id: number;
  previous_rating?: number;
  previous_comments?: string;
  average_rating?: number;
}

export interface PreviousRatingsResponse {
  success: boolean;
  data?: PreviousRating[];
  message?: string;
}

export interface RatingItem {
  question_id: number;
  rating: number;
  comments?: string;
}

export interface SubmitRatingsRequest {
  grade_ids?: number[];
  grade_names: string[];
  context_type: 'single' | 'combined';
  ratings: RatingItem[];
}

export interface SubmitRatingsResponse {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
}

export const addGrades = async (
  visitId: number,
  grades: GradeData[],
): Promise<{
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
}> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('Grades', `Adding ${grades.length} grades for visit ${visitId}`);

    const missingCatalogIds = grades.some(
      grade => !grade.grade_id || !grade.subject_id,
    );

    if (missingCatalogIds) {
      return {
        success: false,
        message:
          'Each grade needs a valid grade and subject selection before saving.',
      };
    }

    const payload = grades.map(grade => ({
      grade_id: grade.grade_id,
      subject_id: grade.subject_id,
      total_students: grade.total_students,
      present_boys: grade.present_boys,
      present_girls: grade.present_girls,
    }));

    const response = await apiFetch(
      `${API_BASE_URL}/visits/${visitId}/add-grades`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
        body: JSON.stringify({ grades: payload }),
      },
    );

    const responseText = await response.text();
    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to add grades (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('Grades', errorMessage);
      return {
        success: false,
        message: errorMessage,
        data: parsedResponse,
      };
    }

    log.info('Grades', 'Grades added successfully');
    return {
      success: true,
      message:
        typeof parsedResponse === 'object' && parsedResponse.message
          ? parsedResponse.message
          : 'Grades added successfully',
      data: parsedResponse,
    };
  } catch (error: any) {
    log.error('Grades', 'Error adding grades', error);

    let message = 'Failed to add grades. Please try again.';

    if (error.message.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export const getPreviousRatings = async (
  visitId: number,
  gradeNames: string[],
  contextType: 'single' | 'combined',
  gradeIds?: number[],
): Promise<PreviousRatingsResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('Ratings', `Fetching previous ratings for visit ${visitId}`);
    log.info(
      'Ratings',
      `Context: ${contextType}, Grades: ${gradeNames.join(', ')}`,
    );

    const response = await apiFetch(
      `${API_BASE_URL}/visits/${visitId}/previous-ratings`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
        body: JSON.stringify({
          grade_names: gradeNames,
          ...(gradeIds && gradeIds.length ? { grade_ids: gradeIds } : {}),
          context_type: contextType,
        }),
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to fetch previous ratings (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('Ratings', errorMessage);
      return {
        success: false,
        message: errorMessage,
      };
    }

    const ratings =
      typeof parsedResponse === 'object' && parsedResponse !== null
        ? parsedResponse.data?.previous_ratings ||
        parsedResponse.previous_ratings ||
        []
        : [];

    log.info('Ratings', `Fetched ${ratings.length} previous ratings`);
    return {
      success: true,
      data: ratings,
    };
  } catch (error: any) {
    log.error('Ratings', 'Error fetching previous ratings', error);

    let message = 'Failed to fetch previous ratings. Please try again.';

    if (error.message.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
    };
  }
};

export const submitRatings = async (
  visitId: number,
  request: SubmitRatingsRequest,
): Promise<SubmitRatingsResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('Ratings', `Submitting ratings for visit ${visitId}`);
    log.info(
      'Ratings',
      `Context: ${request.context_type}, Grades: ${request.grade_names.join(
        ', ',
      )}`,
    );
    log.info('Ratings', `Submitting ${request.ratings.length} ratings`);

    const payload: any = { ...request };
    if (!payload.grade_ids || payload.grade_ids.length === 0) {
      delete payload.grade_ids;
    }

    const response = await apiFetch(
      `${API_BASE_URL}/visits/${visitId}/submit-ratings`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
        body: JSON.stringify(payload),
      },
    );

    const responseText = await response.text();
    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to submit ratings (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('Ratings', errorMessage);
      return {
        success: false,
        message: errorMessage,
        data: parsedResponse,
      };
    }

    log.info('Ratings', 'Ratings submitted successfully');
    return {
      success: true,
      message:
        typeof parsedResponse === 'object' && parsedResponse.message
          ? parsedResponse.message
          : 'Ratings submitted successfully',
      data: parsedResponse,
    };
  } catch (error: any) {
    log.error('Ratings', 'Error submitting ratings', error);

    let message = 'Failed to submit ratings. Please try again.';

    if (error.message.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export interface TeacherDiscussionQuestion {
  id: number;
  question: string;
  order?: number;
}

export interface TeacherDiscussionResponse {
  success: boolean;
  data?: TeacherDiscussionQuestion[];
  message?: string;
}

export interface TeacherDiscussionApiResponse {
  success: boolean;
  data: {
    questions: TeacherDiscussionQuestion[];
    total_questions: number;
  };
  message?: string;
}

export interface SubmitTeacherDiscussionRequest {
  responses: {
    question_id: number;
    response: boolean;
    message?: string;
  }[];
}

export interface SubmitTeacherDiscussionResponse {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
}

export const getTeacherDiscussionQuestions =
  async (): Promise<TeacherDiscussionResponse> => {
    try {
      const token = await getToken();

      if (!token) {
        throw new Error('No authentication token found. Please login first.');
      }

      log.info('TeacherDiscussion', 'Fetching teacher discussion questions');

      const response = await apiFetch(
        `${API_BASE_URL}/teacher-discussion/questions`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
            'User-Agent': 'MGCOT-App/1.0',
          },
        },
      );

      const responseText = await response.text();

      let parsedResponse;
      try {
        parsedResponse = JSON.parse(responseText);
      } catch {
        parsedResponse = responseText;
      }

      if (!response.ok) {
        let errorMessage = `Failed to fetch questions (Status: ${response.status})`;

        if (typeof parsedResponse === 'object' && parsedResponse !== null) {
          errorMessage =
            parsedResponse.message || parsedResponse.error || errorMessage;
        } else if (typeof parsedResponse === 'string') {
          errorMessage = parsedResponse;
        }

        log.error('TeacherDiscussion', errorMessage);
        return {
          success: false,
          message: errorMessage,
        };
      }

      const questions =
        typeof parsedResponse === 'object' && parsedResponse !== null
          ? parsedResponse.data?.questions || parsedResponse.questions || []
          : [];

      log.info('TeacherDiscussion', `Fetched ${questions.length} questions`);
      return {
        success: true,
        data: questions,
      };
    } catch (error: any) {
      log.error('TeacherDiscussion', 'Error fetching questions', error);

      let message = 'Failed to fetch questions. Please try again.';

      if (error.message.includes('No authentication token')) {
        message = error.message;
      } else if (error.name === 'AbortError') {
        message = 'Request timeout. Please check your connection.';
      } else if (error.message?.includes('Network request failed')) {
        message = 'Network connection failed. Please check internet.';
      }

      return {
        success: false,
        message,
      };
    }
  };

export const submitTeacherDiscussion = async (
  visitId: number,
  request: SubmitTeacherDiscussionRequest,
): Promise<SubmitTeacherDiscussionResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info(
      'TeacherDiscussion',
      `Submitting teacher discussion for visit ${visitId}`,
    );
    log.info(
      'TeacherDiscussion',
      `Submitting ${request.responses.length} responses`,
    );

    const response = await apiFetch(
      `${API_BASE_URL}/visits/${visitId}/teacher-discussion`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
        body: JSON.stringify(request),
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to submit discussion (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('TeacherDiscussion', errorMessage);
      return {
        success: false,
        message: errorMessage,
        data: parsedResponse,
      };
    }

    log.info('TeacherDiscussion', 'Discussion submitted successfully');
    return {
      success: true,
      message:
        typeof parsedResponse === 'object' && parsedResponse.message
          ? parsedResponse.message
          : 'Discussion submitted successfully',
      data: parsedResponse,
    };
  } catch (error: any) {
    log.error('TeacherDiscussion', 'Error submitting discussion', error);

    let message = 'Failed to submit discussion. Please try again.';

    if (error.message.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};

export interface ScoreChange {
  previous_score: number;
  current_score: number;
  score_difference: number;
  direction: 'improved' | 'declined' | 'unchanged';
}

export interface FeedbackPractice {
  question_id: number;
  practice: string;
  score: number;
  change_from_previous?: ScoreChange | null;
}

export interface FeedbackDomain {
  domain_id: number;
  domain: string;
  average_score: number;
  practices: FeedbackPractice[];
  change_from_previous?: ScoreChange | null;
}

export interface FeedbackPerformance {
  average_score: number | null;
  total_questions_rated: number;
  domains: FeedbackDomain[];
  change_from_previous?: ScoreChange | null;
}

export interface HistoricalTrend extends FeedbackPerformance {
  visit_id: number;
  visit_date?: string | null;
  visit_round?: number | null;
}

export interface FeedbackContext {
  rating_context_id: number;
  context_type: 'single' | 'combined';
  grade_ids: number[];
  grade_names: string[];
  historical_trends: HistoricalTrend[];
  current_observation: FeedbackPerformance;
}

export interface PostObservationFeedbackResponse {
  success: boolean;
  data?: {
    visit_id: number;
    school_id: number;
    feedback_contexts: FeedbackContext[];
  };
  message?: string;
}

export interface VisitDetailsRecord {
  id: number;
  school_id: number;
  visit_round?: number;
  status?: string;
  visit_date?: string;
  created_at?: string;
  school?: {
    id?: number;
    school_name?: string;
    emis_code?: string;
  };
  visitor?: {
    id?: number;
    name?: string;
    cnic?: string;
  };
  visitGrades?: {
    id?: number;
    grade_id?: number;
    subject_id?: number;
    total_students?: number;
    present_boys?: number;
    present_girls?: number;
    grade?: { id?: number; name?: string; school_type?: string };
    subject?: { id?: number; name?: string };
  }[];
  [key: string]: any;
}

export interface PostObservationFeedbackResult {
  success: boolean;
  data?: PostObservationFeedbackResponse['data'];
  message?: string;
}

export const getPostObservationFeedback = async (
  visitId: number,
): Promise<PostObservationFeedbackResult> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    const response = await apiFetch(
      `${API_BASE_URL}/visits/${visitId}/post-observation-feedback`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'MGCOT-App/1.0',
        },
      },
    );

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to load observation results (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('PostObservation', errorMessage);
      return { success: false, message: errorMessage };
    }

    return {
      success: true,
      data:
        typeof parsedResponse === 'object' && parsedResponse !== null
          ? parsedResponse.data
          : undefined,
      message:
        typeof parsedResponse === 'object' &&
        parsedResponse !== null &&
        parsedResponse.message
          ? parsedResponse.message
          : undefined,
    };
  } catch (error: any) {
    log.error('PostObservation', 'Error loading observation results', error);

    let message = 'Failed to load observation results. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return { success: false, message };
  }
};

export interface VisitDetailsResult {
  success: boolean;
  data?: VisitDetailsRecord;
  message?: string;
}

export const getVisitDetails = async (
  visitId: number,
): Promise<VisitDetailsResult> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    const response = await apiFetch(`${API_BASE_URL}/visits/${visitId}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'MGCOT-App/1.0',
      },
    });

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to load visit details (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      return { success: false, message: errorMessage };
    }

    return {
      success: true,
      data:
        typeof parsedResponse === 'object' && parsedResponse !== null
          ? parsedResponse.data
          : undefined,
    };
  } catch (error: any) {
    let message = 'Failed to load visit details. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return { success: false, message };
  }
};


export interface SubmitVisitFeedbackRequest {
  feedback: string;
}

export interface SubmitVisitFeedbackResponse {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
}

export const submitVisitFeedback = async (
  visitId: number,
  request: SubmitVisitFeedbackRequest,
): Promise<SubmitVisitFeedbackResponse> => {
  try {
    const token = await getToken();

    if (!token) {
      throw new Error('No authentication token found. Please login first.');
    }

    log.info('VisitFeedback', `Submitting feedback for visit ${visitId}`);

    const response = await apiFetch(`${API_BASE_URL}/visits/${visitId}/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'MGCOT-App/1.0',
      },
      body: JSON.stringify(request),
    });

    const responseText = await response.text();

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(responseText);
    } catch {
      parsedResponse = responseText;
    }

    if (!response.ok) {
      let errorMessage = `Failed to submit feedback (Status: ${response.status})`;

      if (typeof parsedResponse === 'object' && parsedResponse !== null) {
        errorMessage =
          parsedResponse.message || parsedResponse.error || errorMessage;
      } else if (typeof parsedResponse === 'string') {
        errorMessage = parsedResponse;
      }

      log.error('VisitFeedback', errorMessage);
      return {
        success: false,
        message: errorMessage,
        data: parsedResponse,
      };
    }

    log.info('VisitFeedback', 'Feedback submitted successfully');
    return {
      success: true,
      message:
        typeof parsedResponse === 'object' &&
        parsedResponse !== null &&
        parsedResponse.message
          ? parsedResponse.message
          : 'Feedback submitted successfully',
      data: parsedResponse,
    };
  } catch (error: any) {
    log.error('VisitFeedback', 'Error submitting feedback', error);

    let message = 'Failed to submit feedback. Please try again.';

    if (error.message?.includes('No authentication token')) {
      message = error.message;
    } else if (error.name === 'AbortError') {
      message = 'Request timeout. Please check your connection.';
    } else if (error.message?.includes('Network request failed')) {
      message = 'Network connection failed. Please check internet.';
    }

    return {
      success: false,
      message,
      error: error.message,
    };
  }
};
