/**
 * Shared patterns (plan §5, screen group W). Module screens import from here:
 *   import { ListPage, useListState, DataTable, RecordPage, GridEditor } from "@/components/patterns";
 * Recipes: docs/patterns/patterns.md.
 */

// list page (W-01)
export { ListPage, type ListPageProps, type PrimaryAction } from "./list/list-page";
export { FilterBar, ListSearch, clauseText, fieldLabel, type GroupOption, type SortOption } from "./list/filter-bar";
export { SavedViewsMenu, useRememberedView, snapshotToViewFilters, viewToSnapshot } from "./list/saved-views";
export {
  OPERATORS_BY_TYPE,
  clauseToQuery,
  clausesToQuery,
  decodeClause,
  encodeClause,
  matchAll,
  matchClause,
  type FieldType as FilterFieldType,
  type FilterClause,
  type FilterField,
  type FilterOption,
  type Operator,
} from "./list/filters";
export { useListState, parseListParams, serializeListParams, compareValues, type Density, type ListSnapshot, type ListState, type ListView, type QuickFilter, type SortSpec } from "./list/url-state";

// table
export { DataTable, BulkBar, TableSkeletonRows, TableSkeletonCards, valueOf, type BulkAction, type CellEdit, type ColumnKind, type DataTableProps, type TableColumn } from "./table/data-table";
export { DateText, MoneyText, NotStated, HiddenForRole, TotalText, CellText, StatusText, formatAbsolute } from "./table/cells";
export { groupRows, sumMoneyList, totalFor, totalsFor, type GroupDef, type RowGroup, type TotalValue } from "./table/totals";

// record page (W-02, W-04, W-05)
export { RecordPage, RecordRail, useRecordTab, type Deadline, type KeyFact, type RecordAction, type RecordPageProps, type RecordTab, type RelatedRecord } from "./record/record-page";
export { InlineField, FieldList, SectionDrawer, type InlineFieldProps, type SectionDrawerProps } from "./record/fields";
export { ConflictDialog, useRecordWrite, analyseConflict, resolvePatch, type ConflictField, type ConflictState, type RecordWriteOptions } from "./record/conflict";
export { ArchiveDialog, ArchivedBanner, DependentsList, type ArchiveDialogProps } from "./record/archive";

// forms and create flows (W-03), PackForm
export { RecordForm, FormField, useForm, validateField, type FieldSpec, type FieldType, type FormState, type FormValues, type CustomFieldProps } from "./form/form";
export { CreateDrawer, CreatePage, useCreateFlow, useDraft, DraftBanner, SaveState, clearDraft, type CreateDrawerProps, type CreateFlowOptions, type CreateResult } from "./form/create";
export { PackForm, packFields, usePackSchema, KNOWN_FORMATS, type PackFieldSchema, type PackSection, type PackFormProps } from "./form/pack-form";

// sub-resources (W-06, W-07, W-08, tasks)
export { HistoryDrawer, HistoryList } from "./panels/history";
export { FilesPanel } from "./panels/files";
export { CommentsPanel, CommentBody, MentionInput } from "./panels/comments";
export { TasksPanel } from "./panels/tasks";

// bulk edit (W-14), export, import
export { BulkEditDialog, type BulkEditDialogProps, type BulkField } from "./bulk/bulk-edit-dialog";
export { ExportDialog, useExportWithToasts, downloadExport, type ExportColumn, type ExportDialogProps } from "./export/export-dialog";
export { ImportWizard, type ImportWizardProps } from "./import/import-wizard";

// grid editor (§5.6)
export { GridEditor, type GridEditorProps, type TotalItem } from "./grid/grid-editor";
export { parseTSV, toTSV, guessMapping, applyPaste, lineAmount, allErrors, isBlankRow, type GridColumn, type GridColumnType, type GridPicker, type GridRow, type PickerOption } from "./grid/model";

// document surfaces (§5.7)
export { GeneratedDocumentSurface, type GeneratedDocumentSurfaceProps } from "./documents/generated";
export { ReceivedDocumentReview, type ReceivedDocumentReviewProps } from "./documents/received";
export { useDocumentPreview, useDocumentVersions, useDocumentDiff, useDocumentFields, useFinalizeDocument, useReviseDocument, useConfirmField, useCorrectField, useDocumentFileUrl, mockPreview } from "./documents/data";

// system states (W-11, W-12, §5.10)
export { ListEmpty, ErrorPanel, NoAccess, RateLimitPage, MaintenancePage, Banner, ActionButton, permissionText, ListPageSkeleton, RecordPageSkeleton, GridSkeleton, FormSkeleton, type ActionLink } from "./states/states";
export { useOptimisticMutation, type OptimisticOptions } from "./states/optimistic";

// helpers
export { sumDecimals, addDecimals, mulDecimals, compareDecimals, parseDecimalInput, formatDecimal, formatMoneyExact, minorUnits, isDecimal } from "./decimal";
export { usePatternsT } from "./i18n";
export { useMediaQuery, usePhone, useLocalState, isTyping, useDebounced } from "./hooks";
export { packTerm, useWorkspacePacks, type PackTerm, type WorkspacePacks } from "./packs";
