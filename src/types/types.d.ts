declare const unsafeWindow: unknown;
type Mutable<T> = import("./utility").Mutable<T>;
type Equal<X, Y> = import("./utility").Equal<X, Y>;
type KeysOfType<T, P> = import("./utility").KeysOfType<T, P>;
type KeysOfExactType<T, P> = import("./utility").KeysOfExactType<T, P>;
type ValueOf<T extends object> = import("./utility").ValueOf<T>;
type DeepPartial<T> = import("./utility").DeepPartial<T>;
type DeepRequired<T> = import("./utility").DeepRequired<T>;
type SetRequired<T, K extends keyof T> = import("./utility").SetRequired<T, K>;
type SetDeepRequired<T, K extends keyof T> = import("./utility").SetDeepRequired<T, K>;
type ReverseMap<T extends Record<PropertyKey, PropertyKey>> = import("./utility").ReverseMap<T>;
type ElementOf<T extends readonly unknown[]> = import("./utility").ElementOf<T>;
type ArrayToMap<
  T extends ReadonlyArray<Record<PropertyKey, unknown>>,
  K extends keyof ElementOf<T>,
> = import("./utility").ArrayToMap<T, K>;
type ArrayToMap2<
  T extends ReadonlyArray<Record<PropertyKey, unknown>>,
  K extends keyof ElementOf<T>,
  K2 extends keyof ElementOf<T>,
> = import("./utility").ArrayToMap2<T, K, K2>;
type WithDefault<T, V> = import("./utility").WithDefault<T, V>;
type WithDefaultKey<
  T extends Record<PropertyKey, unknown>,
  K extends PropertyKey,
  V,
> = import("./utility").WithDefaultKey<T, K, V>;
type Awaitable<T> = import("./utility").Awaitable<T>;
type Arrayable<T> = import("./utility").Arrayable<T>;
type IndexedType<
  T extends object,
  K extends number | string | symbol = number,
> = import("./utility").IndexedType<T, K>;
type IDBInsertType<T extends object> = import("./utility").IDBInsertType<T>;

type RGB = import("./color").RGB;
type HSL = import("./color").HSL;
type RGBA = import("./color").RGBA;
type HSLA = import("./color").HSLA;
type Palette = import("./color").Palette;
type PaletteConverter = import("./color").PaletteConverter;
type PaletteModifier = import("./color").PaletteModifier;
type PaletteModifierStep = import("./color").PaletteModifierStep;
type PaletteModifierSchedule = import("./color").PaletteModifierSchedule;

type Template = import("./config").Template;
type AppStorage = import("./config").AppStorage;
type Settings = import("./config").Settings;
type OnlineSettings = import("./config").OnlineSettings;
type SettingsSection = import("./config").SettingsSection;
type SettingsCategory = import("./config").SettingsCategory;
type InputType = import("./config").InputType;
type Permission = import("./config").Permission;
type ConfigurableSettings = import("./config").ConfigurableSettings;
type ConfigurableSettingsOption<V extends ConfigurableSettings["id"]> =
  import("./config").ConfigurableSettingsOption<V>;
type ConfigurableSettingsOptions = import("./config").ConfigurableSettingsOptions;
type ConfigParamsBase<T, V, R> = import("./config").ConfigParamsBase<T, V, R>;
type CheckboxConfigParams = import("./config").CheckboxConfigParams;
type TextConfigParams = import("./config").TextConfigParams;
type ColorpickerConfigParams = import("./config").ColorpickerConfigParams;
type NumberConfigParams = import("./config").NumberConfigParams;
type SliderConfigParams = import("./config").SliderConfigParams;
type KeybindConfigParams = import("./config").KeybindConfigParams;
type BackgroundPoolConfigParams = import("./config").BackgroundPoolConfigParams;
type CheckboxGroupConfigParams = import("./config").CheckboxGroupConfigParams;
type DropdownConfigParams = import("./config").DropdownConfigParams;
type DropdownTextConfigParams = import("./config").DropdownTextConfigParams;
type UserListConfigParams = import("./config").UserListConfigParams;
type ConfigParams = import("./config").ConfigParams;
type ConfigValueOfType<T extends ConfigParams["type"]> = import("./config").ConfigValueOfType<T>;
type ConfigVisibilityContext = import("./config").ConfigVisibilityContext;
type Item = import("./models").Item;
type ItemList = import("./models").ItemList;
type LinkPreviewInfoRow = import("./models").LinkPreviewInfoRow;
type ItemPreview = import("./models").ItemPreview;
type UnpurifiedItem = import("./models").UnpurifiedItem;
type ItemIcon = import("./models").ItemIcon;
type Class = import("./models").Class;
type ClassPreviewTag = import("./models").ClassPreviewTag;
type ClassPreview = import("./models").ClassPreview;
type Author = import("./models").Author;
type Oredict = import("./models").Oredict;
type AutoLinkSearchTag = import("./models").AutoLinkSearchTag;
type AutoLinkEntryType = import("./models").AutoLinkEntryType;
type AutoLinkBaseEntry = import("./models").AutoLinkBaseEntry;
type AutoLinkItemEntry = import("./models").AutoLinkItemEntry;
type AutoLinkClassEntry = import("./models").AutoLinkClassEntry;
type AutoLinkAuthorEntry = import("./models").AutoLinkAuthorEntry;
type AutoLinkOredictEntry = import("./models").AutoLinkOredictEntry;
type AutoLinkEntry = import("./models").AutoLinkEntry;
type AutoLinkEntries = import("./models").AutoLinkEntries;
type Almanacs = import("./models").Almanacs;
type AlmanacsPage = import("./models").AlmanacsPage;
type ChangedStorage = import("./models").ChangedStorage;
type RecipeIngredient = import("./models").RecipeIngredient;
type Recipe = import("./models").Recipe;
type SimpleRecipe = import("./models").SimpleRecipe;
type RecipeList = import("./models").RecipeList;
type ItemType = import("./models").ItemType;
type Profile = import("./models").Profile;
type Advancement = import("./models").Advancement;
type AdvancementProgression = import("./models").AdvancementProgression;
type VerifyContent = import("./models").VerifyContent;
type VerifyCheckResult = import("./models").VerifyCheckResult;
type TableAcceptable = import("./table").TableAcceptable;
type TableViewMode = import("./table").TableViewMode;
type ColumnOption<T> = import("./table").ColumnOption<T>;
type ColumnOptions<T> = import("./table").ColumnOptions<T>;
type ColumnOptionInitializer<T> = import("./table").ColumnOptionInitializer<T>;
type ColumnOptionsInitializer<T> = import("./table").ColumnOptionsInitializer<T>;
type EditConfigs<T> = import("./table").EditConfigs<T>;
type EditOptionInitializer = import("./table").EditOptionInitializer;
type EditOptionsInitializer<T> = import("./table").EditOptionsInitializer<T>;
type TableRowData<T> = import("./table").TableRowData<T>;
type TableDataMap<T extends TableAcceptable> = import("./table").TableDataMap<T>;
type TableRowSelection = import("./table").TableRowSelection;
type TableDataList<T extends TableAcceptable> = import("./table").TableDataList<T>;
type TableDisplayRule<T> = import("./table").TableDisplayRule<T>;
type TableContext<T extends TableAcceptable> = import("./table").TableContext<T>;
type ConfigParser<TConfig extends object> = import("./table").ConfigParser<TConfig>;
type DataParser<TData extends TableAcceptable> = import("./table").DataParser<TData>;
type TimerDataGetter = import("./table").TimerDataGetter;
type TimerDataFormatter = import("./table").TimerDataFormatter;
type InputListBindElement = import("./table").InputListBindElement;
type InputListOnInitSuggestion = import("./table").InputListOnInitSuggestion;
type InputListOnModifySuggestion = import("./table").InputListOnModifySuggestion;
type SuggestionCallbackManager = import("./table").SuggestionCallbackManager;
type SuggestionConfigManager = import("./table").SuggestionConfigManager;

type InputListOption = import("./props").InputListOption;

type AttitudePickerState = import("./props").AttitudePickerState;

type AttitudeStickerListProps = import("./props").AttitudeStickerListProps;

type StickerViewerOption = import("./props").StickerViewerOption;

type AttitudeReactorsOption = import("./props").AttitudeReactorsOption;

type LinkPreviewOption = import("./props").LinkPreviewOption;

type ContextMenuOption = import("./props").ContextMenuOption;

type PopoverOption =
  | InputListOption
  | AttitudePickerState
  | StickerViewerOption
  | AttitudeReactorsOption
  | LinkPreviewOption
  | ContextMenuOption;
type McmodEditorInnerMetaData = import("./editor").McmodEditorInnerMetaData;
type McmodItemEditorInnerData = import("./editor").McmodItemEditorInnerData;
type McmodEditorMetaData = import("./editor").McmodEditorMetaData;
type McmodItemEditorData = import("./editor").McmodItemEditorData;
type McmodClassEditorInnerData = import("./editor").McmodClassEditorInnerData;
type McmodClassEditorData = import("./editor").McmodClassEditorData;
type McmodTabEditorInnerData = import("./editor").McmodTabEditorInnerData;
type McmodTabEditorData = import("./editor").McmodTabEditorData;
type McmodAuthorEditorInnerData = import("./editor").McmodAuthorEditorInnerData;
type McmodAuthorEditorData = import("./editor").McmodAuthorEditorData;
type McmodPostEditorInnerData = import("./editor").McmodPostEditorInnerData;
type McmodPostEditorData = import("./editor").McmodPostEditorData;
type McmodVersionEditorInnerData = import("./editor").McmodVersionEditorInnerData;
type McmodVersionEditorData = import("./editor").McmodVersionEditorData;
type ClassName = import("./models").ClassName;
type Key = import("./models").Key;
type ContextMenuDisplayRule = import("./ui").ContextMenuDisplayRule;
type ContextMenuCallback = import("./ui").ContextMenuCallback;
type ContextMenuItem = import("./ui").ContextMenuItem;
type ContextMenuItems = import("./ui").ContextMenuItems;
type ContextMenuItemOption = import("./ui").ContextMenuItemOption;
type ProgressBarDisplayRule = import("./ui").ProgressBarDisplayRule;
type ItemCustomTypeList = import("./models").ItemCustomTypeList;
type InputValueNumericRange = import("./ui").InputValueNumericRange;
type InputValueFiniteNumericRange = import("./ui").InputValueFiniteNumericRange;
type InputValueLabel = import("./ui").InputValueLabel;
type InputValueSet = import("./ui").InputValueSet;
type InputValueTextSet = import("./ui").InputValueTextSet;
type InputValueRange = import("./ui").InputValueRange;
type InputSuggestion = import("./ui").InputSuggestion;
type InputSimplifiedSuggestion = import("./ui").InputSimplifiedSuggestion;
type InputSuggestionRate = import("./ui").InputSuggestionRate;
type InputRatedSuggestion = import("./ui").InputRatedSuggestion;
type InputSuccessfulChangeCallBack<T> = import("./ui").InputSuccessfulChangeCallBack<T>;
type InputControlRef<T> = import("./ui").InputControlRef<T>;
type InputLimit = import("./ui").InputLimit;
type InputOption = import("./ui").InputOption;
type TableInputOption = import("./ui").TableInputOption;
type InputValidInfo<T> = import("./ui").InputValidInfo<T>;
type ConfigOption = import("./ui").ConfigOption;
type PreSubmission = import("./ui").PreSubmission;
type GameVersion = import("./models").GameVersion;
type CFGameVersion = import("./models").CFGameVersion;
type MRGameVersion = import("./models").MRGameVersion;
type GameVersionCompareEntry = import("./models").GameVersionCompareEntry;
type RecentlyVisited = import("./models").RecentlyVisited;
type AnimatedTexture = import("./models").AnimatedTexture;
type EditorAlertHTMLModifier = import("./editor").EditorAlertHTMLModifier;
type EditorAlertForm = import("./editor").EditorAlertForm;
type ModalTypeTypes = import("./modal").ModalTypeTypes;
type ModalBroadcastRecord = import("./modal").ModalBroadcastRecord;
type ModalOption<T extends import("../modal/ModalType.ts").ModalType> =
  import("./modal").ModalOption<T>;

type RequestToastRecord = import("./modal").RequestToastRecord;
type ScheduleRequestTypes = import("./schedule").ScheduleRequestTypes;
type ScheduleRequest = import("./schedule").ScheduleRequest;
type ScheduleRequestOption = import("./schedule").ScheduleRequestOption;
type ScheduleRequestList = import("./schedule").ScheduleRequestList;
type TextCompareMode = import("./editor").TextCompareMode;
type JsDiffResult = import("./editor").JsDiffResult;
type JsDiffResultList = import("./editor").JsDiffResultList;
type Splash = import("./models").Splash;
type ClassRelation = import("./models").ClassRelation;
type RankUserStorage = import("./models").RankUserStorage;
type RankStorage = import("./models").RankStorage;
type RankDisplay = import("./models").RankDisplay;
type FileDisplay = import("./models").FileDisplay;
type JsonFrameToolOnClickCallback = import("./jsonframe").JsonFrameToolOnClickCallback;
type JsonFrameToolDisplayCondition = import("./jsonframe").JsonFrameToolDisplayCondition;
type JsonFrameTool = import("./jsonframe").JsonFrameTool;
type ItemJsonFrameConfig = import("./jsonframe").ItemJsonFrameConfig;
type ItemJsonFrameApplication = import("./jsonframe").ItemJsonFrameApplication;
type RecipeJsonFrameGuiBound = import("./jsonframe").RecipeJsonFrameGuiBound;
type JsonStorage<T extends TableAcceptable> = import("./jsonframe").JsonStorage<T>;

type WebRequest = import("./request").WebRequest;
type RequestResult<R> = import("./request").RequestResult<R>;
type RequestQueueExecution<T, R, C> = import("./request").RequestQueueExecution<T, R, C>;
type RequestQueueBackup<T, R, C> = import("./request").RequestQueueBackup<T, R, C>;
type Attitude = import("./attitude").Attitude;
type AttitudeRecord = import("./attitude").AttitudeRecord;
type AttitudeStats = import("./attitude").AttitudeStats;
type AttitudeTarget = import("./attitude").AttitudeTarget;
type MapKeyHandler<V, K> = import("./attitude").MapKeyHandler<V, K>;
type StructureEditorBlocktype = import("./structure").StructureEditorBlocktype;

type SupabaseErrorResponse = import("./supabase").SupabaseErrorResponse;
type SupabaseTrackSplashResponse = import("./supabase").SupabaseTrackSplashResponse;
type SupabaseByteChartResponse = import("./supabase").SupabaseByteChartResponse;
type SupabaseAuthenticatorResponse = import("./supabase").SupabaseAuthenticatorResponse;
type SupabaseSyncSettingsResponse = import("./supabase").SupabaseSyncSettingsResponse;
type SupabaseCustomSplash = import("./supabase").SupabaseCustomSplash;
type SupabaseUploadSplashResponse = import("./supabase").SupabaseUploadSplashResponse;
type SupabaseGetCustomSplashesResponse = import("./supabase").SupabaseGetCustomSplashesResponse;
type AttitudeCounts = import("./supabase").AttitudeCounts;
type SupabaseAttitudeCountRow = import("./supabase").SupabaseAttitudeCountRow;
type SupabaseAttitudeUserCountRow = import("./supabase").SupabaseAttitudeUserCountRow;
type SupabaseAttitudeReactorRow = import("./supabase").SupabaseAttitudeReactorRow;
type SupabaseAttitudeStickerQuotaRow = import("./supabase").SupabaseAttitudeStickerQuotaRow;
type SupabaseAttitudeInboxListRow = import("./supabase").SupabaseAttitudeInboxListRow;
type SupabaseAttitudeStatsRow = import("./supabase").SupabaseAttitudeStatsRow;
type SupabaseAttitudeCheckRow = import("./supabase").SupabaseAttitudeCheckRow;
type SupabaseAttitudePutResponse = import("./supabase").SupabaseAttitudePutResponse;
type SupabaseAttitudeSticker = import("./supabase").SupabaseAttitudeSticker;
type StickerPlazaSort = import("./supabase").StickerPlazaSort;
type SupabaseAttitudeStickerPlazaRow = import("./supabase").SupabaseAttitudeStickerPlazaRow;
type SupabaseAttitudeStickerFavoriteRow = import("./supabase").SupabaseAttitudeStickerFavoriteRow;
type SupabaseAttitudeStickerQuota = import("./supabase").SupabaseAttitudeStickerQuota;
type SupabaseAttitudeStickerPutResponse = import("./supabase").SupabaseAttitudeStickerPutResponse;
type SupabaseAttitudeInboxItem = import("./supabase").SupabaseAttitudeInboxItem;
