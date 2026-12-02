import type { InvestigationCasePriority, ReportType } from '@/types';

export const AGENCY_SETTINGS_STORAGE_KEY = 'dd_agency_settings';

export interface AgencyPreferences {
  readonly agencyName: string;
  readonly defaultInvestigatorName: string;
  readonly defaultInvestigatorRole: string;
  readonly defaultCasePriority: InvestigationCasePriority;
  readonly defaultReportType: ReportType;
  readonly defaultIncludeTraceability: boolean;
  readonly compactEvidenceDensity: boolean;
  readonly showEpistemicBadges: boolean;
}

export const DEFAULT_AGENCY_PREFERENCES: AgencyPreferences = {
  agencyName: 'Data Detective Forensics Unit',
  defaultInvestigatorName: '',
  defaultInvestigatorRole: 'Lead Forensic Analyst',
  defaultCasePriority: 'medium',
  defaultReportType: 'dataset_analysis',
  defaultIncludeTraceability: true,
  compactEvidenceDensity: false,
  showEpistemicBadges: true,
};

/**
 * Reads persisted non-sensitive UI & operational agency preferences.
 * Never writes anything to storage on read and never stores raw dataset
 * rows, findings, or case evidence.
 */
export function readAgencyPreferences(): AgencyPreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_AGENCY_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(AGENCY_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_AGENCY_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AgencyPreferences>;
    return {
      agencyName:
        typeof parsed.agencyName === 'string' && parsed.agencyName.trim()
          ? parsed.agencyName.trim().slice(0, 120)
          : DEFAULT_AGENCY_PREFERENCES.agencyName,
      defaultInvestigatorName:
        typeof parsed.defaultInvestigatorName === 'string'
          ? parsed.defaultInvestigatorName.slice(0, 100)
          : DEFAULT_AGENCY_PREFERENCES.defaultInvestigatorName,
      defaultInvestigatorRole:
        typeof parsed.defaultInvestigatorRole === 'string' &&
        parsed.defaultInvestigatorRole.trim()
          ? parsed.defaultInvestigatorRole.trim().slice(0, 100)
          : DEFAULT_AGENCY_PREFERENCES.defaultInvestigatorRole,
      defaultCasePriority:
        parsed.defaultCasePriority === 'low' ||
        parsed.defaultCasePriority === 'medium' ||
        parsed.defaultCasePriority === 'high' ||
        parsed.defaultCasePriority === 'critical'
          ? parsed.defaultCasePriority
          : DEFAULT_AGENCY_PREFERENCES.defaultCasePriority,
      defaultReportType:
        parsed.defaultReportType === 'dataset_analysis' ||
        parsed.defaultReportType === 'data_quality' ||
        parsed.defaultReportType === 'investigation_dossier' ||
        parsed.defaultReportType === 'statistical_analysis' ||
        parsed.defaultReportType === 'custom'
          ? parsed.defaultReportType
          : DEFAULT_AGENCY_PREFERENCES.defaultReportType,
      defaultIncludeTraceability:
        typeof parsed.defaultIncludeTraceability === 'boolean'
          ? parsed.defaultIncludeTraceability
          : DEFAULT_AGENCY_PREFERENCES.defaultIncludeTraceability,
      compactEvidenceDensity:
        typeof parsed.compactEvidenceDensity === 'boolean'
          ? parsed.compactEvidenceDensity
          : DEFAULT_AGENCY_PREFERENCES.compactEvidenceDensity,
      showEpistemicBadges:
        typeof parsed.showEpistemicBadges === 'boolean'
          ? parsed.showEpistemicBadges
          : DEFAULT_AGENCY_PREFERENCES.showEpistemicBadges,
    };
  } catch {
    return DEFAULT_AGENCY_PREFERENCES;
  }
}

export function saveAgencyPreferences(
  prefs: AgencyPreferences,
): AgencyPreferences {
  const sanitized: AgencyPreferences = {
    agencyName:
      prefs.agencyName.trim().slice(0, 120) ||
      DEFAULT_AGENCY_PREFERENCES.agencyName,
    defaultInvestigatorName: prefs.defaultInvestigatorName.trim().slice(0, 100),
    defaultInvestigatorRole:
      prefs.defaultInvestigatorRole.trim().slice(0, 100) ||
      DEFAULT_AGENCY_PREFERENCES.defaultInvestigatorRole,
    defaultCasePriority: prefs.defaultCasePriority,
    defaultReportType: prefs.defaultReportType,
    defaultIncludeTraceability: Boolean(prefs.defaultIncludeTraceability),
    compactEvidenceDensity: Boolean(prefs.compactEvidenceDensity),
    showEpistemicBadges: Boolean(prefs.showEpistemicBadges),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        AGENCY_SETTINGS_STORAGE_KEY,
        JSON.stringify(sanitized),
      );
    } catch {
      // Ignore QuotaExceededError or private browsing restrictions cleanly
    }
  }
  return sanitized;
}

export function resetAgencyPreferences(): AgencyPreferences {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(AGENCY_SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage access errors cleanly
    }
  }
  return DEFAULT_AGENCY_PREFERENCES;
}
