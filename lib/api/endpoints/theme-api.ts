import "server-only";
import { apiRequest, type ApiQuery } from "@/lib/api/client";
import type {
  ApplyThemeResult,
  ThemeConfiguration,
  ThemePreset,
  CurrentTheme,
  PendingRestore,
  PreviewBundle,
  PublishResult,
  ReleasePreview,
  RestoreResult,
  ThemeRelease,
  TemplateDetail,
  TemplateSummary,
  TemplateVersion,
  ThemeDetail,
  ThemePage,
} from "@/lib/themes/types";

/** The Theme Store endpoints of the StoreForge API: `/themes`, `/store/theme`, `/store/templates`. */

export async function listThemesApi(organizationId: string, query: ApiQuery): Promise<ThemePage> {
  const { data, meta } = await apiRequest<ThemePage["items"]>("/themes", { organizationId, query });
  return { items: data, page: meta?.page ?? 1, limit: meta?.limit ?? data.length, total: meta?.total ?? data.length, totalPages: meta?.totalPages ?? 1 };
}

export const getThemeApi = async (organizationId: string, slug: string) =>
  (await apiRequest<ThemeDetail>(`/themes/${encodeURIComponent(slug)}`, { organizationId })).data;

export const getCurrentThemeApi = async (organizationId: string) => (await apiRequest<CurrentTheme>("/store/theme", { organizationId })).data;

export const applyThemeApi = async (organizationId: string, themeSlug: string) =>
  (await apiRequest<ApplyThemeResult>("/store/theme", { method: "POST", json: { themeSlug }, organizationId })).data;

export const publishThemeApi = async (organizationId: string, label?: string) =>
  (await apiRequest<PublishResult>("/store/theme/publish", { method: "POST", json: label ? { label } : {}, organizationId })).data;

export const listTemplatesApi = async (organizationId: string) =>
  (await apiRequest<TemplateSummary[]>("/store/templates", { organizationId })).data;

export const getTemplateApi = async (organizationId: string, id: string) =>
  (await apiRequest<TemplateDetail>(`/store/templates/${id}`, { organizationId })).data;

export const getPreviewApi = async (organizationId: string, id: string) =>
  (await apiRequest<PreviewBundle>(`/store/templates/${id}/preview`, { organizationId })).data;

export const saveDraftApi = async (organizationId: string, id: string, document: unknown, expectedRevision: number) =>
  (await apiRequest<TemplateDetail>(`/store/templates/${id}/draft`, { method: "PUT", json: { document, expectedRevision }, organizationId })).data;

export const publishTemplateApi = async (organizationId: string, id: string, expectedRevision?: number, label?: string) =>
  (await apiRequest<PublishResult>(`/store/templates/${id}/publish`, { method: "POST", json: { expectedRevision, label }, organizationId })).data;

export const listVersionsApi = async (organizationId: string, id: string) =>
  (await apiRequest<TemplateVersion[]>(`/store/templates/${id}/versions`, { organizationId })).data;

export const rollbackApi = async (organizationId: string, id: string, versionId: string) =>
  (await apiRequest<PublishResult>(`/store/templates/${id}/rollback`, { method: "POST", json: { versionId }, organizationId })).data;

/** Theme version history: `/store/theme/releases`. Every publish of the theme is a numbered, immutable version of the whole theme. */
export const listReleasesApi = async (organizationId: string) =>
  (await apiRequest<ThemeRelease[]>("/store/theme/releases", { organizationId })).data;

export const previewReleaseApi = async (organizationId: string, id: string) =>
  (await apiRequest<ReleasePreview>(`/store/theme/releases/${id}/preview`, { organizationId })).data;

export const pendingRestoreApi = async (organizationId: string) =>
  (await apiRequest<PendingRestore | null>("/store/theme/releases/pending", { organizationId })).data;

export const restoreReleaseApi = async (organizationId: string, id: string, body: { confirmReplaceDrafts?: boolean; expectedRevisions?: Record<string, number> }) =>
  (await apiRequest<RestoreResult>(`/store/theme/releases/${id}/restore`, { method: "POST", json: body, organizationId })).data;

/** Theme presets: `/themes/:themeId/presets` and `/store/theme/apply-preset`. */
export const listPresetsApi = async (organizationId: string, themeId: string) =>
  (await apiRequest<ThemePreset[]>(`/themes/${encodeURIComponent(themeId)}/presets`, { organizationId })).data;

export const applyPresetApi = async (organizationId: string, presetId: string, expectedRevision?: number) =>
  (await apiRequest<ThemeConfiguration>("/store/theme/apply-preset", { method: "POST", json: expectedRevision ? { presetId, expectedRevision } : { presetId }, organizationId })).data;
