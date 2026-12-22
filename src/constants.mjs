export const MODULE_ID = 'sheet-link';

export const localize = (key, ...args) => game.i18n.format(`${MODULE_ID}.${key}`, ...args);

export const modulePath = (path) => `modules/${MODULE_ID}/${path}`;
