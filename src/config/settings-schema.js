/** The complete list of saved settings, shared by content scripts, the options page and the service worker. */
(function () {
  'use strict';
  const isList = Array.isArray;
  const isBoolean = value => typeof value === 'boolean';
  const isObject = value => !!value && typeof value === 'object' && !isList(value);
  const FIELDS = {
    accent: value => /^#[0-9a-f]{6}$/i.test(value),
    nativeAccent: isBoolean,
    ultimateMode: isBoolean,
    contactGroups: isList,
    defaultCcRecipients: isList,
    statusNotes: isObject,
    categoryFavorites: isList,
  };
  /** Credentials and endpoints of features removed before 2.0: always deleted, never archived. */
  const SECRETS = ['casteSystem', 'timesheetReport', 'customSkin', 'hpx_halo_api', 'haloApiBaseUrl', 'haloApiKey', 'haloTicketUrlTemplate',
    'provider', 'apiKey', 'model', 'useStub', 'azureEndpoint', 'azureDeployment', 'azureThinkingMode', 'azureApiVersion', 'azureApiKey',
    'ornithBaseUrl', 'ornithModel', 'ornithApiKey'];
  /** Known, well-formed fields only. */
  const pick = source => Object.fromEntries(Object.keys(FIELDS).filter(key => isObject(source) && FIELDS[key](source[key])).map(key => [key, source[key]]));

  /** 1.x / 2.x settings → 3.0 settings, plus an archive of what 3.0 no longer uses. */
  function migrate(old) {
    const source = isObject(old) ? old : {};
    const settings = { accent: '#ff7a1a', ultimateMode: false, ...pick(source) };
    // These two looks left Halo's own colours alone.
    if (!isBoolean(source.nativeAccent) && (source.theme === 'default' || source.workspaceMode === 'quiet')) settings.nativeAccent = false;
    const archive = Object.fromEntries(Object.entries(source).filter(([key]) => !(key in FIELDS) && !SECRETS.includes(key)));
    return { settings, archive };
  }

  globalThis.HPX_SETTINGS = { FIELDS, SECRETS, pick, migrate, ARCHIVE_KEY: 'hpx_archive_v2' };
})();
