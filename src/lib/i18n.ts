import type { ActivityCategory, Language, PermissionKey, PlanRole } from '../types';

export interface Strings {
  tabs: {
    overview: string;
    activities: string;
    budget: string;
    share: string;
    admin: string;
    settings: string;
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
    attendanceToggle: string;
    attendanceModeLabel: string;
    modeAttendance: string;
    modeContribution: string;
  };
  attendance: {
    openBtn: string;
    contribBtn: string;
    title: string;
    contribTitle: string;
    dateLabel: string;
    monthLabel: string;
    present: string;
    absent: string;
    excused: string;
    paid: string;
    unpaid: string;
    amountPlaceholder: string;
    addPersonPlaceholder: string;
    addPersonBtn: string;
    emptyList: string;
    saved: string;
    summaryPresent: (n: number) => string;
    summaryAbsent: (n: number) => string;
    summaryPaid: (n: number) => string;
    summaryTotal: (amt: string) => string;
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
  roles: Record<PlanRole, string>;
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
    devOwner: string;
    devCreator: string;
    devUser: string;
    readOnlyHint: string;
    serverUnreachable: string;
    checkStatus: string;
    requestSent: string;
    requestCooldown: string;
    telegramIdLabel: string;
    superadminBadge: string;
    creatorApproved: string;
    creatorPending: string;
    creatorRevoked: string;
  };
  hub: {
    title: string;
    subtitle: string;
    joinTitle: string;
    joinDesc: string;
    invitePlaceholder: string;
    joinBtn: string;
    joining: string;
    joinSuccess: (team: string) => string;
    joinApproved: (team: string) => string;
    ownTitle: string;
    requestCreatorDesc: string;
    requestCreatorBtn: string;
    creatorPendingTitle: string;
    creatorPendingDesc: string;
    creatorRevokedTitle: string;
    creatorRevokedDesc: string;
    createPlanBtn: string;
    createPlanTitle: string;
    createPlanSubtitle: string;
    planNameRequired: string;
    requestsTitle: string;
    switchPlanTitle: string;
    yourPlans: string;
    activitiesCount: (n: number) => string;
    pendingJoinCount: (n: number) => string;
    activePlanBadge: string;
    pingOwner: string;
    subPlansTitle: string;
    addSubPlanBtn: string;
    createSubPlanTitle: string;
    subPlanOf: (parentName: string) => string;
    subPlansEmpty: string;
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
    allowAll: string;
    readOnly: string;
    revokeAll: string;
    membersTitle: string;
    emptyMembers: string;
    roleLabel: string;
    resetToDefaults: string;
    fullAccessAuto: string;
    ownerOnlyRole: string;
    saved: string;
    youBadge: string;
    featureCol: string;
    memberCol: string;
    adminCol: string;
    ownerCol: string;
    adminOnlyTag: string;
    pendingBadge: string;
    approvedBadge: string;
    blockedBadge: string;
    approveMember: string;
    rejectMember: string;
    pendingJoinTitle: string;
    inviteTitle: string;
    inviteCodeLabel: string;
    copyCode: string;
    copyLink: string;
    rotateCode: string;
    inviteRotated: string;
    inviteCopied: string;
    platformCreatorsTitle: string;
    platformCreatorsSubtitle: string;
    approveCreator: string;
    revokeCreator: string;
    plansOwned: (n: number) => string;
    creatorNoneBadge: string;
    creatorPendingBadge: string;
    creatorApprovedBadge: string;
    creatorRevokedBadge: string;
    appOwnerBadge: string;
    allowSubPlansLabel: string;
    addToGroupBtn: string;
    copyGroupCmd: string;
    linkedGroupLabel: string;
    postToGroupBtn: string;
    unlinkGroupBtn: string;
    postedToGroup: string;
    groupUnlinked: string;
    autoApproveHint: string;
  };
  settingsTab: {
    title: string;
    appearanceTitle: string;
    lightMode: string;
    darkMode: string;
    accountTitle: string;
    dangerTitle: string;
  };
  reports: {
    title: string;
    daily: string;
    weekly: string;
    monthly: string;
    quarterly: string;
    yearly: string;
    custom: string;
    from: string;
    to: string;
    date: string;
    month: string;
    quarter: string;
    year: string;
    rangeLabel: string;
    activitiesMatched: string;
    plannedBudget: string;
    actualSpent: string;
    sessionsDone: string;
    attendanceSummary: string;
    contributionsSummary: string;
    copyReport: string;
    exportCsv: string;
    copied: string;
    emptyRange: string;
    recordsCount: (n: number) => string;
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
      settings: 'Qindaa’ina',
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
    colNo: 'No',
    colActivity: 'Planned Activities',
    colQuantity: 'Quantity',
    colCost: 'Cost',
    colTotal: 'Total Cost',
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
      contribution: 'Buusii',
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
      attendanceToggle: 'Hordoffii (Attendance) bani',
      attendanceModeLabel: 'Gosa hordoffii',
      modeAttendance: 'Attendance',
      modeContribution: 'Buusii / Kaffaltii',
    },
    attendance: {
      openBtn: 'Attendance',
      contribBtn: 'Buusii',
      title: 'Attendance',
      contribTitle: 'Buusii Ji’aa / Kaffaltii',
      dateLabel: 'Guyyaa',
      monthLabel: 'Ji’a',
      present: 'Argame',
      absent: 'Hafe',
      excused: 'Hayyama',
      paid: 'Kaffale',
      unpaid: 'Hafe',
      amountPlaceholder: 'Qarshii',
      addPersonPlaceholder: 'Maqaa nama biroo dabali...',
      addPersonBtn: 'Dabali',
      emptyList: 'Miseensi hin jiru. Maqaa dabalaa.',
      saved: 'Galmaa’eera',
      summaryPresent: (n) => `Argame: ${n}`,
      summaryAbsent: (n) => `Hafe: ${n}`,
      summaryPaid: (n) => `Kaffale: ${n}`,
      summaryTotal: (amt) => `Waliigala: ${amt}`,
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
      owner: 'Abbaa',
      admin: 'Admin',
      member: 'Miseensa',
    },
    permissions: {
      view_overview: 'Cuunfaa ilaaluu',
      view_activities: 'Hojiiwwan ilaaluu',
      track_progress: 'Raawwii galmeessuu (+1/-1)',
      manage_attendance: 'Attendance & buusii galmeessuu',
      create_activity: 'Hojii haaraa dabaluu',
      edit_activity: 'Hojii gulaaluu',
      delete_activity: 'Hojii haquu',
      view_budget: 'Baasii ilaaluu',
      edit_budget: 'Baasii gulaaluu & guutuu',
      view_reports: 'Gabaasa ilaaluu (Guyyaa–Waggaa)',
      create_subplan: 'Sub-plan dabaluu',
      send_announcements: 'Beeksisa & yaadachiisa erguu',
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
      noFeaturesDesc: 'Abbaa karooraa ykn admin hayyama amalaa akka isiniif banu gaafadhaa.',
      devModeTitle: 'Yaalii Naannoo (Local Dev Mode)',
      devModeDesc: 'BOT_TOKEN waan hin jirreef gaheewwan hunda yaaluuf qofa kan qophaa’e.',
      devSignInAs: (role) => `Akka ${role} seeni`,
      devOwner: 'Abbaa Appii (Owner)',
      devCreator: 'Uumaa Karooraa',
      devUser: 'Fayyadamaa Haaraa',
      readOnlyHint: 'Ilaaluuf qofa',
      serverUnreachable: 'Sarvarichi hin argamne. Maaloo `npm run server` jalqabsiisaa.',
      checkStatus: 'Haala ilaali',
      requestSent: 'Gaaffiin gara abbaa appiitti ergameera.',
      requestCooldown: 'Gaaffiin dhiheenya ergameera.',
      telegramIdLabel: 'Telegram ID',
      superadminBadge: 'Abbaa Appii',
      creatorApproved: 'Uumaa Karooraa',
      creatorPending: 'Eeyyama Eegaa',
      creatorRevoked: 'Uumuun Cufame',
    },
    hub: {
      title: 'Karoora Keessan Jalqabaa',
      subtitle: 'Koodii afeerraatiin karooratti makamaa ykn karoora mataa keessanii uumaa.',
      joinTitle: 'Koodii Afeerraatiin Makami',
      joinDesc: 'Abbaan karooraa erga mirkaneessee booda banama.',
      invitePlaceholder: 'Fkn: K7M9-P2QX',
      joinBtn: 'Gaafadhu',
      joining: 'Ergaa jira...',
      joinSuccess: (team) => `Gaaffiin "${team}" ergameera.`,
      joinApproved: (team) => `Gara "${team}" makamteetta!`,
      ownTitle: 'Karoora Mataa Keessanii',
      requestCreatorDesc: 'Karoora uumuuf abbaa appii irraa hayyama yeroo tokkoo gaafadhaa.',
      requestCreatorBtn: 'Karoora Uumuuf Gaafadhu',
      creatorPendingTitle: 'Hayyama Eegaa Jira',
      creatorPendingDesc: 'Erga abbaan appii mirkaneessee booda karoora hedduu uumuu dandeessu.',
      creatorRevokedTitle: 'Hayyamni Uumuu Cufameera',
      creatorRevokedDesc: 'Abbaan appii karoora haaraa uumuu cufeera. Koodii afeerraatiin garuu makamuu dandeessu.',
      createPlanBtn: 'Karoora Haaraa Uumi',
      createPlanTitle: 'Karoora Haaraa',
      createPlanSubtitle: 'Karoorri duwwaa ta’ee jalqaba; hojii dabalaa ykn template galchaa.',
      planNameRequired: 'Maaloo maqaa garee ykn karooraa galchi.',
      requestsTitle: 'Gaaffiiwwan Koo',
      switchPlanTitle: 'Karoora Jijjiiri',
      yourPlans: 'Karoora Kee',
      activitiesCount: (n) => `Hojii ${n}`,
      pendingJoinCount: (n) => `${n} eegaa`,
      activePlanBadge: 'Kan ammaa',
      pingOwner: 'Irra deebi’ii gaafadhu',
      subPlansTitle: 'Karoora Xiqqaa (Sub-plans)',
      addSubPlanBtn: 'Sub-plan dabali',
      createSubPlanTitle: 'Sub-plan Haaraa',
      subPlanOf: (parentName) => `Sub-plan: ${parentName}`,
      subPlansEmpty: 'Sub-planiin hin uumamne.',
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
      subtitle: 'Miseensotaa fi hayyama karoora kanaa to’adhaa.',
      allowAll: 'Hunda',
      readOnly: 'Ilaaluu',
      revokeAll: 'Cufi',
      membersTitle: 'Miseensota Karooraa',
      emptyMembers: 'Miseensi hin jiru.',
      roleLabel: 'Gahee',
      resetToDefaults: 'Idilee',
      fullAccessAuto: 'Amaloota hunda ni argata.',
      ownerOnlyRole: 'Abbaa karooraa qofa.',
      saved: 'Hayyamni olkaa’ameera',
      youBadge: 'Isin',
      featureCol: 'Amala',
      memberCol: 'Mis',
      adminCol: 'Adm',
      ownerCol: 'Abb',
      adminOnlyTag: 'Admin qofa',
      pendingBadge: 'Eegaa jira',
      approvedBadge: 'Hayyamameera',
      blockedBadge: 'Cufameera',
      approveMember: 'Hayyami',
      rejectMember: 'Cufi',
      pendingJoinTitle: 'Gaaffii Makamuu',
      inviteTitle: 'Koodii Afeerraa',
      inviteCodeLabel: 'Koodii',
      copyCode: 'Koodii',
      copyLink: 'Link',
      rotateCode: 'Jijjiiri',
      inviteRotated: 'Koodiin haaraan uumameera.',
      inviteCopied: 'Garagalfameera!',
      platformCreatorsTitle: 'Uumtoota Karooraa (App Owner)',
      platformCreatorsSubtitle: 'Namoota karoora uumuu danda’an hayyamaa ykn cufaa.',
      approveCreator: 'Hayyami',
      revokeCreator: 'Cufi',
      plansOwned: (n) => `Karoora ${n}`,
      creatorNoneBadge: 'Miseensa',
      creatorPendingBadge: 'Gaaffii Uumuu',
      creatorApprovedBadge: 'Uumaa',
      creatorRevokedBadge: 'Cufame',
      appOwnerBadge: 'Owner',
      allowSubPlansLabel: 'Miseensonni sub-plan akka dabalan hayyami',
      addToGroupBtn: 'Garee / Channel itti dabali',
      copyGroupCmd: 'Ajaja /linkplan',
      linkedGroupLabel: 'Garee walqabate',
      postToGroupBtn: 'Pin haaromsi',
      unlinkGroupBtn: 'Addaan baasi',
      postedToGroup: 'Buttoniin pin haaromfameera!',
      groupUnlinked: 'Gareen addaan ba’eera.',
      autoApproveHint: 'Miseensonni garee walqabate keessa jiran hayyama malee ofumaan seenu.',
    },
    settingsTab: {
      title: 'Qindaa’ina',
      appearanceTitle: 'Bifa fi Afaan',
      lightMode: 'Ifa',
      darkMode: 'Dukkana',
      accountTitle: 'Akkaawuntii',
      dangerTitle: 'Karoora Qulqulleessi',
    },
    reports: {
      title: 'Gabaasa (Reports)',
      daily: 'Guyyaa',
      weekly: 'Torban',
      monthly: 'Ji’a',
      quarterly: 'Kurmaana',
      yearly: 'Waggaa',
      custom: 'Addaa',
      from: 'Irraa',
      to: 'Hanga',
      date: 'Guyyaa',
      month: 'Ji’a',
      quarter: 'Kurmaana',
      year: 'Waggaa',
      rangeLabel: 'Yeroo',
      activitiesMatched: 'Hojiiwwan',
      plannedBudget: 'Karoorfame',
      actualSpent: 'Baasii Dhugaa',
      sessionsDone: 'Raawwatame',
      attendanceSummary: 'Attendance',
      contributionsSummary: 'Buusii',
      copyReport: 'Gabaasa garagalchi',
      exportCsv: 'CSV baasi',
      copied: 'Garagalfameera!',
      emptyRange: 'Yeroo kana keessatti ragaan hin jiru.',
      recordsCount: (n) => `Galmee ${n}`,
    },
  },
  en: {
    tabs: {
      overview: 'Overview',
      activities: 'Activities',
      budget: 'Budget',
      share: 'Export',
      admin: 'Matrix',
      settings: 'Settings',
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
    colNo: 'No',
    colActivity: 'Planned Activities',
    colQuantity: 'Quantity',
    colCost: 'Cost',
    colTotal: 'Total Cost',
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
      contribution: 'Contributions',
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
      attendanceToggle: 'Turn on attendance',
      attendanceModeLabel: 'Tracking type',
      modeAttendance: 'Attendance',
      modeContribution: 'Contribution',
    },
    attendance: {
      openBtn: 'Attendance',
      contribBtn: 'Contributions',
      title: 'Attendance',
      contribTitle: 'Contributions / Payments',
      dateLabel: 'Date',
      monthLabel: 'Month',
      present: 'Present',
      absent: 'Absent',
      excused: 'Excused',
      paid: 'Paid',
      unpaid: 'Unpaid',
      amountPlaceholder: 'Amount',
      addPersonPlaceholder: 'Add person name...',
      addPersonBtn: 'Add',
      emptyList: 'No members yet. Add a name above.',
      saved: 'Attendance saved',
      summaryPresent: (n) => `Present: ${n}`,
      summaryAbsent: (n) => `Absent: ${n}`,
      summaryPaid: (n) => `Paid: ${n}`,
      summaryTotal: (amt) => `Total: ${amt}`,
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
      owner: 'Owner',
      admin: 'Admin',
      member: 'Member',
    },
    permissions: {
      view_overview: 'View overview',
      view_activities: 'View activities',
      track_progress: 'Track progress (+1/-1)',
      manage_attendance: 'Manage attendance & contributions',
      create_activity: 'Add new activities',
      edit_activity: 'Edit activity details',
      delete_activity: 'Delete activities',
      view_budget: 'View budget tab',
      edit_budget: 'Edit & fill budget costs',
      view_reports: 'View reports (Daily–Yearly)',
      create_subplan: 'Add sub-plans',
      send_announcements: 'Send announcements & reminders',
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
      noFeaturesDesc: 'Ask the plan owner or an admin to enable features for your account.',
      devModeTitle: 'Local Dev Mode',
      devModeDesc: 'Enabled only because BOT_TOKEN is unset and ALLOW_DEV_LOGIN=true.',
      devSignInAs: (role) => `Sign in as ${role}`,
      devOwner: 'App Owner (Superadmin)',
      devCreator: 'Plan Creator',
      devUser: 'New User',
      readOnlyHint: 'View only',
      serverUnreachable: 'Cannot reach the backend server. Start it with `npm run server`.',
      checkStatus: 'Refresh',
      requestSent: 'Request sent to the app owner.',
      requestCooldown: 'Already notified recently.',
      telegramIdLabel: 'Telegram ID',
      superadminBadge: 'App Owner',
      creatorApproved: 'Plan Creator',
      creatorPending: 'Creator Pending',
      creatorRevoked: 'Creator Revoked',
    },
    hub: {
      title: 'Get Started',
      subtitle: 'Join a plan with an invite code or create your own.',
      joinTitle: 'Join with Invite Code',
      joinDesc: 'The plan creator or admin must approve your request.',
      invitePlaceholder: 'e.g. K7M9-P2QX',
      joinBtn: 'Request',
      joining: 'Sending...',
      joinSuccess: (team) => `Join request sent for "${team}".`,
      joinApproved: (team) => `You already joined "${team}"!`,
      ownTitle: 'Create Your Own Plan',
      requestCreatorDesc: 'Request one-time approval from the app owner to create plans.',
      requestCreatorBtn: 'Request to Create a Plan',
      creatorPendingTitle: 'Creator Approval Pending',
      creatorPendingDesc: 'Once the app owner approves you, you can create multiple plans.',
      creatorRevokedTitle: 'Creator Access Revoked',
      creatorRevokedDesc: 'You cannot create new plans, but you can still join plans by invite code.',
      createPlanBtn: 'Create New Plan',
      createPlanTitle: 'Create New Plan',
      createPlanSubtitle: 'Starts blank — add activities or import from the template.',
      planNameRequired: 'Please enter a team or plan name.',
      requestsTitle: 'My Requests',
      switchPlanTitle: 'Switch Plan',
      yourPlans: 'Your Plans',
      activitiesCount: (n) => `${n} items`,
      pendingJoinCount: (n) => `${n} pending`,
      activePlanBadge: 'Active',
      pingOwner: 'Ping owner',
      subPlansTitle: 'Sub-plans',
      addSubPlanBtn: 'Add sub-plan',
      createSubPlanTitle: 'New Sub-plan',
      subPlanOf: (parentName) => `Sub-plan of ${parentName}`,
      subPlansEmpty: 'No sub-plans yet.',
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
      subtitle: 'Manage members and feature access for this plan.',
      allowAll: 'Allow all',
      readOnly: 'View only',
      revokeAll: 'Revoke all',
      membersTitle: 'Plan Members',
      emptyMembers: 'No members in this plan yet.',
      roleLabel: 'Role',
      resetToDefaults: 'Defaults',
      fullAccessAuto: 'Full access enabled automatically.',
      ownerOnlyRole: 'Plan owner only.',
      saved: 'Permissions updated',
      youBadge: 'You',
      featureCol: 'Feature',
      memberCol: 'Mem',
      adminCol: 'Adm',
      ownerCol: 'Own',
      adminOnlyTag: 'Admin only',
      pendingBadge: 'Pending',
      approvedBadge: 'Approved',
      blockedBadge: 'Blocked',
      approveMember: 'Approve',
      rejectMember: 'Reject',
      pendingJoinTitle: 'Join Requests',
      inviteTitle: 'Invite Code & Link',
      inviteCodeLabel: 'Code',
      copyCode: 'Code',
      copyLink: 'Link',
      rotateCode: 'Rotate',
      inviteRotated: 'Invite code rotated.',
      inviteCopied: 'Copied!',
      platformCreatorsTitle: 'Plan Creators (App Owner)',
      platformCreatorsSubtitle: 'Approve or revoke who can create plans globally.',
      approveCreator: 'Approve',
      revokeCreator: 'Revoke',
      plansOwned: (n) => `${n} plans`,
      creatorNoneBadge: 'Member',
      creatorPendingBadge: 'Pending',
      creatorApprovedBadge: 'Creator',
      creatorRevokedBadge: 'Revoked',
      appOwnerBadge: 'Owner',
      allowSubPlansLabel: 'Allow members to add sub-plans',
      addToGroupBtn: 'Add to Group',
      copyGroupCmd: 'Copy /linkplan',
      linkedGroupLabel: 'Linked chat',
      postToGroupBtn: 'Update pin',
      unlinkGroupBtn: 'Unlink',
      postedToGroup: 'Pinned button updated!',
      groupUnlinked: 'Group unlinked.',
      autoApproveHint: 'Existing members of the linked group/channel join automatically without approval.',
    },
    settingsTab: {
      title: 'Settings',
      appearanceTitle: 'Appearance & Language',
      lightMode: 'Light',
      darkMode: 'Dark',
      accountTitle: 'Account',
      dangerTitle: 'Danger Zone',
    },
    reports: {
      title: 'Reports',
      daily: 'Daily',
      weekly: 'Weekly',
      monthly: 'Monthly',
      quarterly: 'Quarterly',
      yearly: 'Yearly',
      custom: 'Custom',
      from: 'From',
      to: 'To',
      date: 'Date',
      month: 'Month',
      quarter: 'Quarter',
      year: 'Year',
      rangeLabel: 'Period',
      activitiesMatched: 'Activities',
      plannedBudget: 'Planned Budget',
      actualSpent: 'Actual Spent',
      sessionsDone: 'Sessions Done',
      attendanceSummary: 'Attendance',
      contributionsSummary: 'Contributions',
      copyReport: 'Copy report',
      exportCsv: 'Export CSV',
      copied: 'Report copied!',
      emptyRange: 'No records found in this date range.',
      recordsCount: (n) => `${n} records`,
    },
  },
};
