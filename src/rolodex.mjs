import { localize, MODULE_ID, modulePath } from './constants.mjs';

class RolodexApplication extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2,
) {
  static DEFAULT_OPTIONS = {
    id: 'rolodex',
    position: {
      height: 600,
      width: 800,
    },
    window: {
      resizable: true,
    },
  };

  static PARTS = {
    tabs: {
      template: modulePath('templates/rolodex-tab-bar.hbs'),
    },
    container: {
      template: modulePath('templates/rolodex-sheet-container.hbs'),
    },
  };

  static TAB_GROUP = 'rolodex';
  static TABS = {
    [RolodexApplication.TAB_GROUP]: {
      tabs: [],
    },
  };

  constructor() {
    super();

    this._highlights = [];
    this._hooks = {};
    this.sheets = {};

    this._hooks.combatTurnChange = Hooks.on('combatTurnChange', this.onCombatTurnChange.bind(this));
    this._hooks.deleteCombat = Hooks.on('deleteCombat', this.onCombatDelete.bind(this));
    this._hooks.updateActor = Hooks.on('updateActor', this.onActorUpdate.bind(this));
    this._hooks.updateCombat = Hooks.on('updateCombat', this.onCombatUpdate.bind(this));
    this._hooks.updateCombatant = Hooks.on('updateCombatant', this.onCombatantUpdated.bind(this));
    this._hooks.updateToken = Hooks.on('updateToken', this.onTokenUpdate.bind(this));
  }

  _canDetach() {
    return false;
  }

  _getActiveTabId() {
    for (const tab of this.element.querySelectorAll(`.tabs [data-group="${RolodexApplication.TAB_GROUP}"]`)) {
      if (tab.classList.contains('active')) {
        return tab.dataset.tab;
      }
    }

    return null;
  }

  _matchesCombatant({ app }, combatant) {
    const uuid = combatant?.actor?.uuid;
    return !!uuid && uuid === app?.actor?.uuid;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);

    this.element
      .querySelector('.sheet-navigation-controls [data-action="maximize"]')
      .addEventListener('click', async () => this.removeSheet(this.activeSheet));
    this.element
      .querySelector('.sheet-navigation-controls [data-action="ping"]')
      .addEventListener('click', async () => this.pingActiveToken());
  }

  async _onTabDblClick(event) {
    event.preventDefault();
    event.stopPropagation();

    const tab = event.target.dataset.tab;
    if (!tab) return Promise.resolve();

    const token = this._tokenObjects(this.sheets[tab]).at(0);
    if (!token) return Promise.resolve();

    token.control({ releaseOthers: true });
    return canvas.animatePan({ ...token.center, duration: 500 });
  }

  _onTabHoverIn(event) {
    event.stopPropagation();

    const tab = event.target.dataset.tab;
    if (!tab) return;

    for (const token of this._tokenObjects(this.sheets[tab])) {
      if (token?.visible) {
        token._onHoverIn(event);
        this._highlights.push(token);
      }
    }
  }

  _onTabHoverOut(event) {
    event.stopPropagation();

    for (const token of this._highlights) token?._onHoverOut(event);
    this._highlights = [];
  }

  _tabLabel({ app, token }) {
    return token?.name ?? app.actor.name;
  }

  _tokenObjects({ app, token }) {
    if (token?.object) return [token.object];
    return app.actor?.getActiveTokens() ?? [];
  }

  get activeSheet() {
    const el = this.element;
    return el?.querySelector('.rolodex-sheet.active > .window-app');
  }

  get rolodexTabs() {
    const el = this.element;
    return el?.querySelectorAll('[id^=rolodex-tab-]');
  }

  get title() {
    return localize('rolodex.title');
  }

  async activate(sheet) {
    if (!this.sheets[sheet.id]) return;

    await this.maximize();
    this.bringToFront();
    this.changeTab(sheet.id, RolodexApplication.TAB_GROUP);
  }

  async addSheet(sheet, activate = true, token = null) {
    if (!this.rendered) await this.render(true);

    const appId = sheet.dataset.appid;
    const app = ui.windows[appId];
    const el = this.element;
    const sheetId = sheet.id;

    if (this.sheets[sheetId]) {
      return this.activate(sheet);
    }

    const entry = { app, appId, defaultPosition: { ...app.position }, sheet, token: token ?? app.token ?? null };
    const isActiveCombatant = this._matchesCombatant(entry, game.combat?.combatant);
    this.sheets[sheetId] = entry;

    // for sheets that use the Tagify library, destroy the handler (it will be recreated on re-render)
    // noinspection CssInvalidHtmlTagReference
    const tagify = sheet.querySelector('tagify-tags > input');
    if (tagify) {
      // noinspection JSUnresolvedReference
      tagify.__tagify?.destroy();
    }

    // create tab navigation items
    const tabNav = document.createElement('a');
    tabNav.id = `rolodex-tab-${sheetId}`;
    tabNav.dataset.action = 'tab';
    tabNav.dataset.group = RolodexApplication.TAB_GROUP;
    tabNav.dataset.tab = sheetId;
    tabNav.title = this._tabLabel(entry);
    tabNav.append(tabNav.title);
    tabNav.addEventListener('mouseout', this._onTabHoverOut.bind(this));
    tabNav.addEventListener('mouseover', this._onTabHoverIn.bind(this));
    tabNav.addEventListener('dblclick', this._onTabDblClick.bind(this));

    if (isActiveCombatant) {
      tabNav.classList.add('activeCombatant');
    }

    el.querySelector('.sheet-navigation').append(tabNav);

    // create tab content
    const tab = document.createElement('div');
    tab.id = `rolodex-sheet-${sheetId}`;
    tab.dataset.group = RolodexApplication.TAB_GROUP;
    tab.dataset.tab = sheetId;
    tab.setAttribute('class', 'tab rolodex-sheet');
    tab.append(sheet);

    const resizeHandle = el.querySelector('.window-resize-handle');
    resizeHandle.style.zIndex = Math.max(resizeHandle.style.zIndex, app.position.zIndex + 1);

    el.querySelector('.sheet-container').append(tab);

    // adjust size to fit container
    const bounds = el.querySelector('.sheet-container').getBoundingClientRect();
    app.setPosition({ left: 0, top: 0, width: bounds.width, height: bounds.height });
    app.render(true);

    if (activate && (isActiveCombatant || !game.settings.get(MODULE_ID, 'RolodexCombatSync'))) {
      this.changeTab(sheetId, RolodexApplication.TAB_GROUP);
    }
  }

  changeTab(tab, group, { event, navElement, force = false, updatePosition = true } = {}) {
    super.changeTab(tab, group, { event, navElement, force, updatePosition });

    navElement ||= this.element.querySelector('.sheet-navigation');
    const activeTab = navElement.querySelector('.active');

    if (activeTab) {
      activeTab.scrollIntoView({ behavior: 'smooth' });
    }
  }

  async close(options) {
    for (const [hook, fn] of Object.entries(this._hooks)) {
      Hooks.off(hook, fn);
    }

    this._hooks = {};

    await Promise.all([
      super.close(options),
      ...Object.keys(this.sheets).map(async (key) => this.closeManagedSheet(key)),
    ]);

    instance = new RolodexApplication();
    return Promise.resolve();
  }

  async closeManagedSheet(id) {
    const app = this.sheets[id].app;

    app.setPosition(this.sheets[id].defaultPosition);
    delete this.sheets[id];

    return app.close({ force: true });
  }

  async onActorUpdate(actor, { system }, changes) {
    if (!game.settings.get(MODULE_ID, 'RolodexCombatRemoveOnDeath')) return;
    if (!game.combat?.active || !game.combat.turns.find((c) => c.actorId === actor.id)) return;

    if (changes.damageTaken > 0 && system?.attributes?.hp?.value === 0) {
      for (const { app, sheet } of Object.values(this.sheets)) {
        if (app.actor?.uuid === actor.uuid) {
          await this.removeSheet(sheet, false);
        }
      }
    }
  }

  async onCombatantUpdated() {
    if (game.settings.get(MODULE_ID, 'RolodexCombatSync')) {
      setTimeout(() => this.sortByTurnOrder(game.combat), 0);
    }
  }

  async onCombatDelete(combat) {
    const el = this.element;

    for (const [sheetId, entry] of Object.entries(this.sheets)) {
      const tab = el.querySelector(`.sheet-navigation a[id^=rolodex-tab][data-tab="${sheetId}"]`);
      if (!tab || !entry.app.actor) continue;

      if (!combat || !game.combat || this._matchesCombatant(entry, combat.combatant)) {
        tab.classList.remove('activeCombatant');
      }
    }
  }

  async onCombatTurnChange(combat, _prior, current) {
    const el = this.element;
    const combatant = combat.combatants.get(current.combatantId);

    for (const [sheetId, entry] of Object.entries(this.sheets)) {
      const tab = el.querySelector(`.sheet-navigation a[id^=rolodex-tab][data-tab="${sheetId}"]`);
      if (!tab || !entry.app.actor) continue;

      tab.classList.remove('activeCombatant');

      if (this._matchesCombatant(entry, combatant)) {
        tab.classList.add('activeCombatant');

        if (game.settings.get(MODULE_ID, 'RolodexCombatSync')) {
          this.changeTab(sheetId, RolodexApplication.TAB_GROUP);
        }
      }
    }
  }

  async onCombatUpdate(combat, { active }) {
    if (!active || !combat.combatant) return;

    return this.onCombatTurnChange(combat, null, { combatantId: combat.combatant.id });
  }

  onTokenUpdate(token, { name }) {
    if (name === undefined) return;

    for (const [sheetId, entry] of Object.entries(this.sheets)) {
      if (entry.token?.id !== token.id) continue;

      const tab = this.element?.querySelector(`#rolodex-tab-${sheetId}`);
      if (tab) tab.textContent = tab.title = this._tabLabel(entry);
    }
  }

  async pingActiveToken() {
    if (!canvas.ready || !this.activeSheet) return;

    const entry = this.sheets[this.activeSheet.id];
    if (!entry) return;

    return Promise.all(this._tokenObjects(entry).map(async (t) => canvas.ping(t.center)));
  }

  async removeSheet(sheet, appendToDOM = true) {
    if (!this.sheets[sheet.id]) return;

    const activeTab = this._getActiveTabId();
    const appId = sheet.dataset.appid;
    const app = ui.windows[appId];
    const el = this.element;

    // noinspection CssInvalidHtmlTagReference
    const tagify = sheet.querySelector('tagify-tags > input');
    if (tagify) {
      // noinspection JSUnresolvedReference
      tagify.__tagify?.destroy();
    }

    if (appendToDOM) {
      document.body.append(sheet);
      app.setPosition(this.sheets[sheet.id].defaultPosition);
      await app.render(true);
    } else {
      setTimeout(() => app.close({ animate: false, force: true }), 0);
    }

    const tabNav = el.querySelector(`#rolodex-tab-${sheet.id}`);
    tabNav.removeEventListener('mouseout', this._onTabHoverOut);
    tabNav.removeEventListener('mouseover', this._onTabHoverIn);
    tabNav.remove();

    el.querySelector(`#rolodex-sheet-${sheet.id}`).remove();
    delete this.sheets[sheet.id];

    const managedSheets = Object.keys(this.sheets);

    if (activeTab === sheet.id) {
      if (managedSheets.length > 0) {
        this.changeTab(managedSheets.at(0), RolodexApplication.TAB_GROUP);
      }
    }

    if (managedSheets.length === 0) {
      await this.close({ force: true });
    }
  }

  setPosition(position) {
    const appliedPosition = super.setPosition(position);

    const el = this.element;
    const bounds = el.querySelector('.sheet-container').getBoundingClientRect();

    Object.values(this.sheets).forEach(({ app }) => {
      app.setPosition({ left: 0, top: 0, width: bounds.width, height: bounds.height });
    });

    return appliedPosition;
  }

  sortByTurnOrder(combat) {
    if (!combat?.active) return;

    const el = this.element;
    for (const combatant of combat.turns) {
      for (const [sheetId, entry] of Object.entries(this.sheets)) {
        const tab = el.querySelector(`.sheet-navigation a[id^=rolodex-tab][data-tab="${sheetId}"]`);
        if (!tab || !entry.app.actor) continue;

        if (this._matchesCombatant(entry, combatant)) {
          tab.parentElement.appendChild(tab);
          break;
        }
      }
    }
  }
}

export let instance = new RolodexApplication();

Hooks.once('libWrapper.Ready', () => {
  libWrapper.register(
    MODULE_ID,
    'foundry.appv1.api.Application.prototype.bringToTop',
    async function () {
      return instance.activate(this);
    },
    'LISTENER',
  );
  libWrapper.register(
    MODULE_ID,
    'foundry.appv1.api.Application.prototype.close',
    async function () {
      return instance.removeSheet(this.element[0], false);
    },
    'LISTENER',
  );
});

async function onCombatStart(combat) {
  if (game.settings.get(MODULE_ID, 'RolodexCombatOpenOnStart')) {
    const npcs = [];

    for (const combatant of combat.turns) {
      if (combatant.actor && combatant.isNPC) {
        npcs.push({ actor: combatant.actor, token: combatant.token });
      }
    }

    if (npcs.length > 0) {
      return selectAndOpenRolodex(npcs);
    }
  }
}

async function onStartRolodex(sheet) {
  const el = sheet.element[0];
  return instance.addSheet(el);
}

async function selectAndOpenRolodex(targets) {
  for (const { actor, token } of targets) {
    if (!actor) continue;

    const sheet = actor.sheet;

    if (!sheet.rendered) {
      await sheet._render(true);
    }

    await instance.addSheet(sheet.element[0], false, token);
  }
}

export function registerSettings() {
  game.settings.register(MODULE_ID, 'RolodexEnabled', {
    name: `${MODULE_ID}.rolodex.settings.enabled.title`,
    hint: `${MODULE_ID}.rolodex.settings.enabled.hint`,
    default: false,
    config: true,
    requiresReload: true,
    scope: 'client',
    type: Boolean,
  });
  game.settings.register(MODULE_ID, 'RolodexCombatSync', {
    name: `${MODULE_ID}.rolodex.settings.syncWithCombat.title`,
    hint: `${MODULE_ID}.rolodex.settings.syncWithCombat.hint`,
    default: false,
    config: true,
    requiresReload: false,
    scope: 'client',
    type: Boolean,
  });
  game.settings.register(MODULE_ID, 'RolodexCombatOpenOnStart', {
    name: `${MODULE_ID}.rolodex.settings.openOnCombat.title`,
    hint: `${MODULE_ID}.rolodex.settings.openOnCombat.hint`,
    default: false,
    config: true,
    requiresReload: false,
    scope: 'client',
    type: Boolean,
  });
  game.settings.register(MODULE_ID, 'RolodexCombatRemoveOnDeath', {
    name: `${MODULE_ID}.rolodex.settings.removeOnDeath.title`,
    hint: `${MODULE_ID}.rolodex.settings.removeOnDeath.hint`,
    default: false,
    config: true,
    requiresReload: false,
    scope: 'client',
    type: Boolean,
  });

  game.keybindings.register(MODULE_ID, 'OpenRolodex', {
    name: 'Open Rolodex',
    hint: 'Add any selected tokens to the rolodex and open the rolodex window',
    editable: [
      {
        key: 'KeyR',
        modifiers: [foundry.helpers.interaction.KeyboardManager.MODIFIER_KEYS.ALT],
      },
    ],
    onDown: async () => {
      const tokens = canvas.tokens.controlled;

      if (tokens.length === 0) {
        ui.notifications.warn(localize('rolodex.warning.noTokenOnHotkey'));
        return;
      }

      return selectAndOpenRolodex(tokens.map(({ actor, document }) => ({ actor, token: document })));
    },
    precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL,
  });
}

export function setup() {
  if (!game.settings.get(MODULE_ID, 'RolodexEnabled')) return;

  if (!game.modules.get('lib-wrapper')?.active && game.user.isGM) {
    ui.notifications.error(localize('rolodex.warning.libWrapper'));
    return;
  }

  Hooks.on('getActorSheetHeaderButtons', (sheet, buttons) => {
    buttons.splice(-1, 0, {
      class: 'rolodex',
      icon: 'fas fa-folders',
      label: `${MODULE_ID}.rolodex.title`,
      onclick: () => onStartRolodex(sheet),
    });
  });
  Hooks.on('combatStart', onCombatStart);
}
