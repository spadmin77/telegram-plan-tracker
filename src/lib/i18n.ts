import type { ActivityCategory, Language, PermissionKey, UserRole } from '../types';

export interface Strings {
  tabs: {
    overview: string;
    activities: string;
    budget: string;
    share: string;
    admin: string;
  };
  appSubtitle: string;
  yearPlan: string;
  greetingPrefix: string;
  totalBudget: string;
  actualSpent: string;
  remainingBudget: string;
  overBudget: string;
  totalActivities: string;
  totalQuantity: string;
  sessionsCompleted: string;
  completionRate: string;
  tbdBannerTitle: string;
  tbdBannerDesc: (count: number) => string;
  reviewTbd: string;
  budgetBreakdown: string;
  topActivities: string;
  viewAll: string;
  sourceExcel: string;
  searchPlaceholder: string;
  filters: {
    all: string;
    budgeted: string;
    free: string;
    tbd: string;
    completed: string;
  };
  viewCards: string;
  viewTable: string;
  addActivity: string;
  editActivity: string;
  newActivity: string;
  deleteActivity: string;
  confirmDelete: (title: string) => string;
  saveChanges: string;
  cancel: string;
  close: string;
  colNo: string;
  colActivity: string;
  colQuantity: string;
  colCost: string;
  colTotal: string;
  colStatus: string;
  costTbd: string;
  costFree: string;
  currencyUnit: string;
  currencyShort: string;
  noResultsTitle: string;
  noResultsDesc: string;
  resetFilters: string;
  categories: Record<ActivityCategory, string>;
  fields: {
    title: string;
    titlePlaceholder: string;
    quantity: string;
    completed: string;
    costMode: string;
    costModeValue: string;
    costModeFree: string;
    costModeTbd: string;
    plannedCost: string;
    actualCost: string;
    actualCostHint: string;
    category: string;
    quarter: string;
    quarterNone: string;
    notes: string;
    notesPlaceholder: string;
  };
  validation: {
    titleRequired: string;
    quantityInvalid: string;
    costInvalid: string;
  };
  budgetTab: {
    title: string;
    summaryNote: string;
    plannedVsActual: string;
    shareOfTotal: string;
    tbdSectionTitle: string;
    tbdSectionDesc: string;
    tbdAllSet: string;
    setCostPlaceholder: string;
    save: string;
    noBudgetItems: string;
    itemsBudgeted: string;
    itemsFree: string;
    itemsTbd: string;
  };
  shareTab: {
    title: string;
    subtitle: string;
    previewTitle: string;
    copySummary: string;
    copied: string;
    sendToTelegram: string;
    shareViaDevice: string;
    exportSection: string;
    exportXlsx: string;
    exportCsv: string;
    importXlsx: string;
    importDesc: string;
    downloadTemplateXlsx: string;
    downloadTemplateCsv: string;
    templateDownloaded: string;
    importSuccess: (count: number) => string;
    importError: string;
    storageSection: string;
    storageTelegram: string;
    storageLocal: string;
    resetTitle: string;
    resetDesc: string;
    resetButton: string;
    confirmReset: string;
    resetDone: string;
    themeLabel: string;
    languageLabel: string;
  };
  statusLabels: {
    done: string;
    inProgress: string;
    planned: string;
  };
  toast: {
    saved: string;
    added: string;
    deleted: string;
    exportedXlsx: string;
    exportedCsv: string;
    sentToBot: string;
  };
  markSessionDone: string;
  undoSession: string;
  roles: Record<UserRole, string>;
  permissions: Record<PermissionKey, string>;
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    telegramHint: string;
    telegramNotConfiguredTitle: string;
    telegramNotConfiguredDesc: string;
    verifying: string;
    signingIn: string;
    retry: string;
    signOut: string;
    accountTitle: string;
    accessSummary: string;
    allFeaturesEnabled: string;
    noFeaturesAssigned: string;
    noFeaturesDesc: string;
    devModeTitle: string;
    devModeDesc: string;
    devSignInAs: (role: string) => string;
    readOnlyHint: string;
    serverUnreachable: string;
    pendingTitle: string;
    pendingDesc: string;
    blockedTitle: string;
    blockedDesc: string;
    checkStatus: string;
    notifyAdmin: string;
    requestSent: string;
    requestCooldown: string;
    telegramIdLabel: string;
    pendingGuest: string;
  };
  planMeta: {
    editTitle: string;
    teamName: string;
    organization: string;
    planTitle: string;
    year: string;
    currency: string;
    emptyPlanTitle: string;
    emptyPlanDesc: string;
    emptyPlanUserDesc: string;
    workspaceOwn: string;
    workspaceShared: string;
  };
  adminTab: {
    title: string;
    subtitle: string;
    defaultsTitle: string;
    defaultsDesc: string;
    allowAll: string;
    readOnly: string;
    revokeAll: string;
    usersTitle: string;
    emptyUsers: string;
    roleLabel: string;
    usingDefaults: string;
    customAccess: string;
    resetToDefaults: string;
    fullAccessAuto: string;
    superadminOnlyRole: string;
    saved: string;
    totalUsers: string;
    adminsCount: string;
    standardUsers: string;
    youBadge: string;
    featureCol: string;
    userCol: string;
    adminCol: string;
    superCol: string;
    adminOnlyTag: string;
    requireApproval: string;
    pendingBadge: string;
    approvedBadge: string;
    blockedBadge: string;
    approveOwn: string;
    approveShared: string;
    blockUser: string;
    workspaceLabel: string;
    ownPlan: string;
    sharedPlan: string;
    pendingSection: string;
  };
}

export const STRINGS: Record<Language, Strings> = {
  om: {
    tabs: {
      overview: 'Cuunfaa',
      activities: 'Hojiiwwan',
      budget: 'Baasii',
      share: 'Baasuu',
      admin: 'Matrix',
    },
    appSubtitle: 'Karoora Waggaa',
    yearPlan: 'Bara',
    greetingPrefix: 'Baga nagaan dhufte',
    totalBudget: 'Baasii Waliigalaa',
    actualSpent: 'Baasii Dhugaa',
    remainingBudget: 'Hambaa',
    overBudget: 'Darbeera',
    totalActivities: 'Hojiiwwan',
    totalQuantity: "Baay'ina",
    sessionsCompleted: 'Raawwatame',
    completionRate: 'Harka dhibbaantaa raawwii',
    tbdBannerTitle: 'Baasiin isaanii hin murtoofne jira',
    tbdBannerDesc: (count) =>
      `Hojiiwwan ${count} baasii hin qaban. Gatii tilmaamaa itti guutaa.`,
    reviewTbd: 'Ilaali & guuti',
    budgetBreakdown: 'Qoodinsa Baasii',
    topActivities: 'Hojiiwwan Ijoo',
    viewAll: 'Hunda ilaali',
    sourceExcel: 'Faayila Excel irraa',
    searchPlaceholder: 'Hojii barbaadi...',
    filters: {
      all: 'Hunda',
      budgeted: 'Baasii qabu',
      free: 'Bilisaa (0)',
      tbd: 'Hin murtoofne',
      completed: 'Xumurame',
    },
    viewCards: 'Kaardii',
    viewTable: 'Gabatee',
    addActivity: 'Hojii dabali',
    editActivity: 'Hojii gulaali',
    newActivity: 'Hojii haaraa',
    deleteActivity: 'Haqi',
    confirmDelete: (title) => `"${title}" karoora keessaa haquu barbaaddaa?`,
    saveChanges: 'Olkaa’i',
    cancel: 'Dhiisi',
    close: 'Cufi',
    colNo: 'T. Lakk',
    colActivity: 'Hojiiwwan Karoorfaman',
    colQuantity: "Baay'ina",
    colCost: 'Baasii Qarshiidhaan',
    colTotal: 'Baasii Waliigalaa',
    colStatus: 'Haala',
    costTbd: 'Hin murtoofne',
    costFree: '0 (Bilisaa)',
    currencyUnit: 'Qarshii',
    currencyShort: 'Br',
    noResultsTitle: 'Hojiin hin argamne',
    noResultsDesc: 'Jecha barbaacha ykn calaltuu jijjiiriitii irra deebi’ii yaali.',
    resetFilters: 'Calaltuu balleessi',
    categories: {
      worship: 'Tajaajila',
      prayer: 'Kadhata',
      training: 'Leenjii',
      media: 'Miidiyaa',
      charity: 'Gargaarsa',
      fellowship: 'Tokkummaa',
      other: 'Kan biroo',
    },
    fields: {
      title: 'Maqaa hojii',
      titlePlaceholder: 'Fkn: Konferensii dargaggootaa',
      quantity: "Baay'ina (yeroo)",
      completed: 'Kan raawwatame',
      costMode: 'Haala baasii',
      costModeValue: 'Baasii qaba',
      costModeFree: 'Bilisaa (0)',
      costModeTbd: 'Hin murtoofne',
      plannedCost: 'Baasii karoorfame (Qarshii)',
      actualCost: 'Baasii dhugaa itti ba’e (Qarshii)',
      actualCostHint: 'Filannoo — erga raawwatamee booda guuti.',
      category: 'Gosa hojii',
      quarter: 'Kurmaana (Q)',
      quarterNone: 'Hin murtoofne',
      notes: 'Yaadannoo',
      notesPlaceholder: 'Ibsa dabalataa, guyyaa, ykn itti gaafatamaa...',
    },
    validation: {
      titleRequired: 'Maaloo maqaa hojii galchi.',
      quantityInvalid: "Baay'inni 1 ykn isaa ol ta’uu qaba.",
      costInvalid: 'Maaloo lakkoofsa baasii sirrii galchi.',
    },
    budgetTab: {
      title: 'Xiinxala Baasii',
      summaryNote: 'Waliigalatti baasii hojiiwwan tilmaamni itti galmeeffame qofa.',
      plannedVsActual: 'Karoorfame vs Dhugaa',
      shareOfTotal: 'Qooda baasii waliigalaa',
      tbdSectionTitle: 'Baasiiwwan hin murtoofne',
      tbdSectionDesc: 'Hojiiwwan kanaaf baasii tilmaamaa yoo qabaatte asumaan galchi.',
      tbdAllSet: 'Hojiiwwan hundaaf baasiin murtaa’eera.',
      setCostPlaceholder: 'Qarshii galchi',
      save: 'Kaa’i',
      noBudgetItems: 'Hojiiwwan baasii qaban hin jiran.',
      itemsBudgeted: 'Baasii qabu',
      itemsFree: 'Bilisaa',
      itemsTbd: 'Hin murtoofne',
    },
    shareTab: {
      title: 'Qoodi & Daataa',
      subtitle: 'Cuunfaa gara garee Telegramitti ergi ykn gara Excelitti baasi.',
      previewTitle: 'Cuunfaa ergaa Telegram',
      copySummary: 'Barreeffama garagalchi',
      copied: 'Garagalfameera!',
      sendToTelegram: 'Gara Bot ergi',
      shareViaDevice: 'Qoodi',
      exportSection: 'Excel & CSV',
      exportXlsx: 'Gara Excel (.xlsx) baasi',
      exportCsv: 'Gara CSV baasi',
      importXlsx: 'Faayila Excel / CSV galchi',
      importDesc: 'Template guutame fe’uun hojiiwwan galchi.',
      downloadTemplateXlsx: 'Template (.xlsx)',
      downloadTemplateCsv: 'Template (.csv)',
      templateDownloaded: 'Template buufameera',
      importSuccess: (count) => `Hojiiwwan ${count} faayila irraa galaniiru.`,
      importError: 'Faayila kana dubbisuun hin danda’amne. Bifa isaa mirkaneessi.',
      storageSection: 'Olkaa’umsa Daataa',
      storageTelegram: 'Telegram CloudStorage + LocalStorage irratti olkaa’ama.',
      storageLocal: 'Browser kana keessatti (LocalStorage) olkaa’ama.',
      resetTitle: 'Karoora qulqulleessi',
      resetDesc: 'Hojiiwwan hunda haqee karoora duwwaatti deebisa.',
      resetButton: 'Qulqulleessi',
      confirmReset: 'Hojiiwwan hunda haqee karoora duwwaatti deebisuu barbaaddaa?',
      resetDone: 'Karoorri duwwaatti deebi’eera.',
      themeLabel: 'Bifa',
      languageLabel: 'Afaan',
    },
    statusLabels: {
      done: 'Xumurame',
      inProgress: 'Adeemsarra',
      planned: 'Karoorfame',
    },
    toast: {
      saved: 'Jijjiiramni olkaa’ameera',
      added: 'Hojiin haaraan dabalameera',
      deleted: 'Hojiin haqameera',
      exportedXlsx: 'Faayilli Excel buufameera',
      exportedCsv: 'Faayilli CSV buufameera',
      sentToBot: 'Gara Botitti ergameera',
    },
    markSessionDone: 'Raawwatame (+1)',
    undoSession: 'Hir’isi (-1)',
    roles: {
      superadmin: 'Superadmin',
      admin: 'Admin',
      user: 'Fayyadamaa',
    },
    permissions: {
      view_overview: 'Cuunfaa ilaaluu',
      view_activities: 'Hojiiwwan ilaaluu',
      track_progress: 'Raawwii galmeessuu (+1/-1)',
      create_activity: 'Hojii haaraa dabaluu',
      edit_activity: 'Hojii gulaaluu',
      delete_activity: 'Hojii haquu',
      view_budget: 'Baasii ilaaluu',
      edit_budget: 'Baasii gulaaluu & guutuu',
      share_summary: 'Cuunfaa qooduu & Bot erguu',
      export_data: 'Excel / CSV baasuu',
      import_data: 'Excel / CSV galchuu',
      reset_plan: 'Gara jalqabaatti deebisuu',
    },
    auth: {
      loginTitle: 'Telegramiin Seeni',
      loginSubtitle: 'Karoora keessan argachuuf eenyummaa keessan Telegramiin mirkaneessaa.',
      telegramHint: 'Telegram Mini App keessaa yoo bantan ofumaan seena.',
      telegramNotConfiguredTitle: 'Telegram Login hin qophoofne',
      telegramNotConfiguredDesc: 'Sirna kana irratti BOT_TOKEN fi BOT_USERNAME galchuun Telegram Login banaa.',
      verifying: 'Eenyummaa Telegram mirkaneessaa jira...',
      signingIn: 'Seenaa jira...',
      retry: 'Irra deebi’ii yaali',
      signOut: 'Ba’i',
      accountTitle: 'Akkaawuntii & Gahee',
      accessSummary: 'Hayyama amaloota (Features)',
      allFeaturesEnabled: 'Gaheen kun amaloota hunda ni argata.',
      noFeaturesAssigned: 'Hayyamni hin kennamne',
      noFeaturesDesc: 'Admin ykn Superadmin hayyama amalaa akka isiniif banu gaafadhaa.',
      devModeTitle: 'Yaalii Naannoo (Local Dev Mode)',
      devModeDesc: 'BOT_TOKEN waan hin jirreef gaheewwan hunda yaaluuf qofa kan qophaa’e.',
      devSignInAs: (role) => `Akka ${role} seeni`,
      readOnlyHint: 'Ilaaluuf qofa',
      serverUnreachable: 'Sarvarichi hin argamne. Maaloo `npm run server` jalqabsiisaa.',
      pendingTitle: 'Hayyama Eegaa Jira',
      pendingDesc: 'Erga admin bot Telegramiin hayyamee booda appii kana fayyadamuu dandeessu.',
      blockedTitle: 'Itti Fayyadamni Cufameera',
      blockedDesc: 'Bulchaan akkaawuntii keessan cufeera. Yoo gaaffii qabaattan abbaa bot qunnamaa.',
      checkStatus: 'Haala ilaali',
      notifyAdmin: 'Irra deebi’ii gaafadhu',
      requestSent: 'Gaaffiin gara adminitti ergameera.',
      requestCooldown: 'Gaaffiin dhiheenya ergameera.',
      telegramIdLabel: 'Telegram ID',
      pendingGuest: 'Fayyadamaa Haaraa (Pending)',
    },
    planMeta: {
      editTitle: 'Odeeffannoo Karooraa',
      teamName: 'Maqaa garee',
      organization: 'Dhaabbata',
      planTitle: 'Mata duree karooraa',
      year: 'Bara',
      currency: 'Maallaqa',
      emptyPlanTitle: 'Karoorri hin uumamne',
      emptyPlanDesc: 'Maqaa karooraa sirreessaa, hojii dabalaa, ykn template buufadhaa galchaa.',
      emptyPlanUserDesc: 'Karoorrii fi hojiiwwan kan uumaman admin ykn superadmin qofaan.',
      workspaceOwn: 'Karoora dhuunfaa',
      workspaceShared: 'Karoora waloo',
    },
    adminTab: {
      title: 'Permission Matrix',
      subtitle: 'Gahee fi hayyama amaloota to’adhaa.',
      defaultsTitle: 'Hayyama Idilee',
      defaultsDesc: '',
      allowAll: 'Hunda',
      readOnly: 'Ilaaluu',
      revokeAll: 'Cufi',
      usersTitle: 'Fayyadamtoota',
      emptyUsers: 'Fayyadamaan hin jiru.',
      roleLabel: 'Gahee',
      usingDefaults: 'Idilee',
      customAccess: 'Addaa',
      resetToDefaults: 'Idilee',
      fullAccessAuto: 'Amaloota hunda ni argata.',
      superadminOnlyRole: 'Superadmin qofa.',
      saved: 'Hayyamni olkaa’ameera',
      totalUsers: 'Fayyadamtoota',
      adminsCount: 'Adminoota',
      standardUsers: 'Idilee',
      youBadge: 'Isin',
      featureCol: 'Amala',
      userCol: 'User',
      adminCol: 'Adm',
      superCol: 'Sup',
      adminOnlyTag: 'Admin qofa',
      requireApproval: 'Hayyama Bot barbaachisa',
      pendingBadge: 'Eegaa jira',
      approvedBadge: 'Hayyamameera',
      blockedBadge: 'Cufameera',
      approveOwn: 'Dhuunfaa',
      approveShared: 'Waloo',
      blockUser: 'Cufi',
      workspaceLabel: 'Bakka hojii',
      ownPlan: 'Karoora dhuunfaa',
      sharedPlan: 'Karoora waloo',
      pendingSection: 'Gaaffii Hayyamaa',
    },
  },
  en: {
    tabs: {
      overview: 'Overview',
      activities: 'Activities',
      budget: 'Budget',
      share: 'Export',
      admin: 'Matrix',
    },
    appSubtitle: 'Annual Plan',
    yearPlan: 'Year',
    greetingPrefix: 'Welcome',
    totalBudget: 'Total Budget',
    actualSpent: 'Actual Spent',
    remainingBudget: 'Remaining',
    overBudget: 'Over budget',
    totalActivities: 'Activities',
    totalQuantity: 'Total Sessions',
    sessionsCompleted: 'Completed',
    completionRate: 'Completion rate',
    tbdBannerTitle: 'Unbudgeted items need estimates',
    tbdBannerDesc: (count) =>
      `${count} activities do not have a planned cost yet. Tap to review and add estimates.`,
    reviewTbd: 'Review & fill',
    budgetBreakdown: 'Budget Allocation',
    topActivities: 'Key Activities',
    viewAll: 'View all',
    sourceExcel: 'From Excel file',
    searchPlaceholder: 'Search activities...',
    filters: {
      all: 'All',
      budgeted: 'Budgeted',
      free: 'Free (0)',
      tbd: 'TBD',
      completed: 'Done',
    },
    viewCards: 'Cards',
    viewTable: 'Table',
    addActivity: 'Add activity',
    editActivity: 'Edit activity',
    newActivity: 'New activity',
    deleteActivity: 'Delete',
    confirmDelete: (title) => `Remove "${title}" from the plan?`,
    saveChanges: 'Save changes',
    cancel: 'Cancel',
    close: 'Close',
    colNo: 'T. Lakk',
    colActivity: 'Hojiiwwan Karoorfaman',
    colQuantity: "Baay'ina",
    colCost: 'Baasii Qarshiidhaan',
    colTotal: 'Baasii Waliigalaa',
    colStatus: 'Status',
    costTbd: 'TBD',
    costFree: '0 (Free)',
    currencyUnit: 'ETB',
    currencyShort: 'Br',
    noResultsTitle: 'No matching activities',
    noResultsDesc: 'Try a different search term or clear active filters.',
    resetFilters: 'Reset filters',
    categories: {
      worship: 'Worship',
      prayer: 'Prayer',
      training: 'Training',
      media: 'Media',
      charity: 'Outreach',
      fellowship: 'Fellowship',
      other: 'Other',
    },
    fields: {
      title: 'Activity title',
      titlePlaceholder: 'e.g., Youth conference',
      quantity: 'Quantity / times',
      completed: 'Completed count',
      costMode: 'Budget status',
      costModeValue: 'Has cost',
      costModeFree: 'Free (0)',
      costModeTbd: 'TBD (blank)',
      plannedCost: 'Planned cost (Birr)',
      actualCost: 'Actual cost spent (Birr)',
      actualCostHint: 'Optional — record after completion.',
      category: 'Category',
      quarter: 'Quarter',
      quarterNone: 'Unassigned',
      notes: 'Notes',
      notesPlaceholder: 'Extra details, target date, or coordinator...',
    },
    validation: {
      titleRequired: 'Please enter an activity name.',
      quantityInvalid: 'Quantity must be at least 1.',
      costInvalid: 'Please enter a valid non-negative cost.',
    },
    budgetTab: {
      title: 'Budget Breakdown',
      summaryNote: 'Totals sum all activities with a known planned cost.',
      plannedVsActual: 'Planned vs Actual',
      shareOfTotal: 'Share of total budget',
      tbdSectionTitle: 'Pending Estimates (TBD)',
      tbdSectionDesc: 'Add estimated amounts for activities with blank planned costs.',
      tbdAllSet: 'All activities have an assigned budget status.',
      setCostPlaceholder: 'Enter Birr',
      save: 'Save',
      noBudgetItems: 'No budgeted activities yet.',
      itemsBudgeted: 'Budgeted',
      itemsFree: 'Free',
      itemsTbd: 'TBD',
    },
    shareTab: {
      title: 'Share & Data',
      subtitle: 'Copy a formatted summary for Telegram or export back to Excel.',
      previewTitle: 'Telegram message preview',
      copySummary: 'Copy summary',
      copied: 'Copied!',
      sendToTelegram: 'Send to Bot',
      shareViaDevice: 'Share',
      exportSection: 'Excel & CSV',
      exportXlsx: 'Export Excel (.xlsx)',
      exportCsv: 'Export CSV',
      importXlsx: 'Import Excel / CSV',
      importDesc: 'Download the template, fill rows, then import.',
      downloadTemplateXlsx: 'Template (.xlsx)',
      downloadTemplateCsv: 'Template (.csv)',
      templateDownloaded: 'Template downloaded',
      importSuccess: (count) => `Imported ${count} activities.`,
      importError: 'Could not read this file. Please check the spreadsheet format.',
      storageSection: 'Persistence',
      storageTelegram: 'Synced via Telegram CloudStorage + LocalStorage.',
      storageLocal: 'Saved locally in this browser (LocalStorage).',
      resetTitle: 'Clear plan',
      resetDesc: 'Remove all activities and reset this workspace to blank.',
      resetButton: 'Clear plan',
      confirmReset: 'Clear all activities from this workspace?',
      resetDone: 'Workspace cleared.',
      themeLabel: 'Theme',
      languageLabel: 'Language',
    },
    statusLabels: {
      done: 'Done',
      inProgress: 'In progress',
      planned: 'Planned',
    },
    toast: {
      saved: 'Changes saved',
      added: 'Activity added',
      deleted: 'Activity removed',
      exportedXlsx: 'Excel file downloaded',
      exportedCsv: 'CSV file downloaded',
      sentToBot: 'Sent to Telegram bot',
    },
    markSessionDone: 'Mark done (+1)',
    undoSession: 'Undo (-1)',
    roles: {
      superadmin: 'Superadmin',
      admin: 'Admin',
      user: 'User',
    },
    permissions: {
      view_overview: 'View overview',
      view_activities: 'View activities',
      track_progress: 'Track progress (+1/-1)',
      create_activity: 'Add new activities',
      edit_activity: 'Edit activity details',
      delete_activity: 'Delete activities',
      view_budget: 'View budget tab',
      edit_budget: 'Edit & fill budget costs',
      share_summary: 'Share summary & send to bot',
      export_data: 'Export Excel / CSV',
      import_data: 'Import Excel / CSV',
      reset_plan: 'Clear workspace',
    },
    auth: {
      loginTitle: 'Sign in with Telegram',
      loginSubtitle: 'Verify your Telegram account to access your annual plan workspace.',
      telegramHint: 'Opening inside Telegram Mini App signs you in automatically.',
      telegramNotConfiguredTitle: 'Telegram Login not configured',
      telegramNotConfiguredDesc: 'Set BOT_TOKEN and BOT_USERNAME on the server to enable Telegram login.',
      verifying: 'Verifying Telegram session...',
      signingIn: 'Signing in...',
      retry: 'Try again',
      signOut: 'Sign out',
      accountTitle: 'Account & Role',
      accessSummary: 'Feature access',
      allFeaturesEnabled: 'This role automatically has access to all features.',
      noFeaturesAssigned: 'No features enabled yet',
      noFeaturesDesc: 'Ask an admin or superadmin to enable features for your account.',
      devModeTitle: 'Local Dev Mode',
      devModeDesc: 'Enabled only because BOT_TOKEN is unset and ALLOW_DEV_LOGIN=true.',
      devSignInAs: (role) => `Sign in as ${role}`,
      readOnlyHint: 'View only',
      serverUnreachable: 'Cannot reach the backend server. Start it with `npm run server`.',
      pendingTitle: 'Waiting for Approval',
      pendingDesc: 'Once the owner allows your account through the Telegram bot, you can open your plan.',
      blockedTitle: 'Access Disabled',
      blockedDesc: 'Your account has been blocked by an administrator.',
      checkStatus: 'Check status',
      notifyAdmin: 'Ping admin',
      requestSent: 'Approval request sent.',
      requestCooldown: 'Already notified recently.',
      telegramIdLabel: 'Telegram ID',
      pendingGuest: 'New User (Pending)',
    },
    planMeta: {
      editTitle: 'Plan Settings',
      teamName: 'Team name',
      organization: 'Organization',
      planTitle: 'Plan title',
      year: 'Year',
      currency: 'Currency',
      emptyPlanTitle: 'No plan or activities yet',
      emptyPlanDesc: 'Set up your plan details, add an activity, or download the import template.',
      emptyPlanUserDesc: 'Only your admin or superadmin can create plans and activities.',
      workspaceOwn: 'Own Plan',
      workspaceShared: 'Shared Plan',
    },
    adminTab: {
      title: 'Permission Matrix',
      subtitle: 'Manage roles and feature access.',
      defaultsTitle: 'Default User Access',
      defaultsDesc: '',
      allowAll: 'Allow all',
      readOnly: 'View only',
      revokeAll: 'Revoke all',
      usersTitle: 'Users',
      emptyUsers: 'No users signed in yet.',
      roleLabel: 'Role',
      usingDefaults: 'Default',
      customAccess: 'Custom',
      resetToDefaults: 'Defaults',
      fullAccessAuto: 'Full access enabled automatically.',
      superadminOnlyRole: 'Superadmin only.',
      saved: 'Permissions updated',
      totalUsers: 'Users',
      adminsCount: 'Admins',
      standardUsers: 'Members',
      youBadge: 'You',
      featureCol: 'Feature',
      userCol: 'User',
      adminCol: 'Adm',
      superCol: 'Sup',
      adminOnlyTag: 'Admin only',
      requireApproval: 'Require bot approval',
      pendingBadge: 'Pending',
      approvedBadge: 'Approved',
      blockedBadge: 'Blocked',
      approveOwn: 'Own Plan',
      approveShared: 'Shared',
      blockUser: 'Block',
      workspaceLabel: 'Workspace',
      ownPlan: 'Own Plan',
      sharedPlan: 'Shared Plan',
      pendingSection: 'Pending Requests',
    },
  },
};
